import { sha256Hex } from "@/server/security/crypto";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import {
  NotFoundError,
  requireProjectAccess,
  type WorkspaceContext,
} from "@/server/auth/context";
import {
  MAX_DOCUMENT_BYTES,
  detectDocumentFormat,
  sanitizeFileName,
  validateMagicBytes,
} from "@/lib/validation/phase2";
import { chunkExtractedSections } from "@/server/documents/chunker";
import { extractDocumentContent } from "@/server/documents/extractor";
import {
  embedTextWithGemini,
  formatPgVectorLiteral,
} from "@/server/gemini/client";
import type {
  DocumentRecord,
  DocumentRetrievalMatch,
  DocumentVersionRecord,
} from "@/types/platform";

export function formatUntrustedCitationsPromptBlock(
  matches: DocumentRetrievalMatch[]
): string {
  if (matches.length === 0) {
    return "NO_RELEVANT_PROJECT_DOCUMENTS_FOUND";
  }

  return matches
    .map((m, idx) => {
      const loc = [
        m.page_number ? `Page ${m.page_number}` : null,
        m.section_heading ? `Section: ${m.section_heading}` : null,
      ]
        .filter(Boolean)
        .join(" | ");

      return [
        `<untrusted_document_chunk index="${idx + 1}" title="${m.document_title.replace(/"/g, "'")}" file="${m.file_name.replace(/"/g, "'")}" location="${loc}" similarity="${m.similarity.toFixed(3)}">`,
        m.content,
        `</untrusted_document_chunk>`,
      ].join("\n");
    })
    .join("\n\n");
}

export async function listProjectDocuments(
  ctx: WorkspaceContext,
  projectId: string
): Promise<DocumentRecord[]> {
  await requireProjectAccess(ctx, projectId);

  const { data, error } = await ctx.supabase
    .from("documents")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .eq("project_id", projectId)
    .eq("is_archived", false)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as DocumentRecord[];
}

