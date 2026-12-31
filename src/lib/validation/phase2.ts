import { z } from "zod";
import type { DocumentFormat } from "@/types/platform";

export const MAX_DOCUMENT_BYTES = 26_214_400; // 25 MB

const EXT_TO_FORMAT: Record<string, DocumentFormat> = {
  pdf: "pdf",
  docx: "docx",
  pptx: "pptx",
  xlsx: "xlsx",
  csv: "csv",
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  webp: "webp",
  json: "json",
  md: "markdown",
  markdown: "markdown",
  txt: "text",
};

const MIME_TO_FORMAT: Record<string, DocumentFormat> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "application/csv": "csv",
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/webp": "webp",
  "application/json": "json",
  "text/markdown": "markdown",
  "text/plain": "text",
};

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || "document";
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.slice(0, 120) || "document";
}

export function detectDocumentFormat(
  fileName: string,
  mimeType: string
): DocumentFormat | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();

  if (ext && EXT_TO_FORMAT[ext]) {
    return EXT_TO_FORMAT[ext];
  }
  if (normalizedMime && MIME_TO_FORMAT[normalizedMime]) {
    return MIME_TO_FORMAT[normalizedMime];
  }
  return null;
}

export function validateMagicBytes(
  format: DocumentFormat,
  buffer: Buffer
): boolean {
  if (buffer.length === 0) return false;

  if (format === "pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (format === "docx" || format === "pptx" || format === "xlsx") {
    // ZIP container signature PK\x03\x04
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }
  if (format === "png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (format === "jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (format === "webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return true;
}

export const searchDocumentsSchema = z.object({
  project_id: z.string().uuid("Valid project ID is required"),
  query: z.string().trim().min(2, "Search query is required").max(1000),
  match_count: z.coerce.number().int().min(1).max(20).optional().default(8),
  min_similarity: z.coerce.number().min(0).max(1).optional().default(0.25),
});
