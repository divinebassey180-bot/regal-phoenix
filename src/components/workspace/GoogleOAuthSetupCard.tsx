"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2,
  Settings2,
  Trash2,
  Unlink,
} from "lucide-react";
import type {
  EmailAccountRecord,
  GoogleOAuthConfigSummary,
} from "@/types/platform";

export interface GoogleAccountWithScopes extends EmailAccountRecord {
  hasGmailScope?: boolean;
  hasSheetsScope?: boolean;
}

export function GoogleOAuthSetupCard({
  orgSlug,
  initialOAuth,
  initialAccounts = [],
  returnTo = "reports",
  canManageOrg,
  canManageOutreach,
  onAccountsChange,
}: {
  orgSlug: string;
  initialOAuth: GoogleOAuthConfigSummary;
  initialAccounts?: GoogleAccountWithScopes[];
  returnTo?: "campaigns" | "reports";
  canManageOrg: boolean;
  canManageOutreach: boolean;
  onAccountsChange?: (accounts: GoogleAccountWithScopes[]) => void;
}) {
  const router = useRouter();
  const [oauth, setOAuth] = useState<GoogleOAuthConfigSummary>(initialOAuth);
  const [accounts, setAccounts] =
    useState<GoogleAccountWithScopes[]>(initialAccounts);
  const [configOpen, setConfigOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [redirectUriOverride, setRedirectUriOverride] = useState(
    initialOAuth.redirectUriOverride ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSaveOAuthApp(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/workspace/${orgSlug}/integrations/google-oauth`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            clientSecret,
            redirectUriOverride: redirectUriOverride.trim() || null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save Google OAuth app credentials.");
        setSaving(false);
        return;
      }
      setOAuth(json.oauth);
      setClientSecret("");
      setConfigOpen(false);
      setSaving(false);
      setMessage(
        "Encrypted Google OAuth Client ID & Secret saved for this organisation."
      );
      router.refresh();
    } catch {
      setError("Network error while saving Google OAuth configuration.");
      setSaving(false);
    }
  }

  async function handleDisconnectAccount(accountId: string) {
    setError(null);
    const res = await fetch(
      `/api/workspace/${orgSlug}/integrations/google-oauth?emailAccountId=${encodeURIComponent(accountId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const next = accounts.filter((a) => a.id !== accountId);
      setAccounts(next);
      onAccountsChange?.(next);
      setMessage("Disconnected Google account.");
      router.refresh();
    } else {
      const json = await res.json();
      setError(json.error || "Failed to disconnect Google account.");
    }
  }

  async function handleRemoveOrgOAuthConfig() {
    setError(null);
    const res = await fetch(
      `/api/workspace/${orgSlug}/integrations/google-oauth`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const refreshRes = await fetch(
        `/api/workspace/${orgSlug}/integrations/google-oauth`
      );
      if (refreshRes.ok) {
        const j = await refreshRes.json();
        setOAuth(j.oauth);
      }
      setMessage("Removed organisation-level Google OAuth override.");
      router.refresh();
    }
  }

  return (
    <div className="border border-[var(--charcoal)] bg-[var(--obsidian)]/60 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--antique-gold)]" />
          <h3 className="font-semibold tracking-[0.12em] text-[var(--champagne)] uppercase">
            Google OAuth (Gmail &amp; Google Sheets)
          </h3>
          <span
            className={`border px-2 py-0.5 text-[10px] uppercase ${
              oauth.configured
                ? "border-emerald-800/70 bg-emerald-950/40 text-emerald-200"
                : "border-amber-800/70 bg-amber-950/40 text-amber-200"
            }`}
          >
            {oauth.configured ? `Configured (${oauth.source})` : "Credentials Required"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageOrg && (
            <button
              type="button"
              onClick={() => setConfigOpen((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--ivory)] uppercase hover:border-[var(--antique-gold)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {configOpen ? "Close Setup" : "Configure OAuth App"}
            </button>
          )}
          {oauth.configured && canManageOutreach && (
            <a
              href={`/api/workspace/${orgSlug}/email/oauth/start?returnTo=${returnTo}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--antique-gold)] bg-[var(--antique-gold)]/15 px-3 py-2 text-[11px] font-medium text-[var(--champagne)] uppercase hover:bg-[var(--antique-gold)]/25"
            >
              <Link2 className="h-3.5 w-3.5" />
              Connect Google Account
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="border border-red-900/60 bg-red-950/30 p-2.5 text-red-200">
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 border border-emerald-900/60 bg-emerald-950/30 p-2.5 text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid gap-2 text-[11px] text-[var(--muted-ivory)]/80 sm:grid-cols-2">
        <div>
          Authorized Redirect URI:{" "}
          <code className="break-all text-[var(--champagne)]">
            {oauth.redirectUri}
          </code>
        </div>
        <div>
          {oauth.clientIdPreview ? (
            <>
              Active Client ID:{" "}
              <code className="text-[var(--champagne)]">
                {oauth.clientIdPreview}
              </code>
            </>
          ) : (
            <>
              Missing:{" "}
              <code className="text-amber-300">{oauth.missing.join(", ")}</code>
            </>
          )}
        </div>
      </div>

      {accounts.length > 0 && (
        <div className="space-y-1.5 border-t border-[var(--charcoal)] pt-2.5">
          <div className="text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/60 uppercase">
            Connected Google Accounts
          </div>
          {accounts.map((acct) => (
            <div
              key={acct.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-[var(--ivory)]">
                  {acct.email_address}
                </span>
                <span className="border border-[var(--charcoal)] px-1.5 py-0.5 text-[10px] text-[var(--champagne)] uppercase">
                  {acct.status}
                </span>
                <span
                  className={`border px-1.5 py-0.5 text-[10px] uppercase ${
                    acct.hasGmailScope
                      ? "border-emerald-800 text-emerald-300"
                      : "border-amber-800 text-amber-300"
                  }`}
                >
                  Gmail {acct.hasGmailScope ? "OK" : "Missing"}
                </span>
                <span
                  className={`border px-1.5 py-0.5 text-[10px] uppercase ${
                    acct.hasSheetsScope
                      ? "border-emerald-800 text-emerald-300"
                      : "border-amber-800 text-amber-300"
                  }`}
                >
                  Sheets {acct.hasSheetsScope ? "OK" : "Reconnect Needed"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {(!acct.hasSheetsScope || !acct.hasGmailScope) &&
                  oauth.configured &&
                  canManageOutreach && (
                    <a
                      href={`/api/workspace/${orgSlug}/email/oauth/start?returnTo=${returnTo}`}
                      className="inline-flex items-center gap-1 border border-[var(--antique-gold)] px-2 py-0.5 text-[10px] text-[var(--champagne)] uppercase"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Reconnect Scopes
                    </a>
                  )}
                {canManageOutreach && (
                  <button
                    type="button"
                    onClick={() => handleDisconnectAccount(acct.id)}
                    className="inline-flex items-center gap-1 border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--muted-ivory)] uppercase hover:border-red-800 hover:text-red-300"
                  >
                    <Unlink className="h-3 w-3" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {configOpen && canManageOrg && (
        <form
          onSubmit={handleSaveOAuthApp}
          className="space-y-3 border-t border-[var(--charcoal)] pt-3"
        >
          <p className="text-[11px] text-[var(--muted-ivory)]/75">
            Register <code className="text-[var(--champagne)]">{oauth.redirectUri}</code>{" "}
            as an Authorized Redirect URI in Google Cloud Console (enable Gmail
            API, Google Sheets API, and Google Drive API), then store your
            OAuth Client ID and Client Secret securely encrypted for{" "}
            <strong>{orgSlug}</strong>.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[var(--champagne)]">
                Google OAuth Client ID
              </label>
              <input
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="1234567890-abc.apps.googleusercontent.com"
                className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--champagne)]">
                Google OAuth Client Secret (AES-256-GCM encrypted)
              </label>
              <input
                required
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="GOCSPX-..."
                className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[var(--champagne)]">
              Optional Custom Redirect URI Override
            </label>
            <input
              type="url"
              value={redirectUriOverride}
              onChange={(e) => setRedirectUriOverride(e.target.value)}
              placeholder={oauth.redirectUri}
              className="w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1.5 text-[var(--ivory)]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {oauth.source === "organisation" ? (
              <button
                type="button"
                onClick={handleRemoveOrgOAuthConfig}
                className="inline-flex items-center gap-1 border border-red-900/60 px-2.5 py-1 text-[10px] text-red-300 uppercase hover:bg-red-950/30"
              >
                <Trash2 className="h-3 w-3" />
                Remove Org Override
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="border border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 px-4 py-1.5 text-[11px] font-medium text-[var(--champagne)] uppercase disabled:opacity-50"
            >
              {saving ? "Encrypting & Saving..." : "Save OAuth Credentials"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
