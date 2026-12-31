export interface ExtractedSection {
  pageNumber: number | null;
  sectionHeading: string | null;
  text: string;
}

export interface DocumentChunkInput {
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
  pageNumber: number | null;
  sectionHeading: string | null;
  metadata: Record<string, unknown>;
}

export function normalizeDocumentText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function chunkExtractedSections(
  sections: ExtractedSection[],
  options: { maxChars?: number; overlapChars?: number } = {}
): DocumentChunkInput[] {
  const maxChars = options.maxChars ?? 1000;
  const overlapChars = options.overlapChars ?? 160;
  const chunks: DocumentChunkInput[] = [];

  for (const section of sections) {
    const cleanText = normalizeDocumentText(section.text);
    if (!cleanText) continue;

    if (cleanText.length <= maxChars) {
      chunks.push({
        chunkIndex: chunks.length,
        content: cleanText,
        tokenEstimate: estimateTokenCount(cleanText),
        pageNumber: section.pageNumber,
        sectionHeading: section.sectionHeading,
        metadata: {},
      });
      continue;
    }

    let start = 0;
    while (start < cleanText.length) {
      let end = Math.min(start + maxChars, cleanText.length);

      if (end < cleanText.length) {
        const paraBreak = cleanText.lastIndexOf("\n\n", end);
        const lineBreak = cleanText.lastIndexOf("\n", end);
        const sentenceBreak = cleanText.lastIndexOf(". ", end);
        const minSplit = start + Math.floor(maxChars * 0.45);

        if (paraBreak > minSplit) {
          end = paraBreak + 2;
        } else if (lineBreak > minSplit) {
          end = lineBreak + 1;
        } else if (sentenceBreak > minSplit) {
          end = sentenceBreak + 2;
        }
      }

      const slice = cleanText.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({
          chunkIndex: chunks.length,
          content: slice,
          tokenEstimate: estimateTokenCount(slice),
          pageNumber: section.pageNumber,
          sectionHeading: section.sectionHeading,
          metadata: {},
        });
      }

      if (end >= cleanText.length) break;
      const nextStart = Math.max(start + 1, end - overlapChars);
      start = nextStart;
    }
  }

  return chunks;
}
