import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret, encryptSecret } from "@/server/security/crypto";

export const GMAIL_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];

export interface GoogleOAuthReadiness {
  configured: boolean;
  missing: string[];
  redirectUri: string;
  scopes: string[];
}

export interface GoogleOAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: string;
  scope?: string;
  token_type?: string;
}

export class GoogleOAuthConfigError extends Error {
  missing: string[];
  constructor(missing: string[]) {
    super(
      `Google OAuth is not configured on this server. Missing environment variables: ${missing.join(", ")}`
    );
    this.name = "GoogleOAuthConfigError";
    this.missing = missing;
  }
}

export class GmailProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "GmailProviderError";
    this.status = status;
  }
}

export function resolveGoogleRedirectUri(origin?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  const base =
    origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/api/auth/google/callback`;
}

export function getGoogleOAuthReadiness(origin?: string): GoogleOAuthReadiness {
  const missing: string[] = [];
  if (!process.env.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
  if (!process.env.GOOGLE_CLIENT_SECRET) missing.push("GOOGLE_CLIENT_SECRET");
  if (!process.env.OAUTH_TOKEN_ENCRYPTION_KEY) {
    missing.push("OAUTH_TOKEN_ENCRYPTION_KEY");
  }
  return {
    configured: missing.length === 0,
    missing,
    redirectUri: resolveGoogleRedirectUri(origin),
    scopes: [...GMAIL_OAUTH_SCOPES],
  };
}

export function buildGoogleOAuthUrl(params: {
  state: string;
  redirectUri: string;
  scopes?: string[];
  loginHint?: string;
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    const missing = [
      !clientId ? "GOOGLE_CLIENT_ID" : null,
      !clientSecret ? "GOOGLE_CLIENT_SECRET" : null,
    ].filter((x): x is string => Boolean(x));
    throw new GoogleOAuthConfigError(missing);
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    (params.scopes ?? GMAIL_OAUTH_SCOPES).join(" ")
  );
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", params.state);
  if (params.loginHint) {
    url.searchParams.set("login_hint", params.loginHint);
  }
  return url.toString();
}

export async function exchangeGoogleCodeForTokens(params: {
  code: string;
  redirectUri: string;
}): Promise<GoogleOAuthTokens> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new GoogleOAuthConfigError(
      [
        !clientId ? "GOOGLE_CLIENT_ID" : null,
        !clientSecret ? "GOOGLE_CLIENT_SECRET" : null,
      ].filter((x): x is string => Boolean(x))
    );
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = (await res.json()) as GoogleOAuthTokens & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new GmailProviderError(
      data.error_description || data.error || "Failed to exchange Google OAuth code",
      res.status
    );
  }

  const expiresAt = data.expires_in
    ? new Date(Date.now() + data.expires_in * 1000).toISOString()
    : undefined;

  return { ...data, expires_at: expiresAt };
}

export async function refreshGoogleAccessToken(params: {
  refreshToken: string;
}): Promise<GoogleOAuthTokens> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new GoogleOAuthConfigError(
      [
        !clientId ? "GOOGLE_CLIENT_ID" : null,
        !clientSecret ? "GOOGLE_CLIENT_SECRET" : null,
      ].filter((x): x is string => Boolean(x))
    );
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });

  const data = (await res.json()) as GoogleOAuthTokens & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new GmailProviderError(
      data.error_description || data.error || "Failed to refresh Google OAuth token",
      res.status
    );
  }

  const expiresAt = data.expires_in
    ? new Date(Date.now() + data.expires_in * 1000).toISOString()
    : undefined;

  return {
    ...data,
    refresh_token: data.refresh_token ?? params.refreshToken,
    expires_at: expiresAt,
  };
}

export async function getGoogleUserEmail(accessToken: string): Promise<string> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as { email?: string; error?: { message?: string } };
  if (!res.ok || !data.email) {
    throw new GmailProviderError(
      data.error?.message || "Failed to fetch Google user profile email",
      res.status
    );
  }
  return data.email;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function decodeBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const fixed = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  return Buffer.from(fixed, "base64").toString("utf8");
}

export function buildMimeEmail(params: {
  from: string;
  to: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const headers = [
    `From: ${sanitizeHeaderValue(params.from)}`,
    `To: ${sanitizeHeaderValue(params.to)}`,
    `Subject: ${sanitizeHeaderValue(params.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 7bit",
  ];
  if (params.inReplyTo) {
    headers.push(`In-Reply-To: ${sanitizeHeaderValue(params.inReplyTo)}`);
  }
  if (params.references) {
    headers.push(`References: ${sanitizeHeaderValue(params.references)}`);
  }
  const message = `${headers.join("\r\n")}\r\n\r\n${params.bodyText}`;
  return encodeBase64Url(message);
}

export async function createGmailDraft(params: {
  accessToken: string;
  rawMime: string;
  threadId?: string | null;
}): Promise<{ draftId: string; messageId: string | null; threadId: string | null }> {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          raw: params.rawMime,
          ...(params.threadId ? { threadId: params.threadId } : {}),
        },
      }),
    }
  );

  const data = (await res.json()) as {
    id?: string;
    message?: { id?: string; threadId?: string };
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new GmailProviderError(
      data.error?.message || "Failed to create Gmail draft",
      res.status
    );
  }
  return {
    draftId: data.id,
    messageId: data.message?.id ?? null,
    threadId: data.message?.threadId ?? null,
  };
}

