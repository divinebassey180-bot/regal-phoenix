import mammoth from "mammoth";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { extractText } from "unpdf";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentFormat } from "@/types/platform";
import {
  normalizeDocumentText,
  type ExtractedSection,
} from "@/server/documents/chunker";
import { extractOcrWithGemini } from "@/server/gemini/client";

export interface ExtractionResult {
  sections: ExtractedSection[];
  fullText: string;
  pageCount: number | null;
  extractionMethod: string;
  ocrApplied: boolean;
  metadata: Record<string, unknown>;
}

function splitMarkdownSections(
  text: string,
  defaultHeading: string | null = null
): ExtractedSection[] {
  const normalized = normalizeDocumentText(text);
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const sections: ExtractedSection[] = [];
  let currentHeading: string | null = defaultHeading;
  let buffer: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const content = buffer.join("\n").trim();
      if (content) {
        sections.push({
          pageNumber: null,
          sectionHeading: currentHeading,
          text: content,
        });
      }
      currentHeading = headingMatch[1].trim();
      buffer = [];
    } else {
      buffer.push(line);
    }
  }

  const tail = buffer.join("\n").trim();
  if (tail) {
    sections.push({
      pageNumber: null,
      sectionHeading: currentHeading,
      text: tail,
    });
  }

  return sections;
}

function collectXmlText(node: unknown, out: string[]): void {
  if (node == null) return;
  if (typeof node === "string" || typeof node === "number") {
    const s = String(node).trim();
    if (s) out.push(s);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectXmlText(item, out);
    return;
  }
  if (typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === "a:t" || k === "t") {
        collectXmlText(v, out);
      } else if (!k.startsWith("@_")) {
        collectXmlText(v, out);
      }
    }
  }
}

function parseCsvRows(rawCsv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i++) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function formatRowsAsStructuredText(rows: string[][]): string {
  if (rows.length === 0) return "";
  const headers = rows[0];
  if (rows.length === 1) {
    return headers.join(" | ");
  }
  const lines: string[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const pairs = cells.map((val, idx) => {
      const col = headers[idx] || `Col ${idx + 1}`;
      return `${col}: ${val}`;
    });
    lines.push(`Row ${r}: ${pairs.join(" | ")}`);
  }
  return lines.join("\n");
}

