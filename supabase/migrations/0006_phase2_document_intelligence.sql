-- Phase 2: Document Intelligence, Versioning, Chunking, pgvector Embeddings & Private Storage

-- 1. Documents
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_format text NOT NULL CHECK (
    file_format IN (
      'pdf', 'docx', 'pptx', 'xlsx', 'csv', 'google_sheet',
      'png', 'jpeg', 'webp', 'json', 'markdown', 'text'
    )
  ),
  source_type text NOT NULL DEFAULT 'upload' CHECK (
    source_type IN ('upload', 'google_sheet', 'web', 'note')
  ),
  processing_status text NOT NULL DEFAULT 'pending' CHECK (
    processing_status IN (
      'pending', 'extracting', 'ocr', 'normalising',
      'chunking', 'embedding', 'ready', 'failed'
    )
  ),
  processing_error text,
  current_version_id uuid,
  version_count int NOT NULL DEFAULT 1 CHECK (version_count >= 1),
  chunk_count int NOT NULL DEFAULT 0 CHECK (chunk_count >= 0),
  is_archived boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS documents_org_project_idx
  ON public.documents (organisation_id, project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS documents_project_status_idx
  ON public.documents (project_id, processing_status) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS documents_created_by_idx
  ON public.documents (created_by);

DROP TRIGGER IF EXISTS trg_documents_updated_at ON public.documents;
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Document Versions
CREATE TABLE IF NOT EXISTS public.document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_number int NOT NULL CHECK (version_number >= 1),
  storage_bucket text NOT NULL DEFAULT 'org-documents',
  storage_path text NOT NULL,
  sha256_hash text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size >= 0),
  extracted_text text NOT NULL DEFAULT '',
  page_count int,
  extraction_method text NOT NULL DEFAULT 'pending',
  ocr_applied boolean NOT NULL DEFAULT false,
  extraction_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);

CREATE INDEX IF NOT EXISTS doc_versions_org_project_idx
  ON public.document_versions (organisation_id, project_id);
CREATE INDEX IF NOT EXISTS doc_versions_document_idx
  ON public.document_versions (document_id, version_number DESC);
CREATE INDEX IF NOT EXISTS doc_versions_sha256_idx
  ON public.document_versions (organisation_id, project_id, sha256_hash);
CREATE INDEX IF NOT EXISTS doc_versions_created_by_idx
  ON public.document_versions (created_by);

ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_current_version_id_fkey;
ALTER TABLE public.documents
  ADD CONSTRAINT documents_current_version_id_fkey
  FOREIGN KEY (current_version_id)
  REFERENCES public.document_versions(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS documents_current_version_idx
  ON public.documents (current_version_id);

-- 3. Document Chunks
CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  chunk_index int NOT NULL CHECK (chunk_index >= 0),
  content text NOT NULL,
  token_estimate int NOT NULL DEFAULT 0 CHECK (token_estimate >= 0),
  page_number int,
  section_heading text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS doc_chunks_org_project_idx
  ON public.document_chunks (organisation_id, project_id);
CREATE INDEX IF NOT EXISTS doc_chunks_document_idx
  ON public.document_chunks (document_id);
CREATE INDEX IF NOT EXISTS doc_chunks_version_idx
  ON public.document_chunks (version_id, chunk_index);

-- 4. Document Embeddings (pgvector 1536-dim cosine similarity)
CREATE TABLE IF NOT EXISTS public.document_embeddings (
  chunk_id uuid PRIMARY KEY REFERENCES public.document_chunks(id) ON DELETE CASCADE,
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  model text NOT NULL DEFAULT 'gemini-embedding-001',
  dimensions int NOT NULL DEFAULT 1536 CHECK (dimensions = 1536),
  embedding extensions.vector(1536) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS doc_embeddings_org_project_idx
  ON public.document_embeddings (organisation_id, project_id);
CREATE INDEX IF NOT EXISTS doc_embeddings_document_idx
  ON public.document_embeddings (document_id);
CREATE INDEX IF NOT EXISTS doc_embeddings_version_idx
  ON public.document_embeddings (version_id);
CREATE INDEX IF NOT EXISTS doc_versions_project_idx
  ON public.document_versions (project_id);
CREATE INDEX IF NOT EXISTS doc_chunks_project_idx
  ON public.document_chunks (project_id);
CREATE INDEX IF NOT EXISTS doc_embeddings_project_idx
  ON public.document_embeddings (project_id);
CREATE INDEX IF NOT EXISTS doc_embeddings_hnsw_cosine_idx
  ON public.document_embeddings
  USING hnsw (embedding extensions.vector_cosine_ops);

-- 5. RLS Policies for Document Tables
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project members can view accessible documents"
  ON public.documents FOR SELECT TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, project_id)));

