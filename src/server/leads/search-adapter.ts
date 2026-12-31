import type { SupabaseClient } from "@supabase/supabase-js";
import { sha256Hex } from "@/server/security/crypto";
import { extractPublicEmailsFromText } from "@/server/leads/dedup";

export interface ExternalSearchHit {
  url: string;
  title: string;
  snippet: string;
  rawContent?: string;
  discoveredEmails: string[];
  provider: string;
}

export interface SearchProviderAdapter {
  readonly providerName: string;
  search(query: string, maxResults: number): Promise<ExternalSearchHit[]>;
}

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^::1$/,
  /^fe80:/i,
  /^fc00:/i,
  /^fd/i,
];

export function assertSafeExternalUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only HTTP/HTTPS URLs are permitted.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    PRIVATE_IP_PATTERNS.some((re) => re.test(host))
  ) {
    throw new Error("Blocked unsafe internal or loopback URL.");
  }
  return parsed;
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export class TavilySearchAdapter implements SearchProviderAdapter {
  readonly providerName = "tavily";
  constructor(private readonly apiKey: string) {}

  async search(query: string, maxResults: number): Promise<ExternalSearchHit[]> {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: this.apiKey,
        query,
        max_results: maxResults,
        search_depth: "advanced",
        include_raw_content: false,
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Tavily search error (${res.status}): ${errText.slice(0, 200)}`
      );
    }

    const data = (await res.json()) as {
      results?: Array<{ url?: string; title?: string; content?: string }>;
    };

    return (data.results ?? [])
      .filter((r) => Boolean(r.url))
      .map((r) => {
        const snippet = String(r.content ?? "").slice(0, 4000);
        return {
          url: String(r.url),
          title: String(r.title ?? ""),
          snippet,
          discoveredEmails: extractPublicEmailsFromText(snippet),
          provider: this.providerName,
        };
      });
  }
}

export class SerperSearchAdapter implements SearchProviderAdapter {
  readonly providerName = "serper";
  constructor(private readonly apiKey: string) {}

  async search(query: string, maxResults: number): Promise<ExternalSearchHit[]> {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": this.apiKey,
      },
      body: JSON.stringify({ q: query, num: maxResults }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      throw new Error(`Serper search error (${res.status})`);
    }

    const data = (await res.json()) as {
      organic?: Array<{ link?: string; title?: string; snippet?: string }>;
    };

    return (data.organic ?? [])
      .filter((r) => Boolean(r.link))
      .map((r) => {
        const snippet = String(r.snippet ?? "");
        return {
          url: String(r.link),
          title: String(r.title ?? ""),
          snippet,
          discoveredEmails: extractPublicEmailsFromText(snippet),
          provider: this.providerName,
        };
      });
  }
}

export async function fetchDirectWebsiteHit(
  websiteUrl: string
): Promise<ExternalSearchHit> {
  const safeUrl = assertSafeExternalUrl(websiteUrl);
  const res = await fetch(safeUrl.toString(), {
    headers: {
      "User-Agent": "RegalPhoenixResearchBot/1.0 (+https://regalphoenix.app)",
      Accept: "text/html,application/xhtml+xml,text/plain",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(
      `Failed to fetch website ${safeUrl.hostname} (HTTP ${res.status})`
    );
  }

  const finalUrl = res.url || safeUrl.toString();
  assertSafeExternalUrl(finalUrl);

  const rawHtml = await res.text();
  const titleMatch = rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch?.[1]?.trim() || safeUrl.hostname;

  // Capture mailto links + visible text
  const mailtos = Array.from(
    rawHtml.matchAll(/mailto:([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi)
  ).map((m) => m[1].toLowerCase());

  const cleanText = stripHtmlToText(rawHtml).slice(0, 10_000);
  const textEmails = extractPublicEmailsFromText(cleanText);
  const discoveredEmails = Array.from(new Set([...mailtos, ...textEmails]));

  return {
    url: finalUrl,
    title,
    snippet: cleanText.slice(0, 4000),
    rawContent: cleanText,
    discoveredEmails,
    provider: "direct_web",
  };
}

export function resolveConfiguredSearchAdapter(): SearchProviderAdapter | null {
  if (process.env.TAVILY_API_KEY) {
    return new TavilySearchAdapter(process.env.TAVILY_API_KEY);
  }
  if (process.env.SERPER_API_KEY) {
    return new SerperSearchAdapter(process.env.SERPER_API_KEY);
  }
  return null;
}

export async function runCachedExternalSearch(params: {
  supabase: SupabaseClient;
  organisationId: string;
  query?: string;
  websiteUrl?: string | null;
  maxResults: number;
}): Promise<{ provider: string; hits: ExternalSearchHit[]; cached: boolean }> {
  if (params.websiteUrl) {
    const cacheKey = sha256Hex(`direct:${params.websiteUrl}`);
    const { data: cachedRow } = await params.supabase
      .from("research_cache")
      .select("results, expires_at")
      .eq("organisation_id", params.organisationId)
      .eq("provider", "direct_web")
      .eq("query_hash", cacheKey)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (cachedRow && Array.isArray(cachedRow.results)) {
      return {
        provider: "direct_web",
        hits: cachedRow.results as ExternalSearchHit[],
        cached: true,
      };
    }

    const hit = await fetchDirectWebsiteHit(params.websiteUrl);
    const hits = [hit];
    await params.supabase.from("research_cache").upsert(
      {
        organisation_id: params.organisationId,
        provider: "direct_web",
        query_hash: cacheKey,
        query: params.websiteUrl,
        results: hits,
        expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
      },
      { onConflict: "organisation_id,provider,query_hash" }
    );
    return { provider: "direct_web", hits, cached: false };
  }

  const adapter = resolveConfiguredSearchAdapter();
  if (!adapter) {
    throw new Error(
      "External keyword search provider is not configured (missing TAVILY_API_KEY or SERPER_API_KEY). Configure a search key on the server or provide a direct company website URL."
    );
  }

  const queryText = (params.query ?? "").trim();
  const queryHash = sha256Hex(`${adapter.providerName}:${queryText}:${params.maxResults}`);

  const { data: cachedRow } = await params.supabase
    .from("research_cache")
    .select("results, expires_at")
    .eq("organisation_id", params.organisationId)
    .eq("provider", adapter.providerName)
    .eq("query_hash", queryHash)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (cachedRow && Array.isArray(cachedRow.results)) {
    return {
      provider: adapter.providerName,
      hits: cachedRow.results as ExternalSearchHit[],
      cached: true,
    };
  }

  const hits = await adapter.search(queryText, params.maxResults);
  await params.supabase.from("research_cache").upsert(
    {
      organisation_id: params.organisationId,
      provider: adapter.providerName,
      query_hash: queryHash,
      query: queryText,
      results: hits,
      expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
    },
    { onConflict: "organisation_id,provider,query_hash" }
  );

  return { provider: adapter.providerName, hits, cached: false };
}
