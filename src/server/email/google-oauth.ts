import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ForbiddenError,
  type WorkspaceContext,
} from "@/server/auth/context";
import { recordAuditLog } from "@/server/security/audit";
import { decryptSecret, encryptSecret } from "@/server/security/crypto";
import { hasPermission } from "@/server/security/rbac";
import type { GoogleOAuthConfigSummary } from "@/types/platform";

export const GMAIL_REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export const SHEETS_REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.readonly",
];

export const GOOGLE_WORKSPACE_SCOPES = [
  ...GMAIL_REQUIRED_SCOPES,
  ...SHEETS_REQUIRED_SCOPES,
  "https://www.googleapis.com/auth/userinfo.email",
];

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
      `Google OAuth is not configured (${missing.join(", ")}). Configure server env vars or add your Google OAuth Client ID & Secret in Workspace Settings.`
    );
    this.name = "GoogleOAuthConfigError";
    this.missing = missing;
  }
}

export class GoogleOAuthScopeError extends Error {
  missingScopes: string[];
  constructor(missingScopes: string[]) {
    super(
      `Connected Google account is missing required permissions (${missingScopes.join(", ")}). Reconnect Google OAuth to grant Gmail & Google Sheets access.`
    );
    this.name = "GoogleOAuthScopeError";
    this.missingScopes = missingScopes;
  }
}

export class GoogleProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "GoogleProviderError";
    this.status = status;
  }
}

export function resolveRequestOrigin(
  headersLike?: Pick<Headers, "get"> | null,
  fallbackOrigin?: string
): string {
  const forwardedHost = headersLike
    ?.get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = headersLike
    ?.get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const hostHeader = headersLike?.get("host")?.split(",")[0]?.trim();

  const host = forwardedHost || hostHeader;
  if (host) {
    const isLocal =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("0.0.0.0");
    const proto = forwardedProto || (isLocal ? "http" : "https");
    return `${proto}://${host}`.replace(/\/$/, "");
  }

  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  return (fallbackOrigin || "http://localhost:3000").replace(/\/$/, "");
}