CREATE POLICY "Document managers can insert documents"
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can update documents"
  ON public.documents FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can delete documents"
  ON public.documents FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project members can view document versions"
  ON public.document_versions FOR SELECT TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, project_id)));

CREATE POLICY "Document managers can insert document versions"
  ON public.document_versions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can update document versions"
  ON public.document_versions FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  )
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can delete document versions"
  ON public.document_versions FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project members can view document chunks"
  ON public.document_chunks FOR SELECT TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, project_id)));

CREATE POLICY "Document managers can insert document chunks"
  ON public.document_chunks FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can delete document chunks"
  ON public.document_chunks FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

ALTER TABLE public.document_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project members can view document embeddings"
  ON public.document_embeddings FOR SELECT TO authenticated
  USING ((SELECT private.can_access_project(organisation_id, project_id)));

CREATE POLICY "Document managers can insert document embeddings"
  ON public.document_embeddings FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

CREATE POLICY "Document managers can delete document embeddings"
  ON public.document_embeddings FOR DELETE TO authenticated
  USING (
    (SELECT private.has_org_permission(organisation_id, 'documents.manage'))
    AND (SELECT private.can_access_project(organisation_id, project_id))
  );

-- 6. Private Storage Bucket & Path-Scoped RLS (org-documents)
-- Path convention: <organisation_id>/<project_id>/<document_id>/<filename>
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('org-documents', 'org-documents', false, 26214400)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 26214400;

CREATE OR REPLACE FUNCTION private.can_access_storage_doc(p_object_name text, p_require_manage boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parts text[];
  v_org_id uuid;
  v_proj_id uuid;
BEGIN
  v_parts := string_to_array(p_object_name, '/');
  IF array_length(v_parts, 1) < 3 THEN
    RETURN false;
  END IF;

  BEGIN
    v_org_id := v_parts[1]::uuid;
    v_proj_id := v_parts[2]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  IF p_require_manage THEN
    RETURN (SELECT private.has_org_permission(v_org_id, 'documents.manage'))
       AND (SELECT private.can_access_project(v_org_id, v_proj_id));
  END IF;

  RETURN (SELECT private.can_access_project(v_org_id, v_proj_id));
END;
$$;

REVOKE ALL ON FUNCTION private.can_access_storage_doc(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_storage_doc(text, boolean) TO authenticated;

DROP POLICY IF EXISTS "Project members read private org documents" ON storage.objects;
CREATE POLICY "Project members read private org documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'org-documents'
    AND (SELECT private.can_access_storage_doc(name, false))
  );

DROP POLICY IF EXISTS "Document managers upload private org documents" ON storage.objects;
CREATE POLICY "Document managers upload private org documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'org-documents'
    AND (SELECT private.can_access_storage_doc(name, true))
  );

DROP POLICY IF EXISTS "Document managers update private org documents" ON storage.objects;
CREATE POLICY "Document managers update private org documents"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'org-documents'
    AND (SELECT private.can_access_storage_doc(name, true))
  )
  WITH CHECK (
    bucket_id = 'org-documents'
    AND (SELECT private.can_access_storage_doc(name, true))
  );

DROP POLICY IF EXISTS "Document managers delete private org documents" ON storage.objects;
CREATE POLICY "Document managers delete private org documents"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'org-documents'
    AND (SELECT private.can_access_storage_doc(name, true))
  );

-- 7. Scoped Semantic Retrieval RPC (SECURITY INVOKER, strictly org + project + current version)
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  p_organisation_id uuid,
  p_project_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count int DEFAULT 8,
  p_min_similarity float DEFAULT 0.25
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  version_id uuid,
  document_title text,
  file_name text,
  file_format text,
  page_number int,
  section_heading text,
  content text,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    dc.id AS chunk_id,
    d.id AS document_id,
    de.version_id,
    d.title AS document_title,
    d.file_name,
    d.file_format,
    dc.page_number,
    dc.section_heading,
    dc.content,
    (1 - (de.embedding OPERATOR(extensions.<=>) p_query_embedding))::float AS similarity
  FROM public.document_embeddings de
  JOIN public.document_chunks dc ON dc.id = de.chunk_id
  JOIN public.documents d ON d.id = de.document_id
  WHERE de.organisation_id = p_organisation_id
    AND de.project_id = p_project_id
    AND d.current_version_id = de.version_id
    AND d.processing_status = 'ready'
    AND d.is_archived = false
    AND (1 - (de.embedding OPERATOR(extensions.<=>) p_query_embedding)) >= p_min_similarity
  ORDER BY de.embedding OPERATOR(extensions.<=>) p_query_embedding ASC
  LIMIT GREATEST(1, LEAST(p_match_count, 30));
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(uuid, uuid, extensions.vector, int, float) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_document_chunks(uuid, uuid, extensions.vector, int, float) TO authenticated;
