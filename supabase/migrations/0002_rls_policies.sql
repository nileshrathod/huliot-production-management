-- ============================================================================
-- Huliot Production Management — Migration 0002: Strict Row-Level Security
-- Enforces active-user checks, operator read/write isolation, and RBAC for:
--   Administrator | Supervisor | Production Operator | Read-only Reviewer
-- ============================================================================

-- 1. SECURITY DEFINER Helper Functions (prevent recursive RLS lookups on profiles)
CREATE OR REPLACE FUNCTION public.current_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_user_is_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_active() TO authenticated;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- 2. Defense-in-Depth: Explicitly Revoke All Table Privileges from `anon`
REVOKE ALL ON TABLE
  public.profiles,
  public.app_configuration,
  public.application_counters,
  public.production_records,
  public.form_drafts,
  public.production_record_documents
FROM anon;

-- 3. Enable RLS on Every Exposed Table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_configuration ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_record_documents ENABLE ROW LEVEL SECURITY;

-- 4. Policies: public.profiles
DROP POLICY IF EXISTS profiles_select_own_or_manager ON public.profiles;
CREATE POLICY profiles_select_own_or_manager
ON public.profiles
FOR SELECT
TO authenticated
USING (
  -- Users can read their own row (so the app can detect active = false and sign them out cleanly)
  id = auth.uid()
  OR (
    public.current_user_is_active()
    AND public.current_user_role() IN ('Administrator', 'Supervisor')
  )
);

-- Active users may update their own row (trigger restricts client updates to `preferences` only)
DROP POLICY IF EXISTS profiles_update_own_preferences ON public.profiles;
CREATE POLICY profiles_update_own_preferences
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  id = auth.uid()
  AND public.current_user_is_active()
)
WITH CHECK (
  id = auth.uid()
  AND public.current_user_is_active()
);

-- NOTE: No INSERT or DELETE policies exist on public.profiles.
-- User creation, role changes, activation toggles, and deletion occur ONLY via
-- the server-side `admin-users` Edge Function (service_role) or initial SQL bootstrap.

-- 5. Policies: public.app_configuration
DROP POLICY IF EXISTS app_config_select_active ON public.app_configuration;
CREATE POLICY app_config_select_active
ON public.app_configuration
FOR SELECT
TO authenticated
USING (public.current_user_is_active());

DROP POLICY IF EXISTS app_config_update_admin_only ON public.app_configuration;
CREATE POLICY app_config_update_admin_only
ON public.app_configuration
FOR UPDATE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() = 'Administrator'
)
WITH CHECK (
  public.current_user_is_active()
  AND public.current_user_role() = 'Administrator'
);

-- 6. Policies: public.application_counters
-- Intentionally NO client policies; only accessible via `generate_application_code()` RPC.

-- 7. Policies: public.production_records
-- Administrators, Supervisors, and Read-only Reviewers can view all factory records;
-- Production Operators can view ONLY their own records (strict operator-to-operator isolation).
DROP POLICY IF EXISTS prod_records_select_active ON public.production_records;
DROP POLICY IF EXISTS prod_records_select_scoped ON public.production_records;
CREATE POLICY prod_records_select_scoped
ON public.production_records
FOR SELECT
TO authenticated
USING (
  public.current_user_is_active()
  AND (
    public.current_user_role() IN ('Administrator', 'Supervisor', 'Read-only Reviewer')
    OR (
      public.current_user_role() = 'Production Operator'
      AND created_by = auth.uid()
    )
  )
);

-- Administrator, Supervisor, and Production Operator can create new records owned by themselves
DROP POLICY IF EXISTS prod_records_insert_authorized ON public.production_records;
CREATE POLICY prod_records_insert_authorized
ON public.production_records
FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor', 'Production Operator')
  AND created_by = auth.uid()
);

-- Supervisors & Administrators can edit any record across the factory (draft or completed)
DROP POLICY IF EXISTS prod_records_update_managers ON public.production_records;
CREATE POLICY prod_records_update_managers
ON public.production_records
FOR UPDATE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor')
)
WITH CHECK (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor')
);

-- Production Operators can edit ONLY their own records while status = 'draft'
-- Completed records are strictly read-only for Operators at the RLS layer
DROP POLICY IF EXISTS prod_records_update_operator_own_draft ON public.production_records;
CREATE POLICY prod_records_update_operator_own_draft
ON public.production_records
FOR UPDATE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() = 'Production Operator'
  AND created_by = auth.uid()
  AND status = 'draft'
)
WITH CHECK (
  public.current_user_is_active()
  AND public.current_user_role() = 'Production Operator'
  AND created_by = auth.uid()
  AND status IN ('draft', 'completed')
);