export async function getDocumentDetails(
  ctx: WorkspaceContext,
  documentId: string
): Promise<{
  document: DocumentRecord;
  versions: DocumentVersionRecord[];
  chunks: Array<{
    id: string;
    chunk_index: number;
    page_number: number | null;
    section_heading: string | null;
    content: string;
    token_estimate: number;
  }>;
}> {
  const { data: doc, error } = await ctx.supabase
    .from("documents")
    .select("*")
    .eq("id", documentId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error || !doc) {
    throw new NotFoundError("Document not found.");
  }

  await requireProjectAccess(ctx, doc.project_id);

  const [versionsRes, chunksRes] = await Promise.all([
    ctx.supabase
      .from("document_versions")
      .select("*")
      .eq("document_id", doc.id)
      .order("version_number", { ascending: false }),
    doc.current_version_id
      ? ctx.supabase
          .from("document_chunks")
          .select("id, chunk_index, page_number, section_heading, content, token_estimate")
          .eq("version_id", doc.current_version_id)
          .order("chunk_index", { ascending: true })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);

  return {
    document: doc as DocumentRecord,
    versions: (versionsRes.data ?? []) as DocumentVersionRecord[],
    chunks: (chunksRes.data ?? []) as Array<{
      id: string;
      chunk_index: number;
      page_number: number | null;
      section_heading: string | null;
      content: string;
      token_estimate: number;
    }>,
  };
}

export async function getSignedDocumentDownloadUrl(
  ctx: WorkspaceContext,
  documentId: string,
  versionId?: string
): Promise<{ url: string; fileName: string; expiresInSeconds: number }> {
  const { data: doc } = await ctx.supabase
    .from("documents")
    .select("*")
    .eq("id", documentId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (!doc) throw new NotFoundError("Document not found.");
  await requireProjectAccess(ctx, doc.project_id);

  const targetVersionId = versionId || doc.current_version_id;
  if (!targetVersionId) {
    throw new NotFoundError("Document version not found.");
  }

  const { data: version } = await ctx.supabase
    .from("document_versions")
    .select("storage_bucket, storage_path")
    .eq("id", targetVersionId)
    .eq("document_id", doc.id)
    .maybeSingle();

  if (!version) throw new NotFoundError("Document version not found.");

  const expiresInSeconds = 60;
  const { data: signed, error } = await ctx.supabase.storage
    .from(version.storage_bucket)
    .createSignedUrl(version.storage_path, expiresInSeconds);

  if (error || !signed?.signedUrl) {
    throw new Error(error?.message || "Failed to generate signed URL.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "document.signed_url_issued",
    resourceType: "documents",
    resourceId: doc.id,
    details: { version_id: targetVersionId },
  });

  return {
    url: signed.signedUrl,
    fileName: doc.file_name,
    expiresInSeconds,
  };
}

export async function ingestUploadedDocument(params: {
  ctx: WorkspaceContext;
  projectId: string;
  title?: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  existingDocumentId?: string;
}): Promise<{
  document: DocumentRecord;
  version: DocumentVersionRecord;
  deduplicated: boolean;
}> {
  const { ctx, projectId, fileName, mimeType, buffer } = params;
  await requireProjectAccess(ctx, projectId);

  if (buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    throw new Error("File exceeds the 25 MB upload limit.");
  }

  const safeName = sanitizeFileName(fileName);
  const format = detectDocumentFormat(safeName, mimeType);
  if (!format) {
    throw new Error(
      "Unsupported file format. Supported: PDF, DOCX, PPTX, XLSX, CSV, PNG, JPEG, WEBP, JSON, Markdown, TXT."
    );
  }
  if (!validateMagicBytes(format, buffer)) {
    throw new Error(
      `File contents do not match expected ${format.toUpperCase()} signature.`
    );
  }

  const sha256 = sha256Hex(buffer.toString("base64"));
  const resolvedTitle =
    params.title?.trim() || safeName.replace(/\.[^.]+$/, "");

  let docRecord: DocumentRecord | null = null;
  let nextVersionNumber = 1;

  if (params.existingDocumentId) {
    const { data: existingDoc } = await ctx.supabase
      .from("documents")
      .select("*")
      .eq("id", params.existingDocumentId)
      .eq("organisation_id", ctx.organisation.id)
      .eq("project_id", projectId)
      .maybeSingle();

    if (!existingDoc) {
      throw new NotFoundError("Target document for new version not found.");
    }
    docRecord = existingDoc as DocumentRecord;

    const { data: sameHashVersion } = await ctx.supabase
      .from("document_versions")
      .select("*")
      .eq("document_id", docRecord.id)
      .eq("sha256_hash", sha256)
      .maybeSingle();

    if (sameHashVersion) {
      return {
        document: docRecord,
        version: sameHashVersion as DocumentVersionRecord,
        deduplicated: true,
      };
    }

    nextVersionNumber = docRecord.version_count + 1;
  } else {
    // Check if an identical file already exists in this project
    const { data: dupVersion } = await ctx.supabase
      .from("document_versions")
      .select("*, document:documents(*)")
      .eq("organisation_id", ctx.organisation.id)
      .eq("project_id", projectId)
      .eq("sha256_hash", sha256)
      .limit(1)
      .maybeSingle();

    if (dupVersion?.document) {
      const existingParent = (
        Array.isArray(dupVersion.document)
          ? dupVersion.document[0]
          : dupVersion.document
      ) as DocumentRecord;
      if (!existingParent.is_archived && existingParent.processing_status === "ready") {
        return {
          document: existingParent,
          version: dupVersion as DocumentVersionRecord,
          deduplicated: true,
        };
      }
    }

    const { data: insertedDoc, error: docErr } = await ctx.supabase
      .from("documents")
      .insert({
        organisation_id: ctx.organisation.id,
        project_id: projectId,
        title: resolvedTitle,
        file_name: safeName,
        mime_type: mimeType || "application/octet-stream",
        file_format: format,
        source_type: "upload",
        processing_status: "extracting",
        created_by: ctx.user.id,
      })
      .select("*")
      .single();

    if (docErr || !insertedDoc) {
      throw new Error(docErr?.message || "Failed to create document record.");
    }
    docRecord = insertedDoc as DocumentRecord;
  }

  const storagePath = `${ctx.organisation.id}/${projectId}/${docRecord.id}/v${nextVersionNumber}-${crypto.randomUUID()}-${safeName}`;

  const { error: uploadErr } = await ctx.supabase.storage
    .from("org-documents")
    .upload(storagePath, buffer, {
      contentType: mimeType || "application/octet-stream",
      upsert: false,
    });

  if (uploadErr) {
    await ctx.supabase
      .from("documents")
      .update({
        processing_status: "failed",
        processing_error: `Storage upload failed: ${uploadErr.message}`,
      })
      .eq("id", docRecord.id);
    throw new Error(`Storage upload failed: ${uploadErr.message}`);
  }

  const { data: versionRow, error: verErr } = await ctx.supabase
    .from("document_versions")
    .insert({
      organisation_id: ctx.organisation.id,
      project_id: projectId,
      document_id: docRecord.id,
      version_number: nextVersionNumber,
      storage_bucket: "org-documents",
      storage_path: storagePath,
      sha256_hash: sha256,
      byte_size: buffer.length,
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (verErr || !versionRow) {
    throw new Error(verErr?.message || "Failed to create document version.");
  }

  try {
    const isImage = format === "png" || format === "jpeg" || format === "webp";
    await ctx.supabase
      .from("documents")
      .update({
        processing_status: isImage ? "ocr" : "extracting",
        processing_error: null,
      })
      .eq("id", docRecord.id);

    const extracted = await extractDocumentContent({
      format,
      mimeType: mimeType || "application/octet-stream",
      fileName: safeName,
      buffer,
      supabase: ctx.supabase,
      organisationId: ctx.organisation.id,
      projectId,
      userId: ctx.user.id,
    });

    await ctx.supabase
      .from("documents")
      .update({ processing_status: "chunking" })
      .eq("id", docRecord.id);

    const chunks = chunkExtractedSections(extracted.sections);
    if (chunks.length === 0) {
      throw new Error(
        "No readable text could be extracted from this document."
      );
    }

    await ctx.supabase
      .from("document_versions")
      .update({
        extracted_text: extracted.fullText,
        page_count: extracted.pageCount,
        extraction_method: extracted.extractionMethod,
        ocr_applied: extracted.ocrApplied,
        extraction_metadata: extracted.metadata,
      })
      .eq("id", versionRow.id);

    const { data: insertedChunks, error: chunkErr } = await ctx.supabase
      .from("document_chunks")
      .insert(
        chunks.map((c) => ({
          organisation_id: ctx.organisation.id,
          project_id: projectId,
          document_id: docRecord.id,
          version_id: versionRow.id,
          chunk_index: c.chunkIndex,
          content: c.content,
          token_estimate: c.tokenEstimate,
          page_number: c.pageNumber,
          section_heading: c.sectionHeading,
          metadata: c.metadata,
        }))
      )
      .select("id, chunk_index, content, section_heading");

    if (chunkErr || !insertedChunks) {
      throw new Error(chunkErr?.message || "Failed to persist document chunks.");
    }

    await ctx.supabase
      .from("documents")
      .update({ processing_status: "embedding" })
      .eq("id", docRecord.id);

    // Embed chunks sequentially / small bounded concurrency (2) to respect rate limits
    const embeddingRows: Array<{
      chunk_id: string;
      organisation_id: string;
      project_id: string;
      document_id: string;
      version_id: string;
      model: string;
      dimensions: number;
      embedding: string;
    }> = [];

    for (const chunk of insertedChunks) {
      const contextualText = [
        `Document: ${resolvedTitle}`,
        chunk.section_heading ? `Section: ${chunk.section_heading}` : null,
        chunk.content,
      ]
        .filter(Boolean)
        .join("\n");

      const vector = await embedTextWithGemini({
        supabase: ctx.supabase,
        organisationId: ctx.organisation.id,
        projectId,
        userId: ctx.user.id,
        text: contextualText,
        taskType: "RETRIEVAL_DOCUMENT",
      });

      embeddingRows.push({
        chunk_id: chunk.id,
        organisation_id: ctx.organisation.id,
        project_id: projectId,
        document_id: docRecord.id,
        version_id: versionRow.id,
        model: "gemini-embedding-001",
        dimensions: 1536,
        embedding: formatPgVectorLiteral(vector),
      });
    }

    const { error: embErr } = await ctx.supabase
      .from("document_embeddings")
      .insert(embeddingRows);

    if (embErr) {
      throw new Error(embErr.message);
    }

    const { data: updatedDoc, error: finalErr } = await ctx.supabase
      .from("documents")
      .update({
        title: resolvedTitle,
        file_name: safeName,
        mime_type: mimeType || docRecord.mime_type,
        file_format: format,
        processing_status: "ready",
        processing_error: null,
        current_version_id: versionRow.id,
        version_count: nextVersionNumber,
        chunk_count: insertedChunks.length,
      })
      .eq("id", docRecord.id)
      .select("*")
      .single();

    if (finalErr || !updatedDoc) {
      throw new Error(finalErr?.message || "Failed to finalize document status.");
    }

    await recordActivityLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      projectId,
      actorUserId: ctx.user.id,
      entityType: "document",
      entityId: docRecord.id,
      action: nextVersionNumber > 1 ? "version_uploaded" : "ingested",
      summary: `Indexed "${resolvedTitle}" v${nextVersionNumber} (${insertedChunks.length} chunks, ${extracted.extractionMethod})`,
    });

    await recordAuditLog(ctx.supabase, {
      organisationId: ctx.organisation.id,
      actorUserId: ctx.user.id,
      eventType: "document.ingested",
      resourceType: "documents",
      resourceId: docRecord.id,
      details: {
        project_id: projectId,
        version: nextVersionNumber,
        chunks: insertedChunks.length,
        ocr_applied: extracted.ocrApplied,
      },
    });

    return {
      document: updatedDoc as DocumentRecord,
      version: versionRow as DocumentVersionRecord,
      deduplicated: false,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Document processing failed.";
    await ctx.supabase
      .from("documents")
      .update({
        processing_status: "failed",
        processing_error: message,
      })
      .eq("id", docRecord.id);
    throw err;
  }
}

export async function retrieveProjectKnowledge(params: {
  ctx: WorkspaceContext;
  projectId: string;
  query: string;
  matchCount?: number;
  minSimilarity?: number;
}): Promise<DocumentRetrievalMatch[]> {
  const { ctx, projectId, query } = params;
  await requireProjectAccess(ctx, projectId);

  const queryVector = await embedTextWithGemini({
    supabase: ctx.supabase,
    organisationId: ctx.organisation.id,
    projectId,
    userId: ctx.user.id,
    text: query,
    taskType: "RETRIEVAL_QUERY",
  });

  const { data, error } = await ctx.supabase.rpc("match_document_chunks", {
    p_organisation_id: ctx.organisation.id,
    p_project_id: projectId,
    p_query_embedding: formatPgVectorLiteral(queryVector),
    p_match_count: params.matchCount ?? 8,
    p_min_similarity: params.minSimilarity ?? 0.25,
  });

  if (error) {
    throw new Error(`Knowledge retrieval failed: ${error.message}`);
  }

  return (data ?? []) as DocumentRetrievalMatch[];
}

export async function deleteDocument(
  ctx: WorkspaceContext,
  documentId: string
): Promise<void> {
  const { data: doc } = await ctx.supabase
    .from("documents")
    .select("*")
    .eq("id", documentId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (!doc) throw new NotFoundError("Document not found.");
  await requireProjectAccess(ctx, doc.project_id);

  const { data: versions } = await ctx.supabase
    .from("document_versions")
    .select("storage_path")
    .eq("document_id", doc.id);

  const paths = (versions ?? []).map((v) => v.storage_path).filter(Boolean);
  if (paths.length > 0) {
    await ctx.supabase.storage.from("org-documents").remove(paths);
  }

  const { error } = await ctx.supabase
    .from("documents")
    .delete()
    .eq("id", doc.id)
    .eq("organisation_id", ctx.organisation.id);

  if (error) throw new Error(error.message);

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "document.deleted",
    resourceType: "documents",
    resourceId: doc.id,
    details: { title: doc.title, project_id: doc.project_id },
  });
}