export async function getGmailDraft(params: {
  accessToken: string;
  draftId: string;
}): Promise<{ draftId: string; messageId: string | null; threadId: string | null }> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/drafts/${encodeURIComponent(params.draftId)}`,
    {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );
  const data = (await res.json()) as {
    id?: string;
    message?: { id?: string; threadId?: string };
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new GmailProviderError(
      data.error?.message || "Failed to retrieve Gmail draft",
      res.status
    );
  }
  return {
    draftId: data.id,
    messageId: data.message?.id ?? null,
    threadId: data.message?.threadId ?? null,
  };
}

export async function sendGmailMessage(params: {
  accessToken: string;
  rawMime: string;
  threadId?: string | null;
}): Promise<{ messageId: string; threadId: string | null }> {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        raw: params.rawMime,
        ...(params.threadId ? { threadId: params.threadId } : {}),
      }),
    }
  );
  const data = (await res.json()) as {
    id?: string;
    threadId?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new GmailProviderError(
      data.error?.message || "Gmail send API rejected the message",
      res.status
    );
  }
  return {
    messageId: data.id,
    threadId: data.threadId ?? null,
  };
}

export interface GmailMessageHeader {
  name: string;
  value: string;
}

export interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPayloadPart[];
}

export interface GmailApiMessage {
  id: string;
  threadId?: string;
  internalDate?: string;
  snippet?: string;
  payload?: {
    mimeType?: string;
    headers?: GmailMessageHeader[];
    body?: { data?: string };
    parts?: GmailPayloadPart[];
  };
}

export async function listInboundGmailMessages(params: {
  accessToken: string;
  maxResults?: number;
  query?: string;
}): Promise<Array<{ id: string; threadId?: string }>> {
  const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  url.searchParams.set("maxResults", String(params.maxResults ?? 10));
  url.searchParams.set("q", params.query ?? "in:inbox -from:me");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  const data = (await res.json()) as {
    messages?: Array<{ id: string; threadId?: string }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new GmailProviderError(
      data.error?.message || "Failed to list Gmail inbound messages",
      res.status
    );
  }
  return data.messages ?? [];
}

export async function getGmailMessage(params: {
  accessToken: string;
  messageId: string;
}): Promise<GmailApiMessage> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(params.messageId)}?format=full`,
    {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );
  const data = (await res.json()) as GmailApiMessage & {
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new GmailProviderError(
      data.error?.message || "Failed to fetch Gmail message details",
      res.status
    );
  }
  return data;
}