export function resolveGoogleRedirectUri(
  origin?: string,
  override?: string | null
): string {
  if (override && override.trim()) {
    return override.trim();
  }
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  const base =
    origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/api/auth/google/callback`;
}

export function hasGoogleScopes(
  grantedScopes: readonly string[] | null | undefined,
  requiredScopes: readonly string[]
): boolean {
  if (!grantedScopes || grantedScopes.length === 0) return false;
  const set = new Set(grantedScopes);
  return requiredScopes.every((req) => set.has(req));
}

export function maskClientId(clientId: string): string {
  if (clientId.length <= 16) return `${clientId.slice(0, 4)}...`;
  return `${clientId.slice(0, 10)}...${clientId.slice(-18)}`;
}

export async function resolveGoogleOAuthCredentials(params?: {
  supabase?: SupabaseClient;
  organisationId?: string;
}): Promise<{
  clientId: string;
  clientSecret: string;
  redirectUriOverride: string | null;
  source: "organisation" | "environment";
}> {
  if (params?.supabase && params?.organisationId) {
    const { data: cfg } = await params.supabase
      .from("oauth_app_configs")
      .select("client_id, encrypted_client_secret, redirect_uri_override")
      .eq("organisation_id", params.organisationId)
      .eq("provider", "google")
      .maybeSingle();

    if (cfg?.client_id && cfg?.encrypted_client_secret) {
      return {
        clientId: cfg.client_id,
        clientSecret: decryptSecret(cfg.encrypted_client_secret),
        redirectUriOverride: cfg.redirect_uri_override ?? null,
        source: "organisation",
      };
    }
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (clientId && clientSecret) {
    return {
      clientId,
      clientSecret,
      redirectUriOverride: null,
      source: "environment",
    };
  }

  const missing: string[] = [];
  if (!clientId) missing.push("GOOGLE_CLIENT_ID");
  if (!clientSecret) missing.push("GOOGLE_CLIENT_SECRET");
  if (!process.env.OAUTH_TOKEN_ENCRYPTION_KEY) {
    missing.push("OAUTH_TOKEN_ENCRYPTION_KEY");
  }
  throw new GoogleOAuthConfigError(missing);
}

export async function getGoogleOAuthConfigSummary(params?: {
  supabase?: SupabaseClient;
  organisationId?: string;
  origin?: string;
}): Promise<GoogleOAuthConfigSummary> {
  try {
    const creds = await resolveGoogleOAuthCredentials({
      supabase: params?.supabase,
      organisationId: params?.organisationId,
    });
    const missing = !process.env.OAUTH_TOKEN_ENCRYPTION_KEY
      ? ["OAUTH_TOKEN_ENCRYPTION_KEY"]
      : [];
    return {
      configured: missing.length === 0,
      source: creds.source,
      clientIdPreview: maskClientId(creds.clientId),
      redirectUri: resolveGoogleRedirectUri(
        params?.origin,
        creds.redirectUriOverride
      ),
      redirectUriOverride: creds.redirectUriOverride,
      missing,
      requiredScopes: [...GOOGLE_WORKSPACE_SCOPES],
    };
  } catch (err) {
    const missing =
      err instanceof GoogleOAuthConfigError
        ? err.missing
        : ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];
    return {
      configured: false,
      source: "none",
      clientIdPreview: null,
      redirectUri: resolveGoogleRedirectUri(params?.origin),
      redirectUriOverride: null,
      missing,
      requiredScopes: [...GOOGLE_WORKSPACE_SCOPES],
    };
  }
}

export async function upsertOrgGoogleOAuthConfig(
  ctx: WorkspaceContext,
  input: {
    clientId: string;
    clientSecret: string;
    redirectUriOverride?: string | null;
  }
): Promise<GoogleOAuthConfigSummary> {
  if (!hasPermission(ctx.role.key, ctx.role.permissions, "org.manage")) {
    throw new ForbiddenError(
      "Permission org.manage is required to configure Google OAuth app credentials."
    );
  }

  const encryptedSecret = encryptSecret(input.clientSecret);
  const { error } = await ctx.supabase.from("oauth_app_configs").upsert(
    {
      organisation_id: ctx.organisation.id,
      provider: "google",
      client_id: input.clientId.trim(),
      encrypted_client_secret: encryptedSecret,
      redirect_uri_override: input.redirectUriOverride ?? null,
      updated_by: ctx.user.id,
    },
    { onConflict: "organisation_id,provider" }
  );

  if (error) {
    throw new Error(error.message);
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "oauth_app_config.updated",
    resourceType: "oauth_app_config",
    details: {
      provider: "google",
      client_id_preview: maskClientId(input.clientId.trim()),
    },
  });

  return getGoogleOAuthConfigSummary({
    supabase: ctx.supabase,
    organisationId: ctx.organisation.id,
  });
}

export async function deleteOrgGoogleOAuthConfig(
  ctx: WorkspaceContext
): Promise<void> {
  if (!hasPermission(ctx.role.key, ctx.role.permissions, "org.manage")) {
    throw new ForbiddenError(
      "Permission org.manage is required to remove Google OAuth app credentials."
    );
  }

  const { error } = await ctx.supabase
    .from("oauth_app_configs")
    .delete()
    .eq("organisation_id", ctx.organisation.id)
    .eq("provider", "google");

  if (error) throw new Error(error.message);

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "oauth_app_config.deleted",
    resourceType: "oauth_app_config",
    details: { provider: "google" },
  });
}

export function buildGoogleOAuthUrlWithClient(params: {
  clientId: string;
  state: string;
  redirectUri: string;
  scopes?: string[];
  loginHint?: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    (params.scopes ?? GOOGLE_WORKSPACE_SCOPES).join(" ")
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
  supabase?: SupabaseClient;
  organisationId?: string;
}): Promise<GoogleOAuthTokens> {
  const creds = await resolveGoogleOAuthCredentials({
    supabase: params.supabase,
    organisationId: params.organisationId,
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = (await res.json()) as GoogleOAuthTokens & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new GoogleProviderError(
      data.error_description ||
        data.error ||
        "Failed to exchange Google OAuth code",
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
  supabase?: SupabaseClient;
  organisationId?: string;
}): Promise<GoogleOAuthTokens> {
  const creds = await resolveGoogleOAuthCredentials({
    supabase: params.supabase,
    organisationId: params.organisationId,
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: "refresh_token",
    }),
  });

  const data = (await res.json()) as GoogleOAuthTokens & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new GoogleProviderError(
      data.error_description ||
        data.error ||
        "Failed to refresh Google OAuth token",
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

export async function getValidGoogleAccessToken(params: {
  supabase: SupabaseClient;
  emailAccountId: string;
  organisationId: string;
  requiredScopes?: readonly string[];
}): Promise<{ accessToken: string; emailAddress: string; scopes: string[] }> {
  const { data: account, error: accErr } = await params.supabase
    .from("email_accounts")
    .select("*")
    .eq("id", params.emailAccountId)
    .eq("organisation_id", params.organisationId)
    .single();

  if (accErr || !account) {
    throw new GoogleProviderError(
      "Google account not found in this organisation",
      404
    );
  }

  if (account.status !== "connected") {
    throw new GoogleProviderError(
      "Google account is not connected. Complete Google OAuth first.",
      400
    );
  }

  const grantedScopes = Array.isArray(account.scopes)
    ? (account.scopes as string[])
    : [];

  if (
    params.requiredScopes &&
    !hasGoogleScopes(grantedScopes, params.requiredScopes)
  ) {
    const missingScopes = params.requiredScopes.filter(
      (s) => !grantedScopes.includes(s)
    );
    throw new GoogleOAuthScopeError(missingScopes);
  }

  const { data: secretRow, error: secErr } = await params.supabase
    .from("email_account_secrets")
    .select("*")
    .eq("email_account_id", params.emailAccountId)
    .eq("organisation_id", params.organisationId)
    .single();

  if (secErr || !secretRow) {
    throw new GoogleProviderError(
      "Encrypted OAuth tokens for this Google account are inaccessible or missing.",
      403
    );
  }

  const tokens = JSON.parse(
    decryptSecret(secretRow.encrypted_tokens)
  ) as GoogleOAuthTokens;
  const expiresAtMs = tokens.expires_at ? Date.parse(tokens.expires_at) : 0;

  if (!expiresAtMs || expiresAtMs - Date.now() > 60_000) {
    return {
      accessToken: tokens.access_token,
      emailAddress: account.email_address,
      scopes: grantedScopes,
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
    throw new GoogleProviderError(
      "Google access token expired and no refresh token was stored. Please reconnect Google OAuth.",
      401
    );
  }

  try {
    const refreshed = await refreshGoogleAccessToken({
      refreshToken: tokens.refresh_token,
      supabase: params.supabase,
      organisationId: params.organisationId,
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
        status: "connected",
        token_expires_at: refreshed.expires_at ?? null,
        last_error: null,
      })
      .eq("id", account.id);

    return {
      accessToken: refreshed.access_token,
      emailAddress: account.email_address,
      scopes: grantedScopes,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to refresh Google token";
    await params.supabase
      .from("email_accounts")
      .update({
        status: "error",
        last_error: message,
      })
      .eq("id", account.id);
    throw err;
  }
}
