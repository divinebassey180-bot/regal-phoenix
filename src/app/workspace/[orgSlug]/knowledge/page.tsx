import { requireWorkspacePage } from "@/server/auth/context";
import { ModuleStageNotice } from "@/components/workspace/ModuleStageNotice";

export const dynamic = "force-dynamic";

export default async function KnowledgeModulePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);

  return (
    <ModuleStageNotice
      orgSlug={orgSlug}
      organisationName={ctx.organisation.name}
      phase="Phase 2"
      title="Knowledge Base & Document Intelligence"
      description="Multi-format document ingestion, private storage, OCR, versioned chunking, pgvector semantic retrieval, and cited AI reasoning."
      plannedCapabilities={[
        "Private Supabase Storage buckets & signed downloads",
        "PDF, DOCX, PPTX, XLSX, CSV, JSON, Markdown & image OCR",
        "Page/section-preserving chunking & pgvector HNSW retrieval",
        "Tenant & project-scoped RAG citations",
      ]}
    />
  );
}
