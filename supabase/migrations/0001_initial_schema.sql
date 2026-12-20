-- ============================================================================
-- Huliot Production Management — Migration 0001: Initial Schema & Backend Rules
-- Target: Supabase PostgreSQL (Region: South Asia — Mumbai, ap-south-1)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Domain Enums
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'app_role'
  ) THEN
    CREATE TYPE public.app_role AS ENUM (
      'Administrator',
      'Supervisor',
      'Production Operator',
      'Read-only Reviewer'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'form_type_id'
  ) THEN
    CREATE TYPE public.form_type_id AS ENUM (
      'extruder-master-combined',
      'extruder-master-p1',
      'extruder-master-p2',
      'belling-machine-report',
      'daily-rejection-report'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'record_status'
  ) THEN
    CREATE TYPE public.record_status AS ENUM (
      'draft',
      'completed'
    );
  END IF;
END
$$;

-- 2. User Profiles & Role Directory (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{3,32}$'),
  email text NOT NULL UNIQUE CHECK (position('@' IN email) > 1),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) >= 1),
  employee_code text NOT NULL UNIQUE CHECK (char_length(trim(employee_code)) >= 2),
  department text NOT NULL DEFAULT 'Extrusion Department',
  role public.app_role NOT NULL DEFAULT 'Production Operator',
  active boolean NOT NULL DEFAULT true,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(preferences) = 'object' AND octet_length(preferences::text) <= 8192),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles (role, active);

-- 3. Plant-Wide Application Configuration (Singleton Row id = 1)
CREATE TABLE IF NOT EXISTS public.app_configuration (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name text NOT NULL CHECK (char_length(trim(company_name)) >= 1),
  company_short_name text NOT NULL CHECK (char_length(trim(company_short_name)) >= 1),
  company_division text NOT NULL,
  company_address text NOT NULL,
  company_short_address text NOT NULL,
  shifts text[] NOT NULL CHECK (coalesce(array_length(shifts, 1), 0) >= 1),
  production_lines text[] NOT NULL CHECK (coalesce(array_length(production_lines, 1), 0) >= 1),
  require_both_pages_to_print_master boolean NOT NULL DEFAULT true,
  print_footer_note text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_configuration (
  id,
  company_name,
  company_short_name,
  company_division,
  company_address,
  company_short_address,
  shifts,
  production_lines,
  require_both_pages_to_print_master,
  print_footer_note
)
VALUES (
  1,
  'Huliot Pipes And Fittings Pvt. Ltd.',
  'Huliot India',
  'Extrusion — Huliot Pipes & Fittings — India',
  '714, Huliot Pipes & Fittings Pvt Ltd, 715, Savli GIDC Rd, Manjusar, Alindra, Gujarat 391776, India',
  'Savli GIDC, Manjusar, Alindra, Gujarat 391776, India',
  ARRAY[
    'Shift 1 (Morning — 07:00–15:00)',
    'Shift 2 (Evening — 15:00–23:00)',
    'Shift 3 (Night — 23:00–07:00)',
    'General Shift (08:30–17:30)',
    'Day Shift (12 hr)',
    'Night Shift (12 hr)'
  ],
  ARRAY['Line 01', 'Line 02', 'Line 03', 'Line 04', 'Line 05', 'Line 06'],
  true,
  'Controlled Quality Document — Huliot Production Management System'
)
ON CONFLICT (id) DO NOTHING;

-- 4. Atomic Application Code Counters (Accessed ONLY via RPC)
CREATE TABLE IF NOT EXISTS public.application_counters (
  counter_key text PRIMARY KEY,
  last_value integer NOT NULL DEFAULT 0 CHECK (last_value >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Helper: expected code prefix per form type
CREATE OR REPLACE FUNCTION public.form_type_code_prefix(p_form_type public.form_type_id)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_form_type
    WHEN 'extruder-master-combined' THEN 'EXM'
    WHEN 'extruder-master-p1' THEN 'EX1'
    WHEN 'extruder-master-p2' THEN 'EX2'
    WHEN 'belling-machine-report' THEN 'BLG'
    WHEN 'daily-rejection-report' THEN 'REJ'
  END;
$$;

-- 5. Production Records Table
CREATE TABLE IF NOT EXISTS public.production_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_code text NOT NULL UNIQUE
    CHECK (application_code ~ '^HUL-(EXM|EX1|EX2|BLG|REJ)-[0-9]{4}-[0-9]{4,}$'),
  form_type public.form_type_id NOT NULL,
  form_name text NOT NULL CHECK (char_length(trim(form_name)) >= 1),
  document_code text NOT NULL CHECK (char_length(trim(document_code)) >= 1),
  application_name text NOT NULL CHECK (char_length(trim(application_name)) >= 1),
  production_date date NOT NULL,
  shift text NOT NULL CHECK (char_length(trim(shift)) >= 1),
  status public.record_status NOT NULL DEFAULT 'draft',
  signature text,
  data jsonb NOT NULL
    CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) <= 262144),
  search_text text NOT NULL DEFAULT '',
  search_vector tsvector NOT NULL DEFAULT ''::tsvector,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_by_name text NOT NULL,
  created_by_role public.app_role NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prod_records_updated_at ON public.production_records (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_prod_records_prod_date ON public.production_records (production_date DESC);
CREATE INDEX IF NOT EXISTS idx_prod_records_form_type ON public.production_records (form_type);
CREATE INDEX IF NOT EXISTS idx_prod_records_status ON public.production_records (status);
CREATE INDEX IF NOT EXISTS idx_prod_records_created_by ON public.production_records (created_by);
CREATE INDEX IF NOT EXISTS idx_prod_records_search_vec ON public.production_records USING GIN (search_vector);

-- 6. Cloud Auto-Recovery Drafts (Scoped Per User)
CREATE TABLE IF NOT EXISTS public.form_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  draft_key text NOT NULL CHECK (char_length(trim(draft_key)) >= 1 AND char_length(draft_key) <= 128),
  form_type public.form_type_id NOT NULL,
  record_id uuid REFERENCES public.production_records(id) ON DELETE CASCADE,
  application_name text NOT NULL DEFAULT '',
  production_date date NOT NULL,
  shift text NOT NULL DEFAULT '',
  data jsonb NOT NULL
    CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) <= 262144),
  saved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, draft_key)
);