export async function extractDocumentContent(params: {
  format: DocumentFormat;
  mimeType: string;
  fileName: string;
  buffer: Buffer;
  supabase?: SupabaseClient;
  organisationId?: string;
  projectId?: string;
  userId?: string;
}): Promise<ExtractionResult> {
  const { format, buffer, fileName, mimeType } = params;

  if (format === "markdown" || format === "text") {
    const raw = buffer.toString("utf8");
    const sections =
      format === "markdown"
        ? splitMarkdownSections(raw, fileName)
        : [
            {
              pageNumber: null,
              sectionHeading: fileName,
              text: normalizeDocumentText(raw),
            },
          ].filter((s) => s.text.length > 0);
    return {
      sections,
      fullText: sections.map((s) => s.text).join("\n\n"),
      pageCount: 1,
      extractionMethod: format === "markdown" ? "markdown-parser" : "utf8-text",
      ocrApplied: false,
      metadata: {},
    };
  }

  if (format === "json") {
    const raw = buffer.toString("utf8");
    const parsed = JSON.parse(raw);
    const pretty = JSON.stringify(parsed, null, 2);
    const sections: ExtractedSection[] = [];
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [key, val] of Object.entries(parsed)) {
        sections.push({
          pageNumber: null,
          sectionHeading: key,
          text:
            typeof val === "string"
              ? `${key}: ${val}`
              : `${key}:\n${JSON.stringify(val, null, 2)}`,
        });
      }
    } else {
      sections.push({
        pageNumber: null,
        sectionHeading: fileName,
        text: pretty,
      });
    }
    return {
      sections,
      fullText: pretty,
      pageCount: 1,
      extractionMethod: "json-parser",
      ocrApplied: false,
      metadata: {},
    };
  }

  if (format === "csv") {
    const raw = buffer.toString("utf8");
    const rows = parseCsvRows(raw);
    const text = formatRowsAsStructuredText(rows);
    return {
      sections: text
        ? [{ pageNumber: 1, sectionHeading: fileName, text }]
        : [],
      fullText: text,
      pageCount: 1,
      extractionMethod: "csv-parser",
      ocrApplied: false,
      metadata: { rowCount: rows.length },
    };
  }

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sections: ExtractedSection[] = [];
    let sheetIndex = 0;

    workbook.eachSheet((sheet) => {
      sheetIndex++;
      const rows: string[][] = [];
      sheet.eachRow({ includeEmpty: false }, (row) => {
        const vals = (row.values as unknown[]).slice(1).map((cell) => {
          if (cell == null) return "";
          if (typeof cell === "object" && "text" in cell) {
            return String((cell as { text: unknown }).text ?? "").trim();
          }
          if (typeof cell === "object" && "result" in cell) {
            return String((cell as { result: unknown }).result ?? "").trim();
          }
          return String(cell).trim();
        });
        if (vals.some((v) => v.length > 0)) rows.push(vals);
      });
      const text = formatRowsAsStructuredText(rows);
      if (text) {
        sections.push({
          pageNumber: sheetIndex,
          sectionHeading: sheet.name,
          text,
        });
      }
    });

    return {
      sections,
      fullText: sections
        .map((s) => `## ${s.sectionHeading}\n${s.text}`)
        .join("\n\n"),
      pageCount: sheetIndex || 1,
      extractionMethod: "exceljs",
      ocrApplied: false,
      metadata: { sheetCount: sheetIndex },
    };
  }

  if (format === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const raw = normalizeDocumentText(result.value ?? "");
    const paragraphs = raw.split(/\n{2,}/).filter(Boolean);
    const sections: ExtractedSection[] = [];
    let currentHeading: string | null = fileName;
    let chunkBuf: string[] = [];

    for (const para of paragraphs) {
      // Heuristic heading detection for short title-like lines
      if (para.length <= 80 && !para.endsWith(".") && !para.includes("\n")) {
        if (chunkBuf.length > 0) {
          sections.push({
            pageNumber: null,
            sectionHeading: currentHeading,
            text: chunkBuf.join("\n\n"),
          });
          chunkBuf = [];
        }
        currentHeading = para;
      } else {
        chunkBuf.push(para);
      }
    }
    if (chunkBuf.length > 0) {
      sections.push({
        pageNumber: null,
        sectionHeading: currentHeading,
        text: chunkBuf.join("\n\n"),
      });
    } else if (sections.length === 0 && raw) {
      sections.push({ pageNumber: null, sectionHeading: fileName, text: raw });
    }

    return {
      sections,
      fullText: raw,
      pageCount: null,
      extractionMethod: "mammoth-docx",
      ocrApplied: false,
      metadata: { warnings: result.messages.length },
    };
  }

  if (format === "pptx") {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({ ignoreAttributes: false });
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      });

    const sections: ExtractedSection[] = [];
    for (const slidePath of slideFiles) {
      const slideNum = Number(slidePath.match(/slide(\d+)\.xml/)?.[1] ?? 1);
      const xmlText = await zip.files[slidePath].async("string");
      const parsed = parser.parse(xmlText);
      const runs: string[] = [];
      collectXmlText(parsed, runs);
      const text = normalizeDocumentText(runs.join(" "));
      if (text) {
        sections.push({
          pageNumber: slideNum,
          sectionHeading: `Slide ${slideNum}`,
          text,
        });
      }
    }

    return {
      sections,
      fullText: sections
        .map((s) => `## ${s.sectionHeading}\n${s.text}`)
        .join("\n\n"),
      pageCount: slideFiles.length,
      extractionMethod: "jszip-pptx-xml",
      ocrApplied: false,
      metadata: { slideCount: slideFiles.length },
    };
  }

  if (format === "pdf") {
    const { totalPages, text: pages } = await extractText(
      new Uint8Array(buffer),
      { mergePages: false }
    );
    const sections: ExtractedSection[] = [];
    pages.forEach((pageText, idx) => {
      const normalized = normalizeDocumentText(pageText);
      if (normalized) {
        sections.push({
          pageNumber: idx + 1,
          sectionHeading: `Page ${idx + 1}`,
          text: normalized,
        });
      }
    });

    const combinedText = sections.map((s) => s.text).join("\n\n");
    if (
      combinedText.length < 40 &&
      params.supabase &&
      params.organisationId &&
      params.userId
    ) {
      // Scanned or image-only PDF: fall back to Gemini multimodal OCR
      const ocrText = await extractOcrWithGemini({
        supabase: params.supabase,
        organisationId: params.organisationId,
        projectId: params.projectId,
        userId: params.userId,
        mimeType: "application/pdf",
        buffer,
        fileName,
      });
      const ocrSections = splitMarkdownSections(ocrText, "Scanned PDF (OCR)");
      return {
        sections: ocrSections,
        fullText: ocrText,
        pageCount: totalPages,
        extractionMethod: "gemini-pdf-ocr",
        ocrApplied: true,
        metadata: { totalPages, fallbackReason: "sparse_pdf_text" },
      };
    }

    return {
      sections,
      fullText: combinedText,
      pageCount: totalPages,
      extractionMethod: "unpdf",
      ocrApplied: false,
      metadata: { totalPages },
    };
  }

  if (format === "png" || format === "jpeg" || format === "webp") {
    if (!params.supabase || !params.organisationId || !params.userId) {
      throw new Error("Gemini OCR context is required for image extraction.");
    }
    const ocrText = await extractOcrWithGemini({
      supabase: params.supabase,
      organisationId: params.organisationId,
      projectId: params.projectId,
      userId: params.userId,
      mimeType,
      buffer,
      fileName,
    });
    const sections = splitMarkdownSections(ocrText, fileName);
    return {
      sections,
      fullText: ocrText,
      pageCount: 1,
      extractionMethod: "gemini-vision-ocr",
      ocrApplied: true,
      metadata: {},
    };
  }

  throw new Error(`Unsupported document format: ${format}`);
}
