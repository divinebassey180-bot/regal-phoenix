import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildGoogleOAuthUrlWithClient,
  exchangeGoogleCodeForTokens as exchangeCodeUnified,
  GMAIL_REQUIRED_SCOPES,
  GOOGLE_WORKSPACE_SCOPES,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
  GoogleProviderError,
  type GoogleOAuthTokens,
  getValidGoogleAccessToken,
  refreshGoogleAccessToken as refreshTokenUnified,
  resolveGoogleRedirectUri,
} from "@/server/email/google-oauth";

export const GMAIL_OAUTH_SCOPES = GOOGLE_WORKSPACE_SCOPES;

export {
  GMAIL_REQUIRED_SCOPES,
  GOOGLE_WORKSPACE_SCOPES,
  GoogleOAuthConfigError,
  GoogleOAuthScopeError,
  resolveGoogleRedirectUri,
};
export type { GoogleOAuthTokens };

export interface GoogleOAuthReadiness {
  configured: boolean;
  missing: string[];
  redirectUri: string;
  scopes: string[];
}

export class GmailProviderError extends GoogleProviderError {
  constructor(message: string, status = 502) {
    super(message, status);
    this.name = "GmailProviderError";
  }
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
    scopes: [...GOOGLE_WORKSPACE_SCOPES],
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

  return buildGoogleOAuthUrlWithClient({
    clientId,
    state: params.state,
    redirectUri: params.redirectUri,
    scopes: params.scopes ?? GOOGLE_WORKSPACE_SCOPES,
    loginHint: params.loginHint,
  });
}

export const exchangeGoogleCodeForTokens = exchangeCodeUnified;
export const refreshGoogleAccessToken = refreshTokenUnified;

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
  messageIdHeader: string | null;
  inReplyToHeader: string | null;
} {
  const headers = msg.payload?.headers ?? [];
  const getHeader = (name: string) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";

  const fromRaw = getHeader("From");
  const toRaw = getHeader("To");
  const subject = getHeader("Subject") || "(No subject)";
  const messageIdHeader = getHeader("Message-ID").trim() || null;
  const inReplyToHeader = getHeader("In-Reply-To").trim() || null;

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
    messageIdHeader,
    inReplyToHeader,
  };
}

export class HistoryIdExpiredError extends GmailProviderError {
  constructor(message = "Gmail historyId cursor expired; full fallback poll required.") {
    super(message, 404);
    this.name = "HistoryIdExpiredError";
  }
}

export async function getGmailProfile(params: {
  accessToken: string;
}): Promise<{ emailAddress: string; historyId: string | null }> {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/profile",
    {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );
  const data = (await res.json()) as {
    emailAddress?: string;
    historyId?: string | number;
    error?: { message?: string };
  };
  if (!res.ok || !data.emailAddress) {
    throw new GmailProviderError(
      data.error?.message || "Failed to fetch Gmail profile",
      res.status
    );
  }
  return {
    emailAddress: data.emailAddress.toLowerCase(),
    historyId: data.historyId !== undefined ? String(data.historyId) : null,
  };
}

export async function watchGmailInbox(params: {
  accessToken: string;
  topicName: string;
  labelIds?: string[];
}): Promise<{ historyId: string; expirationIso: string }> {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/watch",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topicName: params.topicName,
        labelIds: params.labelIds ?? ["INBOX"],
      }),
    }
  );
  const data = (await res.json()) as {
    historyId?: string | number;
    expiration?: string | number;
    error?: { message?: string };
  };
  if (!res.ok || !data.historyId || !data.expiration) {
    throw new GmailProviderError(
      data.error?.message || "Failed to register Gmail watch subscription",
      res.status
    );
  }
  const expMs = Number(data.expiration);
  const expirationIso = Number.isFinite(expMs)
    ? new Date(expMs).toISOString()
    : new Date(Date.now() + 6 * 24 * 3600_000).toISOString();

  return {
    historyId: String(data.historyId),
    expirationIso,
  };
}

export async function stopGmailWatch(params: {
  accessToken: string;
}): Promise<void> {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/stop",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );
  if (!res.ok && res.status !== 204) {
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new GmailProviderError(
      data.error?.message || "Failed to stop Gmail watch subscription",
      res.status
    );
  }
}

export async function listGmailHistoryMessages(params: {
  accessToken: string;
  startHistoryId: string;
  labelId?: string;
  maxResults?: number;
}): Promise<{
  messageRefs: Array<{ id: string; threadId?: string }>;
  latestHistoryId: string;
}> {
  const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/history");
  url.searchParams.set("startHistoryId", params.startHistoryId);
  url.searchParams.set("historyTypes", "messageAdded");
  url.searchParams.set("labelId", params.labelId ?? "INBOX");
  url.searchParams.set("maxResults", String(params.maxResults ?? 25));

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  const data = (await res.json()) as {
    history?: Array<{
      id?: string;
      messagesAdded?: Array<{ message?: { id?: string; threadId?: string } }>;
    }>;
    historyId?: string | number;
    error?: { message?: string; code?: number };
  };

  if (res.status === 404) {
    throw new HistoryIdExpiredError(
      data.error?.message || "Gmail startHistoryId is no longer valid"
    );
  }
  if (!res.ok) {
    throw new GmailProviderError(
      data.error?.message || "Failed to list Gmail history",
      res.status
    );
  }

  const seenIds = new Set<string>();
  const messageRefs: Array<{ id: string; threadId?: string }> = [];
  for (const h of data.history ?? []) {
    for (const added of h.messagesAdded ?? []) {
      const id = added.message?.id;
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        messageRefs.push({ id, threadId: added.message?.threadId });
      }
    }
  }

  return {
    messageRefs,
    latestHistoryId: data.historyId
      ? String(data.historyId)
      : params.startHistoryId,
  };
}

export interface DecodedGmailPushPayload {
  pubsubMessageId: string;
  emailAddress: string;
  historyId: string;
  subscription: string | null;
}

export function decodePubSubPushNotification(
  body: unknown
): DecodedGmailPushPayload {
  if (!body || typeof body !== "object") {
    throw new Error("Invalid Pub/Sub push payload.");
  }
  const envelope = body as {
    message?: { data?: string; messageId?: string };
    subscription?: string;
  };
  const pubsubMessageId = envelope.message?.messageId?.trim();
  const dataB64 = envelope.message?.data?.trim();
  if (!pubsubMessageId || !dataB64) {
    throw new Error("Pub/Sub push payload missing message.messageId or message.data.");
  }

  const decodedText = Buffer.from(dataB64, "base64").toString("utf8");
  const parsed = JSON.parse(decodedText) as {
    emailAddress?: string;
    historyId?: string | number;
  };
  if (!parsed.emailAddress || parsed.historyId === undefined) {
    throw new Error("Decoded Gmail Pub/Sub notification missing emailAddress or historyId.");
  }

  return {
    pubsubMessageId,
    emailAddress: String(parsed.emailAddress).trim().toLowerCase(),
    historyId: String(parsed.historyId),
    subscription: envelope.subscription ?? null,
  };
}

export async function getValidGmailAccessToken(params: {
  supabase: SupabaseClient;
  emailAccountId: string;
  organisationId: string;
}): Promise<{ accessToken: string; emailAddress: string }> {
  const { accessToken, emailAddress } = await getValidGoogleAccessToken({
    supabase: params.supabase,
    emailAccountId: params.emailAccountId,
    organisationId: params.organisationId,
    requiredScopes: GMAIL_REQUIRED_SCOPES,
  });
  return { accessToken, emailAddress };
}
