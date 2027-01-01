"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Download,
  Eye,
  FileText,
  History,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ProjectAssistantPanel } from "@/components/workspace/ProjectAssistantPanel";
import type {
  DocumentRecord,
  DocumentRetrievalMatch,
  DocumentVersionRecord,
  Project,
} from "@/types/platform";

interface ChunkPreview {
  id: string;
  chunk_index: number;
  page_number: number | null;
  section_heading: string | null;
  content: string;
  token_estimate: number;
}

export function KnowledgeBaseClient({
  orgSlug,
  organisationName,
  projects,
  initialProjectId,
  initialDocuments,
  canManage,
}: {
  orgSlug: string;
  organisationName: string;
  projects: Project[];
  initialProjectId: string | null;
  initialDocuments: DocumentRecord[];
  canManage: boolean;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<"documents" | "assistant">(
    "documents"
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialProjectId ?? ""
  );
  const [documents, setDocuments] =
    useState<DocumentRecord[]>(initialDocuments);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [title, setTitle] = useState("");
  const [targetVersionDocId, setTargetVersionDocId] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<DocumentRetrievalMatch[]>(
    []
  );
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [inspectDoc, setInspectDoc] = useState<{
    document: DocumentRecord;
    versions: DocumentVersionRecord[];
    chunks: ChunkPreview[];
  } | null>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

  async function handleProjectSwitch(nextProjectId: string) {
    setSelectedProjectId(nextProjectId);
    setSearchMatches([]);
    setHasSearched(false);
    setInspectDoc(null);
    if (!nextProjectId) {
      setDocuments([]);
      return;
    }
    setLoadingDocs(true);
    const res = await fetch(
      `/api/workspace/${orgSlug}/documents?project_id=${encodeURIComponent(
        nextProjectId
      )}`
    );
    const json = await res.json();
    if (res.ok) {
      setDocuments(json.documents ?? []);
    }
    setLoadingDocs(false);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadStatus(null);

    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setUploadError("Please select a file to upload.");
      return;
    }
    if (!selectedProjectId) {
      setUploadError("Select a target project first.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("project_id", selectedProjectId);
      if (title.trim()) formData.append("title", title.trim());
      if (targetVersionDocId) {
        formData.append("document_id", targetVersionDocId);
      }

      const res = await fetch(`/api/workspace/${orgSlug}/documents`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setUploadError(json.error || "Document ingestion failed.");
        setUploading(false);
        return;
      }

      const doc = json.document as DocumentRecord;
      setDocuments((prev) => {
        const idx = prev.findIndex((d) => d.id === doc.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = doc;
          return next;
        }
        return [doc, ...prev];
      });

      setUploadStatus(
        json.deduplicated
          ? `"${doc.title}" already indexed with identical content (v${doc.version_count}).`
          : `Indexed "${doc.title}" v${doc.version_count} (${doc.chunk_count} chunks).`
      );
      setTitle("");
      setTargetVersionDocId("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setUploading(false);
      router.refresh();
    } catch {
      setUploadError("Network error during document ingestion.");
      setUploading(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId || !searchQuery.trim()) return;
    setSearchError(null);
    setSearching(true);
    setHasSearched(true);

    try {
      const res = await fetch(`/api/workspace/${orgSlug}/documents/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: selectedProjectId,
          query: searchQuery.trim(),
          match_count: 8,
          min_similarity: 0.2,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSearchError(json.error || "Search failed.");
        setSearching(false);
        return;
      }
      setSearchMatches(json.matches ?? []);
      setSearching(false);
    } catch {
      setSearchError("Network error while searching knowledge base.");
      setSearching(false);
    }
  }

  async function handleInspect(documentId: string) {
    setLoadingInspect(true);
    const res = await fetch(
      `/api/workspace/${orgSlug}/documents/${documentId}`
    );
    const json = await res.json();
    if (res.ok) {
      setInspectDoc(json);
    }
    setLoadingInspect(false);
  }

  async function handleDownload(documentId: string, versionId?: string) {
    const query = versionId
      ? `?version_id=${encodeURIComponent(versionId)}`
      : "";
    const res = await fetch(
      `/api/workspace/${orgSlug}/documents/${documentId}/download${query}`
    );
    const json = await res.json();
    if (res.ok && json.url) {
      window.open(json.url, "_blank", "noopener,noreferrer");
    }
  }

  async function handleDelete(documentId: string) {
    const res = await fetch(
      `/api/workspace/${orgSlug}/documents/${documentId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== documentId));
      if (inspectDoc?.document.id === documentId) {
        setInspectDoc(null);
      }
      router.refresh();
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Document Intelligence &amp; RAG
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Knowledge Base — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Private project-scoped document storage, OCR, versioned chunking,
            and pgvector semantic retrieval.
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-60">
          <label className="block text-[10px] tracking-[0.16em] text-[var(--muted-ivory)]/70 uppercase">
            Active Project Scope
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => handleProjectSwitch(e.target.value)}
            aria-label="Select project scope"
            className="mt-1.5 min-h-[44px] w-full border border-[var(--antique-gold)]/40 bg-[var(--charcoal)]/40 px-3.5 py-2 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
          >
            {projects.length === 0 ? (
              <option value="">No accessible projects</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.visibility})
                </option>
              ))
            )}
          </select>
        </div>
      </header>

      {projects.length === 0 ? (
        <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-8 text-center text-xs text-[var(--muted-ivory)]">
          Create or request access to a project before uploading knowledge base
          documents.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 border-b border-[var(--charcoal)] pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("documents")}
              className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 text-xs tracking-[0.1em] uppercase transition-colors ${
                activeTab === "documents"
                  ? "border-[var(--antique-gold)] bg-[var(--antique-gold)] font-semibold text-[var(--obsidian)]"
                  : "border-[var(--charcoal)] bg-[var(--charcoal)]/30 text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Documents &amp; Retrieval
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("assistant")}
              className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 text-xs tracking-[0.1em] uppercase transition-colors ${
                activeTab === "assistant"
                  ? "border-[var(--antique-gold)] bg-[var(--antique-gold)] font-semibold text-[var(--obsidian)]"
                  : "border-[var(--charcoal)] bg-[var(--charcoal)]/30 text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              AI Research Assistant
            </button>
          </div>

          {activeTab === "assistant" ? (
            <ProjectAssistantPanel
              orgSlug={orgSlug}
              projectId={selectedProjectId || null}
              projectName={
                projects.find((p) => p.id === selectedProjectId)?.name
              }
            />
          ) : (
            <>
              {/* Upload & Ingest Panel */}
          {canManage && (
            <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:p-6">
              <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                <Upload className="h-3.5 w-3.5 shrink-0" />
                Ingest Document (PDF, DOCX, PPTX, XLSX, CSV, PNG/JPEG/WEBP,
                JSON, MD, TXT)
              </h2>

              {uploadError && (
                <div
                  role="alert"
                  className="mt-4 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
                >
                  {uploadError}
                </div>
              )}
              {uploadStatus && (
                <div
                  role="status"
                  className="mt-4 border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-3 text-xs text-[var(--champagne)]"
                >
                  {uploadStatus}
                </div>
              )}

              <form
                onSubmit={handleUpload}
                className="mt-4 grid gap-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Document title (optional)"
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={targetVersionDocId}
                    onChange={(e) => setTargetVersionDocId(e.target.value)}
                    aria-label="Upload as new version of existing document"
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2.5 text-xs text-[var(--ivory)]"
                  >
                    <option value="">New Document</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        New version of: {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.pptx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.json,.md,.markdown,.txt"
                    className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--muted-ivory)] file:mr-3 file:border-0 file:bg-[var(--charcoal)] file:px-2.5 file:py-1 file:text-[11px] file:text-[var(--champagne)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={uploading}
                    className="min-h-[44px] w-full border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
                  >
                    {uploading ? "Indexing..." : "Upload"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Semantic Retrieval Tester */}
          <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
            <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              <Search className="h-3.5 w-3.5" />
              Semantic Retrieval &amp; Citations
            </h2>

            <form
              onSubmit={handleSearch}
              className="mt-4 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ask a question or search project knowledge..."
                className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-4 py-2.5 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
              />
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
              >
                {searching ? "Searching..." : "Retrieve"}
              </button>
            </form>

            {searchError && (
              <div
                role="alert"
                className="mt-4 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
              >
                {searchError}
              </div>
            )}

            {hasSearched && !searching && (
              <div className="mt-5 space-y-3">
                {searchMatches.length === 0 ? (
                  <p className="text-xs text-[var(--muted-ivory)]/70">
                    No matching chunks above similarity threshold in this
                    project.
                  </p>
                ) : (
                  searchMatches.map((m) => (
                    <div
                      key={m.chunk_id}
                      className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--charcoal)] pb-2">
                        <span className="text-xs font-semibold text-[var(--champagne)]">
                          {m.document_title}{" "}
                          <span className="font-normal text-[var(--muted-ivory)]/65">
                            ({m.file_name})
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] tracking-[0.1em] uppercase">
                          {m.page_number && (
                            <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[var(--muted-ivory)]">
                              Page {m.page_number}
                            </span>
                          )}
                          {m.section_heading && (
                            <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[var(--muted-ivory)]">
                              {m.section_heading}
                            </span>
                          )}
                          <span className="border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2 py-0.5 text-[var(--antique-gold)]">
                            {(m.similarity * 100).toFixed(1)}% match
                          </span>
                        </div>
                      </div>
                      <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-[var(--ivory)]">
                        {m.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* Document Library */}
          <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
            <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              <FileText className="h-3.5 w-3.5" />
              Project Documents ({documents.length})
            </h2>

            {loadingDocs ? (
              <p className="mt-4 text-xs text-[var(--muted-ivory)]">
                Loading documents...
              </p>
            ) : documents.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--muted-ivory)]/70">
                No documents indexed in this project yet.
              </p>
            ) : (
              <>
                {/* Mobile Card Layout */}
                <div className="mt-4 space-y-3 md:hidden">
                  {documents.map((doc) => (
                    <article
                      key={doc.id}
                      className="space-y-3 border border-[var(--charcoal)] bg-[var(--obsidian)]/80 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-sm font-semibold text-[var(--ivory)]">
                            {doc.title}
                          </h3>
                          <p className="truncate text-[11px] text-[var(--muted-ivory)]/65">
                            {doc.file_name}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 border px-2 py-0.5 text-[10px] uppercase ${
                            doc.processing_status === "ready"
                              ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-300"
                              : doc.processing_status === "failed"
                                ? "border-red-500/40 bg-red-950/30 text-red-300"
                                : "border-[var(--antique-gold)]/40 text-[var(--champagne)]"
                          }`}
                        >
                          {doc.processing_status}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px] text-[var(--muted-ivory)]/80">
                        <span className="border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-2 py-0.5 uppercase">
                          {doc.file_format}
                        </span>
                        <span>v{doc.version_count}</span>
                        <span>· {doc.chunk_count} chunks</span>
                      </div>

                      {doc.processing_error && (
                        <p className="text-[11px] text-red-300">
                          {doc.processing_error}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleInspect(doc.id)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border border-[var(--charcoal)] px-3 py-2 text-xs text-[var(--ivory)] hover:border-[var(--antique-gold)]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(doc.id)}
                          aria-label={`Download ${doc.title}`}
                          className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-[var(--muted-ivory)] hover:border-[var(--antique-gold)]"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            aria-label={`Delete ${doc.title}`}
                            className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-[var(--muted-ivory)] hover:border-red-500/50 hover:text-red-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table Layout */}
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--charcoal)] text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
                        <th className="py-2.5 pr-4">Document</th>
                        <th className="py-2.5 pr-4">Format</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Version</th>
                        <th className="py-2.5 pr-4">Chunks</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--charcoal)]">
                      {documents.map((doc) => (
                        <tr key={doc.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-[var(--ivory)]">
                              {doc.title}
                            </p>
                            <p className="text-[11px] text-[var(--muted-ivory)]/65">
                              {doc.file_name}
                            </p>
                            {doc.processing_error && (
                              <p className="mt-1 text-[11px] text-red-300">
                                {doc.processing_error}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-4 uppercase">
                            <span className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-0.5 text-[10px]">
                              {doc.file_format}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`border px-2 py-0.5 text-[10px] uppercase ${
                                doc.processing_status === "ready"
                                  ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-300"
                                  : doc.processing_status === "failed"
                                    ? "border-red-500/40 bg-red-950/30 text-red-300"
                                    : "border-[var(--antique-gold)]/40 text-[var(--champagne)]"
                              }`}
                            >
                              {doc.processing_status}
                            </span>
                          </td>
                          <td className="py-3 pr-4">v{doc.version_count}</td>
                          <td className="py-3 pr-4">{doc.chunk_count}</td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleInspect(doc.id)}
                                title="Inspect chunks & versions"
                                className="border border-[var(--charcoal)] p-1.5 text-[var(--muted-ivory)] hover:border-[var(--antique-gold)] hover:text-[var(--ivory)]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownload(doc.id)}
                                title="Signed private download"
                                className="border border-[var(--charcoal)] p-1.5 text-[var(--muted-ivory)] hover:border-[var(--antique-gold)] hover:text-[var(--ivory)]"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(doc.id)}
                                  title="Delete document"
                                  className="border border-[var(--charcoal)] p-1.5 text-[var(--muted-ivory)] hover:border-red-500/50 hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
            </>
          )}
        </>
      )}

      {/* Inspect Document Modal */}
      {(inspectDoc || loadingInspect) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto border border-[var(--antique-gold)]/40 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-4">
              <div className="min-w-0 pr-2">
                <p className="text-[10px] tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                  Document Inspector
                </p>
                <h2 className="truncate font-display text-base font-semibold text-[var(--ivory)]">
                  {inspectDoc?.document.title ?? "Loading..."}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                aria-label="Close document inspector"
                className="flex h-11 w-11 shrink-0 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inspectDoc && (
              <div className="mt-5 space-y-6">
                <div>
                  <h3 className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] text-[var(--champagne)] uppercase">
                    <History className="h-3.5 w-3.5 text-[var(--antique-gold)]" />
                    Versions ({inspectDoc.versions.length})
                  </h3>
                  <ul className="mt-2 divide-y divide-[var(--charcoal)] border border-[var(--charcoal)]">
                    {inspectDoc.versions.map((v) => (
                      <li
                        key={v.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[var(--ivory)]">
                            v{v.version_number}
                          </span>{" "}
                          <span className="text-[var(--muted-ivory)]/70">
                            · {v.extraction_method}
                            {v.ocr_applied ? " (OCR)" : ""} ·{" "}
                            {(v.byte_size / 1024).toFixed(1)} KB
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleDownload(inspectDoc.document.id, v.id)
                          }
                          className="text-[11px] text-[var(--antique-gold)] hover:underline"
                        >
                          Signed Download
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-[11px] font-medium tracking-[0.14em] text-[var(--champagne)] uppercase">
                    Indexed Chunks ({inspectDoc.chunks.length})
                  </h3>
                  <div className="mt-2 space-y-2.5">
                    {inspectDoc.chunks.map((c) => (
                      <div
                        key={c.id}
                        className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-3"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[var(--antique-gold)] uppercase">
                          <span>
                            Chunk #{c.chunk_index + 1}
                            {c.page_number ? ` · Page ${c.page_number}` : ""}
                            {c.section_heading
                              ? ` · ${c.section_heading}`
                              : ""}
                          </span>
                          <span>~{c.token_estimate} tokens</span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-xs text-[var(--ivory)]">
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
