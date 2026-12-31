import { generateSlug } from "@/lib/slug";

export function normalizeDomain(websiteOrUrl?: string | null): string | null {
  if (!websiteOrUrl) return null;
  const trimmed = websiteOrUrl.trim();
  if (!trimmed) return null;

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

export function buildLeadDedupKey(params: {
  website?: string | null;
  companyName: string;
}): { normalizedDomain: string | null; dedupKey: string } {
  const domain = normalizeDomain(params.website);
  if (domain) {
    return {
      normalizedDomain: domain,
      dedupKey: `domain:${domain}`,
    };
  }
  return {
    normalizedDomain: null,
    dedupKey: `name:${generateSlug(params.companyName)}`,
  };
}

/**
 * Verifies that an extracted email actually appears verbatim in the fetched
 * external source text so AI cannot hallucinate contact emails.
 */
export function verifyEmailPresentInSources(
  candidateEmail: string | null | undefined,
  rawSources: string[]
): string | null {
  if (!candidateEmail) return null;
  const cleaned = candidateEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return null;

  const combined = rawSources.join("\n").toLowerCase();
  if (!combined.includes(cleaned)) {
    return null;
  }
  return cleaned;
}

export function extractPublicEmailsFromText(text: string): string[] {
  const matches =
    text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) ?? [];
  const seen = new Set<string>();
  for (const m of matches) {
    const lower = m.toLowerCase();
    if (
      !lower.endsWith(".png") &&
      !lower.endsWith(".jpg") &&
      !lower.endsWith(".webp") &&
      !lower.includes("example.com")
    ) {
      seen.add(lower);
    }
  }
  return [...seen];
}