function findPlainTextBody(parts?: GmailPayloadPart[]): string {
  if (!parts) return "";
  for (const part of parts) {
    if (part.mimeType === "text/plain" && part.body?.data) {
      return decodeBase64Url(part.body.data);
    }
    if (part.parts) {
      const nested = findPlainTextBody(part.parts);
      if (nested) return nested;
    }
  }
  return "";
}

export function extractEmailAddress(headerValue: string): string {
  const match = headerValue.match(/<([^>]+)>/);
  if (match?.[1]) return match[1].trim().toLowerCase();
  return headerValue.trim().toLowerCase();
}

export function extractGmailMessageDetails(msg: GmailApiMessage): {
  gmailMessageId: string;
  gmailThreadId: string | null;
  fromEmail: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  receivedAt: string;
} {
  const headers = msg.payload?.headers ?? [];
  const getHeader = (name: string) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";

  const fromRaw = getHeader("From");
  const toRaw = getHeader("To");
  const subject = getHeader("Subject") || "(No subject)";

  let bodyText = "";
  if (msg.payload?.body?.data) {
    bodyText = decodeBase64Url(msg.payload.body.data);
  } else if (msg.payload?.parts) {
    bodyText = findPlainTextBody(msg.payload.parts);
  }
  if (!bodyText && msg.snippet) {
    bodyText = msg.snippet;
  }

  const receivedAt = msg.internalDate
    ? new Date(Number(msg.internalDate)).toISOString()
    : new Date().toISOString();

  return {
    gmailMessageId: msg.id,
    gmailThreadId: msg.threadId ?? null,
    fromEmail: extractEmailAddress(fromRaw),
    toEmail: extractEmailAddress(toRaw),
    subject,
    bodyText: bodyText.trim(),
    receivedAt,
  };
}

export async function getValidGmailAccessToken(params: {
  supabase: SupabaseClient;
  emailAccountId: string;
  organisationId: string;
}): Promise<{ accessToken: string; emailAddress: string }> {
  const { data: account, error: accErr } = await params.supabase
    .from("email_accounts")
    .select("*")
    .eq("id", params.emailAccountId)
    .eq("organisation_id", params.organisationId)
    .single();

  if (accErr || !account) {
    throw new GmailProviderError("Email account not found in this organisation", 404);
  }

  if (account.status !== "connected") {
    throw new GmailProviderError(
      "Email account is not connected. Complete Google OAuth first.",
      400
    );
  }

  const { data: secretRow, error: secErr } = await params.supabase
    .from("email_account_secrets")
    .select("*")
    .eq("email_account_id", params.emailAccountId)
    .eq("organisation_id", params.organisationId)
    .single();

  if (secErr || !secretRow) {
    throw new GmailProviderError(
      "Encrypted OAuth tokens for this email account are inaccessible or missing.",
      403
    );
  }

  const tokens = JSON.parse(decryptSecret(secretRow.encrypted_tokens)) as GoogleOAuthTokens;
  const expiresAtMs = tokens.expires_at ? Date.parse(tokens.expires_at) : 0;

  if (!expiresAtMs || expiresAtMs - Date.now() > 60_000) {
    return {
      accessToken: tokens.access_token,
      emailAddress: account.email_address,
    };
  }

  if (!tokens.refresh_token) {
    await params.supabase
      .from("email_accounts")
      .update({
        status: "error",
        last_error: "Access token expired and no refresh token is stored.",
      })
      .eq("id", account.id);
    throw new GmailProviderError(
      "Gmail access token expired and no refresh token was stored. Please reconnect Google OAuth.",
      401
    );
  }

  const refreshed = await refreshGoogleAccessToken({
    refreshToken: tokens.refresh_token,
  });

  await params.supabase
    .from("email_account_secrets")
    .update({
      encrypted_tokens: encryptSecret(JSON.stringify(refreshed)),
    })
    .eq("email_account_id", account.id);

  await params.supabase
    .from("email_accounts")
    .update({
      token_expires_at: refreshed.expires_at ?? null,
      last_error: null,
    })
    .eq("id", account.id);

  return {
    accessToken: refreshed.access_token,
    emailAddress: account.email_address,
  };
}