-- Only Supervisors and Administrators can delete production records
DROP POLICY IF EXISTS prod_records_delete_managers_only ON public.production_records;
CREATE POLICY prod_records_delete_managers_only
ON public.production_records
FOR DELETE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor')
);

-- 8. Policies: public.form_drafts (Per-user auto-recovery drafts; denied to Reviewers & inactive users)
DROP POLICY IF EXISTS form_drafts_select_own ON public.form_drafts;
CREATE POLICY form_drafts_select_own
ON public.form_drafts
FOR SELECT
TO authenticated
USING (
  public.current_user_is_active()
  AND user_id = auth.uid()
);

DROP POLICY IF EXISTS form_drafts_insert_own ON public.form_drafts;
CREATE POLICY form_drafts_insert_own
ON public.form_drafts
FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_is_active()
  AND user_id = auth.uid()
  AND (
    (
      public.current_user_role() IN ('Administrator', 'Supervisor')
      AND (
        record_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.production_records pr
          WHERE pr.id = record_id
        )
      )
    )
    OR (
      public.current_user_role() = 'Production Operator'
      AND (
        record_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.production_records pr
          WHERE pr.id = record_id
            AND pr.created_by = auth.uid()
            AND pr.status = 'draft'
        )
      )
    )
  )
);

DROP POLICY IF EXISTS form_drafts_update_own ON public.form_drafts;
CREATE POLICY form_drafts_update_own
ON public.form_drafts
FOR UPDATE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor', 'Production Operator')
  AND user_id = auth.uid()
)
WITH CHECK (
  public.current_user_is_active()
  AND user_id = auth.uid()
  AND (
    (
      public.current_user_role() IN ('Administrator', 'Supervisor')
      AND (
        record_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.production_records pr
          WHERE pr.id = record_id
        )
      )
    )
    OR (
      public.current_user_role() = 'Production Operator'
      AND (
        record_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.production_records pr
          WHERE pr.id = record_id
            AND pr.created_by = auth.uid()
            AND pr.status = 'draft'
        )
      )
    )
  )
);

DROP POLICY IF EXISTS form_drafts_delete_own ON public.form_drafts;
CREATE POLICY form_drafts_delete_own
ON public.form_drafts
FOR DELETE
TO authenticated
USING (
  public.current_user_is_active()
  AND user_id = auth.uid()
);

-- 9. Policies: public.production_record_documents (Archived PDF Metadata)
-- Administrators, Supervisors, and Read-only Reviewers can view all archived document metadata;
-- Production Operators can view ONLY archived document metadata belonging to their own records.
DROP POLICY IF EXISTS prod_docs_select_active ON public.production_record_documents;
DROP POLICY IF EXISTS prod_docs_select_scoped ON public.production_record_documents;
CREATE POLICY prod_docs_select_scoped
ON public.production_record_documents
FOR SELECT
TO authenticated
USING (
  public.current_user_is_active()
  AND (
    public.current_user_role() IN ('Administrator', 'Supervisor', 'Read-only Reviewer')
    OR (
      public.current_user_role() = 'Production Operator'
      AND EXISTS (
        SELECT 1
        FROM public.production_records pr
        WHERE pr.id = record_id
          AND pr.created_by = auth.uid()
      )
    )
  )
);

-- Administrators & Supervisors can archive PDFs for any record;
-- Production Operators can archive PDFs ONLY for their own records.
DROP POLICY IF EXISTS prod_docs_insert_authorized ON public.production_record_documents;
CREATE POLICY prod_docs_insert_authorized
ON public.production_record_documents
FOR INSERT
TO authenticated
WITH CHECK (
  public.current_user_is_active()
  AND generated_by = auth.uid()
  AND (
    public.current_user_role() IN ('Administrator', 'Supervisor')
    OR (
      public.current_user_role() = 'Production Operator'
      AND EXISTS (
        SELECT 1
        FROM public.production_records pr
        WHERE pr.id = record_id
          AND pr.created_by = auth.uid()
      )
    )
  )
);

-- No UPDATE policy: archived PDF metadata is immutable / append-only

-- Only Supervisors and Administrators can delete archived PDF metadata
DROP POLICY IF EXISTS prod_docs_delete_managers_only ON public.production_record_documents;
CREATE POLICY prod_docs_delete_managers_only
ON public.production_record_documents
FOR DELETE
TO authenticated
USING (
  public.current_user_is_active()
  AND public.current_user_role() IN ('Administrator', 'Supervisor')
);
