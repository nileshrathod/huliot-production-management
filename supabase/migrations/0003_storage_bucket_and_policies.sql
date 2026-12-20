-- ============================================================================
-- Huliot Production Management — Migration 0003: Private PDF Storage & Policies
-- Bucket: production-pdfs (PRIVATE — public = false, PDF-only, 10 MB max)
-- Enforces:
--   - Administrators & Supervisors: read/upload/delete across valid factory records
--   - Read-only Reviewers: read registered archived PDFs across the factory (no upload/delete)
--   - Production Operators: read & upload ONLY PDFs linked to their own records (no delete)
--   - Cross-year stability: reads resolve via production_record_documents -> production_records
--   - Anti-abuse: uploads require an existing production_records row and cap pending
--     unregistered objects per record (< 3) while keeping retry flows safe.
-- ============================================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'production-pdfs',
  'production-pdfs',
  false,
  10485760,
  ARRAY['application/pdf']
)
ON CONFLICT (id)
DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['application/pdf'];

-- 1. SECURITY DEFINER Storage Read Authorization Helper (zero RLS recursion)
CREATE OR REPLACE FUNCTION public.can_read_record_pdf(p_object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR p_object_name IS NULL OR position('..' IN p_object_name) > 0 THEN
    RETURN false;
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid()
    AND active = true;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Administrators & Supervisors can inspect/download any PDF in production-pdfs
  IF v_actor.role IN ('Administrator', 'Supervisor') THEN
    RETURN true;
  END IF;

  -- Read-only Reviewers can download any registered archived PDF across the factory
  -- (Joins production_record_documents directly so cross-year production_date edits never break access)
  IF v_actor.role = 'Read-only Reviewer' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.production_record_documents d
      WHERE d.storage_bucket = 'production-pdfs'
        AND d.storage_path = p_object_name
    );
  END IF;

  -- Production Operators can download ONLY registered archived PDFs belonging to their own records
  IF v_actor.role = 'Production Operator' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.production_record_documents d
      JOIN public.production_records pr ON pr.id = d.record_id
      WHERE d.storage_bucket = 'production-pdfs'
        AND d.storage_path = p_object_name
        AND pr.created_by = v_actor.id
    );
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_read_record_pdf(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_record_pdf(text) TO authenticated;

-- 2. SECURITY DEFINER Storage Upload Authorization Helper (zero RLS recursion)
-- Verifies:
--   a) Active Administrator, Supervisor, or Production Operator
--   b) Strict deterministic path: <form_type>/<YYYY>/<application_code>/<filename>.pdf
--   c) Target production_records row ACTUALLY EXISTS (for ALL roles)
--   d) For Production Operators, pr.created_by = auth.uid()
--   e) Fewer than 3 pending unregistered objects already exist under that record folder
--      (blocks bulk orphan upload spam while keeping legitimate archive retries safe)
CREATE OR REPLACE FUNCTION public.can_upload_record_pdf(p_object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_record public.production_records%ROWTYPE;
  v_form_type text;
  v_year text;
  v_app_code text;
  v_folder_prefix text;
  v_pending_unregistered integer;
BEGIN
  IF auth.uid() IS NULL
    OR p_object_name IS NULL
    OR position('..' IN p_object_name) > 0
    OR p_object_name !~ '^(extruder-master-combined|extruder-master-p1|extruder-master-p2|belling-machine-report|daily-rejection-report)/[0-9]{4}/HUL-(EXM|EX1|EX2|BLG|REJ)-[0-9]{4}-[0-9]{4,}/[a-zA-Z0-9._-]+\.pdf$'
  THEN
    RETURN false;
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid()
    AND active = true;

  IF NOT FOUND OR v_actor.role NOT IN ('Administrator', 'Supervisor', 'Production Operator') THEN
    RETURN false;
  END IF;

  v_form_type := split_part(p_object_name, '/', 1);
  v_year := split_part(p_object_name, '/', 2);
  v_app_code := split_part(p_object_name, '/', 3);

  SELECT * INTO v_record
  FROM public.production_records pr
  WHERE pr.form_type::text = v_form_type
    AND to_char(pr.production_date, 'YYYY') = v_year
    AND pr.application_code = v_app_code
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_actor.role = 'Production Operator' AND v_record.created_by <> v_actor.id THEN
    RETURN false;
  END IF;

  v_folder_prefix := v_form_type || '/' || v_year || '/' || v_app_code || '/';

  SELECT count(*) INTO v_pending_unregistered
  FROM storage.objects so
  WHERE so.bucket_id = 'production-pdfs'
    AND left(so.name, char_length(v_folder_prefix)) = v_folder_prefix
    AND NOT EXISTS (
      SELECT 1
      FROM public.production_record_documents d
      WHERE d.storage_bucket = 'production-pdfs'
        AND d.storage_path = so.name
    );

  IF v_pending_unregistered >= 3 THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.can_upload_record_pdf(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_record_pdf(text) TO authenticated;

-- 3. Storage Object RLS Policies on bucket `production-pdfs`
-- Scoped read policy (short-lived signed URL generation)
DROP POLICY IF EXISTS prod_pdfs_storage_select_active ON storage.objects;
DROP POLICY IF EXISTS prod_pdfs_storage_select_scoped ON storage.objects;
CREATE POLICY prod_pdfs_storage_select_scoped
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'production-pdfs'
  AND public.can_read_record_pdf(name)
);

-- Authorized upload policy (requires existing record + owner check for Operators + pending cap)
DROP POLICY IF EXISTS prod_pdfs_storage_insert_authorized ON storage.objects;
CREATE POLICY prod_pdfs_storage_insert_authorized
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'production-pdfs'
  AND public.can_upload_record_pdf(name)
);

-- No UPDATE policy: archived PDF objects are immutable (versioned append-only files)

-- Only Supervisors and Administrators can delete archived PDF objects
DROP POLICY IF EXISTS prod_pdfs_storage_delete_managers_only ON storage.objects;
CREATE POLICY prod_pdfs_storage_delete_managers_only
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'production-pdfs'
  AND public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor')
);