CREATE INDEX IF NOT EXISTS idx_form_drafts_user_saved ON public.form_drafts (user_id, saved_at DESC);

-- 7. Archived PDF Document Metadata (Immutable Versioned Links to Private Storage)
CREATE TABLE IF NOT EXISTS public.production_record_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES public.production_records(id) ON DELETE CASCADE,
  application_code text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'production-pdfs' CHECK (storage_bucket = 'production-pdfs'),
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL
    CHECK (file_name ~ '^[a-zA-Z0-9._-]+\.pdf$' AND position('..' IN file_name) = 0),
  mime_type text NOT NULL DEFAULT 'application/pdf' CHECK (mime_type = 'application/pdf'),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  version_no integer NOT NULL CHECK (version_no >= 1),
  client_request_id uuid NOT NULL UNIQUE,
  generated_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  generated_by_name text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_prod_docs_record_version
  ON public.production_record_documents (record_id, version_no DESC);

-- 8. Backend Search Text Extraction Function
CREATE OR REPLACE FUNCTION public.compute_production_record_search_text(
  p_form_type public.form_type_id,
  p_data jsonb
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_tokens text := '';
  v_raw_mats text := '';
  v_rej_rows text := '';
BEGIN
  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
    RETURN '';
  END IF;

  IF p_form_type = 'extruder-master-combined' THEN
    SELECT coalesce(string_agg(
      coalesce(elem->>'materialName', '') || ' ' ||
      coalesce(elem->>'ppDescription', '') || ' ' ||
      coalesce(elem->>'strips', '') || ' ' ||
      coalesce(elem->>'notes', ''), ' '
    ), '')
    INTO v_raw_mats
    FROM jsonb_array_elements(coalesce(p_data->'page1'->'rawMaterials', '[]'::jsonb)) AS elem;

    v_tokens := concat_ws(
      ' ',
      p_data->'page1'->>'pipeDescription',
      p_data->'page1'->>'productionLineNo',
      p_data->'page1'->>'pipeHeadDescription',
      p_data->'page1'->>'lineRef',
      p_data->'page1'->>'haulOffSpeed',
      p_data->'page1'->>'productMass',
      p_data->'page1'->>'lineCapacity',
      p_data->'page1'->>'remarks',
      p_data->'page2'->>'productionLineNo',
      p_data->'page2'->>'pipeDescription',
      p_data->'page2'->>'signature',
      p_data->'page2'->>'signatureDate',
      v_raw_mats
    );
  ELSIF p_form_type = 'extruder-master-p1' THEN
    SELECT coalesce(string_agg(
      coalesce(elem->>'materialName', '') || ' ' ||
      coalesce(elem->>'ppDescription', '') || ' ' ||
      coalesce(elem->>'strips', '') || ' ' ||
      coalesce(elem->>'notes', ''), ' '
    ), '')
    INTO v_raw_mats
    FROM jsonb_array_elements(coalesce(p_data->'rawMaterials', '[]'::jsonb)) AS elem;

    v_tokens := concat_ws(
      ' ',
      p_data->>'pipeDescription',
      p_data->>'productionLineNo',
      p_data->>'pipeHeadDescription',
      p_data->>'lineRef',
      p_data->>'haulOffSpeed',
      p_data->>'productMass',
      p_data->>'lineCapacity',
      p_data->>'remarks',
      v_raw_mats
    );
  ELSIF p_form_type = 'extruder-master-p2' THEN
    v_tokens := concat_ws(
      ' ',
      p_data->>'productionLineNo',
      p_data->>'pipeDescription',
      p_data->>'signature',
      p_data->>'signatureDate'
    );
  ELSIF p_form_type = 'belling-machine-report' THEN
    v_tokens := concat_ws(
      ' ',
      p_data->>'productDetails',
      p_data->>'mandrelSelection',
      p_data->>'mandrelDetails',
      p_data->>'operatorName',
      p_data->>'signature'
    );
  ELSIF p_form_type = 'daily-rejection-report' THEN
    SELECT coalesce(string_agg(
      CASE
        WHEN coalesce(trim(elem->>'weightKg'), '') <> '' OR coalesce(trim(elem->>'remark'), '') <> ''
        THEN coalesce(elem->>'rejectionDetails', '') || ' ' || coalesce(elem->>'remark', '')
        ELSE NULL
      END, ' '
    ), '')
    INTO v_rej_rows
    FROM jsonb_array_elements(coalesce(p_data->'rows', '[]'::jsonb)) AS elem;

    v_tokens := concat_ws(
      ' ',
      p_data->>'line',
      p_data->>'productDetails',
      p_data->>'operatorSignature',
      p_data->>'productionManagerSignature',
      p_data->>'totalRemark',
      v_rej_rows
    );
  END IF;

  RETURN lower(trim(regexp_replace(coalesce(v_tokens, ''), '\s+', ' ', 'g')));
END;
$$;

-- 9. Backend Trigger: Profiles Protection & Last-Admin Guard
CREATE OR REPLACE FUNCTION public.enforce_profile_mutation_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_admins integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
    NEW.username := lower(trim(NEW.username));
    NEW.email := lower(trim(NEW.email));

    -- Non-service-role clients may ONLY update their own preferences JSONB.
    -- Role changes, activation toggles, and identity updates MUST go through the admin-users Edge Function.
    IF auth.uid() IS NOT NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.username IS DISTINCT FROM OLD.username
        OR NEW.email IS DISTINCT FROM OLD.email
        OR NEW.display_name IS DISTINCT FROM OLD.display_name
        OR NEW.employee_code IS DISTINCT FROM OLD.employee_code
        OR NEW.department IS DISTINCT FROM OLD.department
        OR NEW.role IS DISTINCT FROM OLD.role
        OR NEW.active IS DISTINCT FROM OLD.active
      THEN
        RAISE EXCEPTION 'Profile identity, role, and active status can only be modified by an Administrator via the admin service.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- Always guard against demoting or deactivating the last active Administrator
    IF OLD.role = 'Administrator' AND OLD.active = true AND (NEW.role <> 'Administrator' OR NEW.active = false) THEN
      SELECT count(*) INTO v_other_admins
      FROM public.profiles
      WHERE id <> OLD.id AND role = 'Administrator' AND active = true;

      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'At least one active Administrator account must remain enabled.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.role = 'Administrator' AND OLD.active = true THEN
      SELECT count(*) INTO v_other_admins
      FROM public.profiles
      WHERE id <> OLD.id AND role = 'Administrator' AND active = true;

      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'Cannot delete the last active Administrator account.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    RETURN OLD;
  END IF;

  NEW.username := lower(trim(NEW.username));
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_mutation_rules ON public.profiles;
CREATE TRIGGER trg_profiles_mutation_rules
BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_profile_mutation_rules();

REVOKE ALL ON FUNCTION public.enforce_profile_mutation_rules() FROM PUBLIC, anon, authenticated;

-- 10. Backend Trigger: App Configuration Singleton & Server-Controlled Audit Fields
CREATE OR REPLACE FUNCTION public.enforce_app_configuration_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
BEGIN
  IF NEW.id IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'Application configuration singleton id must remain 1.'
      USING ERRCODE = '22023';
  END IF;

  IF auth.uid() IS NOT NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
    SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
    IF NOT FOUND OR v_actor.active = false OR v_actor.role <> 'Administrator' THEN
      RAISE EXCEPTION 'Only an active Administrator can update application configuration.'
        USING ERRCODE = '42501';
    END IF;

    NEW.updated_by := v_actor.id;
    NEW.updated_at := now();
  ELSE
    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_configuration_rules ON public.app_configuration;
CREATE TRIGGER trg_app_configuration_rules
BEFORE UPDATE ON public.app_configuration
FOR EACH ROW
EXECUTE FUNCTION public.enforce_app_configuration_rules();

REVOKE ALL ON FUNCTION public.enforce_app_configuration_rules() FROM PUBLIC, anon, authenticated;

-- 11. Backend Trigger: Production Records Validation, Ownership & Status Transitions
CREATE OR REPLACE FUNCTION public.enforce_production_record_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_expected_prefix text;
BEGIN
  v_expected_prefix := 'HUL-' || public.form_type_code_prefix(NEW.form_type) || '-';
  IF left(NEW.application_code, char_length(v_expected_prefix)) <> v_expected_prefix THEN
    RAISE EXCEPTION 'Application code % does not match form type % (expected prefix %).',
      NEW.application_code, NEW.form_type, v_expected_prefix
      USING ERRCODE = '22023';
  END IF;

  -- Enforce caller profile identity when invoked from authenticated client session
  IF auth.uid() IS NOT NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
    SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
    IF NOT FOUND OR v_actor.active = false THEN
      RAISE EXCEPTION 'Active user profile is required to modify production records.'
        USING ERRCODE = '42501';
    END IF;

    IF v_actor.role = 'Read-only Reviewer' THEN
      RAISE EXCEPTION 'Read-only Reviewers cannot create or modify production records.'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'INSERT' THEN
      NEW.created_by := v_actor.id;
      NEW.created_by_name := v_actor.display_name;
      NEW.created_by_role := v_actor.role;
      NEW.updated_by := v_actor.id;
      NEW.created_at := now();
      NEW.updated_at := now();
    ELSIF TG_OP = 'UPDATE' THEN
      -- Lock immutable audit and identity fields
      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.application_code IS DISTINCT FROM OLD.application_code
        OR NEW.form_type IS DISTINCT FROM OLD.form_type
        OR NEW.created_by IS DISTINCT FROM OLD.created_by
        OR NEW.created_by_name IS DISTINCT FROM OLD.created_by_name
        OR NEW.created_by_role IS DISTINCT FROM OLD.created_by_role
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
      THEN
        RAISE EXCEPTION 'Immutable record identifiers and creator metadata cannot be changed.'
          USING ERRCODE = '42501';
      END IF;

      -- Production Operator ownership & completed-record lock
      IF v_actor.role = 'Production Operator' THEN
        IF OLD.created_by <> v_actor.id THEN
          RAISE EXCEPTION 'Production Operators can only edit their own records.'
            USING ERRCODE = '42501';
        END IF;
        IF OLD.status = 'completed' THEN
          RAISE EXCEPTION 'Completed records cannot be edited by Production Operators.'
            USING ERRCODE = '42501';
        END IF;
      END IF;

      NEW.updated_by := v_actor.id;
      NEW.updated_at := now();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
  END IF;

  -- Backend completion checks when finalizing a record as 'completed'
  IF NEW.status = 'completed' THEN
    IF NEW.form_type = 'extruder-master-combined' THEN
      IF coalesce(trim(NEW.data->'page1'->>'pipeDescription'), '') = ''
        OR coalesce(trim(NEW.data->'page1'->>'productionLineNo'), '') = ''
      THEN
        RAISE EXCEPTION 'Completed Extruder Master records require Pipe Description and Production Line No. on Page 1.'
          USING ERRCODE = '22023';
      END IF;
      IF coalesce(trim(NEW.data->'page2'->>'signature'), '') = ''
        OR coalesce(trim(NEW.data->'page2'->>'signatureDate'), '') = ''
      THEN
        RAISE EXCEPTION 'Completed Extruder Master records require Signature and Sign-off Date on Page 2.'
          USING ERRCODE = '22023';
      END IF;
    ELSIF NEW.form_type = 'extruder-master-p1' THEN
      IF coalesce(trim(NEW.data->>'pipeDescription'), '') = ''
        OR coalesce(trim(NEW.data->>'productionLineNo'), '') = ''
      THEN
        RAISE EXCEPTION 'Completed Extruder Page 1 records require Pipe Description and Production Line No.'
          USING ERRCODE = '22023';
      END IF;
    ELSIF NEW.form_type = 'extruder-master-p2' THEN
      IF coalesce(trim(NEW.data->>'productionLineNo'), '') = ''
        OR coalesce(trim(NEW.data->>'signature'), '') = ''
        OR coalesce(trim(NEW.data->>'signatureDate'), '') = ''
      THEN
        RAISE EXCEPTION 'Completed Extruder Page 2 records require Production Line No., Signature, and Sign-off Date.'
          USING ERRCODE = '22023';
      END IF;
    ELSIF NEW.form_type = 'belling-machine-report' THEN
      IF coalesce(trim(NEW.data->>'productDetails'), '') = ''
        OR (coalesce(trim(NEW.data->>'operatorName'), '') = '' AND coalesce(trim(NEW.data->>'signature'), '') = '')
      THEN
        RAISE EXCEPTION 'Completed Belling Machine reports require Product Details and Operator Name or Signature.'
          USING ERRCODE = '22023';
      END IF;
    ELSIF NEW.form_type = 'daily-rejection-report' THEN
      IF coalesce(trim(NEW.data->>'line'), '') = ''
        OR coalesce(trim(NEW.data->>'productDetails'), '') = ''
        OR coalesce(trim(NEW.data->>'operatorSignature'), '') = ''
      THEN
        RAISE EXCEPTION 'Completed Daily Rejection reports require Production Line, Product Details, and Operator Signature.'
          USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  -- Always compute server-side search text and GIN search_vector deterministically
  NEW.search_text := public.compute_production_record_search_text(NEW.form_type, NEW.data);
  NEW.search_vector := to_tsvector(
    'simple'::regconfig,
    concat_ws(
      ' ',
      coalesce(NEW.application_code, ''),
      coalesce(NEW.application_name, ''),
      coalesce(NEW.form_name, ''),
      coalesce(NEW.document_code, ''),
      coalesce(to_char(NEW.production_date, 'YYYY-MM-DD'), ''),
      coalesce(NEW.shift, ''),
      coalesce(NEW.created_by_name, ''),
      coalesce(NEW.status::text, ''),
      coalesce(NEW.signature, ''),
      coalesce(NEW.search_text, '')
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_production_records_rules ON public.production_records;
CREATE TRIGGER trg_production_records_rules
BEFORE INSERT OR UPDATE ON public.production_records
FOR EACH ROW
EXECUTE FUNCTION public.enforce_production_record_rules();

REVOKE ALL ON FUNCTION public.enforce_production_record_rules() FROM PUBLIC, anon, authenticated;

-- 12. Backend Trigger: Form Drafts Ownership & Linked Record Validation
CREATE OR REPLACE FUNCTION public.enforce_form_draft_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_record public.production_records%ROWTYPE;
BEGIN
  IF auth.uid() IS NOT NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
    SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
    IF NOT FOUND OR v_actor.active = false THEN
      RAISE EXCEPTION 'Active user profile is required to save form drafts.'
        USING ERRCODE = '42501';
    END IF;

    IF v_actor.role = 'Read-only Reviewer' THEN
      RAISE EXCEPTION 'Read-only Reviewers cannot create or modify form drafts.'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.user_id <> v_actor.id THEN
      RAISE EXCEPTION 'Users can only modify their own form drafts.'
        USING ERRCODE = '42501';
    END IF;

    NEW.user_id := v_actor.id;
    NEW.saved_at := now();

    IF NEW.record_id IS NOT NULL THEN
      SELECT * INTO v_record FROM public.production_records WHERE id = NEW.record_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Referenced production record does not exist.'
          USING ERRCODE = '23503';
      END IF;

      IF v_actor.role = 'Production Operator' THEN
        IF v_record.created_by <> v_actor.id OR v_record.status <> 'draft' THEN
          RAISE EXCEPTION 'Production Operators can only link drafts to their own Draft production records.'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  ELSE
    NEW.saved_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_form_drafts_rules ON public.form_drafts;
CREATE TRIGGER trg_form_drafts_rules
BEFORE INSERT OR UPDATE ON public.form_drafts
FOR EACH ROW
EXECUTE FUNCTION public.enforce_form_draft_rules();

REVOKE ALL ON FUNCTION public.enforce_form_draft_rules() FROM PUBLIC, anon, authenticated;

-- 13. Backend Trigger: Archived PDF Metadata Validation, Storage Existence & Sequential Versioning
CREATE OR REPLACE FUNCTION public.enforce_document_metadata_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_record public.production_records%ROWTYPE;
  v_actor public.profiles%ROWTYPE;
  v_expected_prefix text;
  v_next_version integer;
  v_object_exists boolean;
BEGIN
  SELECT * INTO v_record FROM public.production_records WHERE id = NEW.record_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced production record does not exist.'
      USING ERRCODE = '23503';
  END IF;

  -- Force application_code, bucket, and MIME integrity
  NEW.application_code := v_record.application_code;
  NEW.storage_bucket := 'production-pdfs';
  NEW.mime_type := 'application/pdf';

  -- Enforce strict deterministic path convention without traversal
  IF NEW.storage_path IS NULL
    OR position('..' IN NEW.storage_path) > 0
    OR NEW.storage_path !~ '^(extruder-master-combined|extruder-master-p1|extruder-master-p2|belling-machine-report|daily-rejection-report)/[0-9]{4}/HUL-(EXM|EX1|EX2|BLG|REJ)-[0-9]{4}-[0-9]{4,}/[a-zA-Z0-9._-]+\.pdf$'
  THEN
    RAISE EXCEPTION 'Invalid PDF storage path format.' USING ERRCODE = '22023';
  END IF;

  IF NEW.file_name IS NULL
    OR position('/' IN NEW.file_name) > 0
    OR position('..' IN NEW.file_name) > 0
    OR split_part(NEW.storage_path, '/', 4) <> NEW.file_name
  THEN
    RAISE EXCEPTION 'File name must match the PDF filename in storage_path.'
      USING ERRCODE = '22023';
  END IF;

  v_expected_prefix := v_record.form_type::text || '/' ||
    to_char(v_record.production_date, 'YYYY') || '/' ||
    v_record.application_code || '/';

  IF left(NEW.storage_path, char_length(v_expected_prefix)) <> v_expected_prefix THEN
    RAISE EXCEPTION 'Storage path % does not match expected record folder %.',
      NEW.storage_path, v_expected_prefix
      USING ERRCODE = '22023';
  END IF;

  -- Enforce authenticated actor identity & Operator ownership (defense-in-depth with RLS)
  IF auth.uid() IS NOT NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
    SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
    IF NOT FOUND OR v_actor.active = false THEN
      RAISE EXCEPTION 'Active user profile is required to archive PDFs.'
        USING ERRCODE = '42501';
    END IF;
    IF v_actor.role = 'Read-only Reviewer' THEN
      RAISE EXCEPTION 'Read-only Reviewers cannot archive PDFs.'
        USING ERRCODE = '42501';
    END IF;
    IF v_actor.role = 'Production Operator' AND v_record.created_by <> v_actor.id THEN
      RAISE EXCEPTION 'Production Operators can only archive PDFs for their own production records.'
        USING ERRCODE = '42501';
    END IF;

    NEW.generated_by := v_actor.id;
    NEW.generated_by_name := v_actor.display_name;
  END IF;

  -- Verify the uploaded PDF object actually exists in the private production-pdfs bucket
  -- Prevents forged or orphan metadata rows referencing non-existent storage paths.
  SELECT EXISTS (
    SELECT 1
    FROM storage.objects so
    WHERE so.bucket_id = 'production-pdfs'
      AND so.name = NEW.storage_path
  ) INTO v_object_exists;

  IF NOT v_object_exists THEN
    RAISE EXCEPTION 'Archived PDF object % does not exist in private storage bucket production-pdfs.',
      NEW.storage_path
      USING ERRCODE = '22023';
  END IF;

  -- Serialize version numbering per record to prevent duplicate version conflicts
  PERFORM pg_advisory_xact_lock(hashtext(NEW.record_id::text));
  SELECT coalesce(max(version_no), 0) + 1 INTO v_next_version
  FROM public.production_record_documents
  WHERE record_id = NEW.record_id;

  NEW.version_no := v_next_version;
  NEW.generated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_document_metadata_rules ON public.production_record_documents;
CREATE TRIGGER trg_document_metadata_rules
BEFORE INSERT ON public.production_record_documents
FOR EACH ROW
EXECUTE FUNCTION public.enforce_document_metadata_rules();

REVOKE ALL ON FUNCTION public.enforce_document_metadata_rules() FROM PUBLIC, anon, authenticated;

-- 14. Atomic RPC: Generate Collision-Free Application Code
CREATE OR REPLACE FUNCTION public.generate_application_code(
  p_form_type public.form_type_id,
  p_production_date date DEFAULT current_date
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_type_code text;
  v_year text;
  v_counter_key text;
  v_next_seq integer;
  v_candidate text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_actor.active = false THEN
    RAISE EXCEPTION 'Inactive or missing user profile.' USING ERRCODE = '42501';
  END IF;

  IF v_actor.role NOT IN ('Administrator', 'Supervisor', 'Production Operator') THEN
    RAISE EXCEPTION 'Insufficient role permissions to generate an application code.'
      USING ERRCODE = '42501';
  END IF;

  v_type_code := public.form_type_code_prefix(p_form_type);
  v_year := to_char(coalesce(p_production_date, current_date), 'YYYY');
  v_counter_key := v_type_code || ':' || v_year;

  LOOP
    INSERT INTO public.application_counters (counter_key, last_value, updated_at)
    VALUES (v_counter_key, 1, now())
    ON CONFLICT (counter_key)
    DO UPDATE SET
      last_value = public.application_counters.last_value + 1,
      updated_at = now()
    RETURNING last_value INTO v_next_seq;

    v_candidate := 'HUL-' || v_type_code || '-' || v_year || '-' || lpad(v_next_seq::text, 4, '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.production_records WHERE application_code = v_candidate
    );
  END LOOP;

  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_application_code(public.form_type_id, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_application_code(public.form_type_id, date) TO authenticated;

-- 15. Idempotent RPC: Register Archived PDF Metadata (safe retry without duplicates)
CREATE OR REPLACE FUNCTION public.register_archived_pdf(
  p_record_id uuid,
  p_storage_path text,
  p_file_name text,
  p_file_size_bytes bigint,
  p_client_request_id uuid
)
RETURNS public.production_record_documents
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing public.production_record_documents%ROWTYPE;
  v_inserted public.production_record_documents%ROWTYPE;
BEGIN
  -- Return existing archive row cleanly if this client request already succeeded
  SELECT * INTO v_existing
  FROM public.production_record_documents
  WHERE client_request_id = p_client_request_id
    AND record_id = p_record_id;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  BEGIN
    INSERT INTO public.production_record_documents (
      record_id,
      application_code,
      storage_bucket,
      storage_path,
      file_name,
      mime_type,
      file_size_bytes,
      version_no,
      client_request_id,
      generated_by,
      generated_by_name
    )
    VALUES (
      p_record_id,
      '',
      'production-pdfs',
      p_storage_path,
      p_file_name,
      'application/pdf',
      p_file_size_bytes,
      1,
      p_client_request_id,
      auth.uid(),
      ''
    )
    RETURNING * INTO v_inserted;

    RETURN v_inserted;
  EXCEPTION
    WHEN unique_violation THEN
      SELECT * INTO v_existing
      FROM public.production_record_documents
      WHERE client_request_id = p_client_request_id
        AND record_id = p_record_id;

      IF FOUND THEN
        RETURN v_existing;
      END IF;
      RAISE;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.register_archived_pdf(uuid, text, text, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_archived_pdf(uuid, text, text, bigint, uuid) TO authenticated;
