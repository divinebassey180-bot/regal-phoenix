"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plug, Save, ShieldAlert } from "lucide-react";
import {
  GoogleOAuthSetupCard,
  type GoogleAccountWithScopes,
} from "@/components/workspace/GoogleOAuthSetupCard";
import type {
  AuditLog,
  GoogleOAuthConfigSummary,
  Organisation,
  OrganisationIntegration,
} from "@/types/platform";

export function OrganisationSettingsClient({
  orgSlug,
  initialOrg,
  integrations,
  auditLogs,
  envReadiness,
  googleOAuthSummary,
  googleAccounts,
  canManageOrg,
  canManageOutreach,
  canViewAudit,
}: {
  orgSlug: string;
  initialOrg: Organisation;
  integrations: OrganisationIntegration[];
  auditLogs: AuditLog[];
  envReadiness: {
    geminiConfigured: boolean;
    serviceRoleConfigured: boolean;
    googleOAuthConfigured: boolean;
    tavilyConfigured: boolean;
  };
  googleOAuthSummary: GoogleOAuthConfigSummary;
  googleAccounts: GoogleAccountWithScopes[];
  canManageOrg: boolean;
  canManageOutreach: boolean;
  canViewAudit: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialOrg.name);
  const [description, setDescription] = useState(initialOrg.description);
  const [tokenLimit, setTokenLimit] = useState(
    initialOrg.monthly_ai_token_limit
  );
  const [budgetUsd, setBudgetUsd] = useState(initialOrg.monthly_ai_budget_usd);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          monthly_ai_token_limit: Number(tokenLimit),
          monthly_ai_budget_usd: Number(budgetUsd),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update organisation settings.");
        setSaving(false);
        return;
      }
      setStatus("Organisation settings and AI usage quotas saved.");
      setSaving(false);
      router.refresh();
    } catch {
      setError("Network error while saving settings.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--charcoal)] pb-5">
        <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
          Governance &amp; Quotas
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
          Organisation Settings &amp; Audit Trail
        </h1>
        <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
          Configure organisation metadata, AI monthly token/budget limits,
          integration boundaries, and review immutable audit events.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}
      {status && (
        <div
          role="status"
          className="border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-3 text-xs text-[var(--champagne)]"
        >
          {status}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-6"
      >
        <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
          General &amp; AI Quota Configuration
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
              Organisation Name
            </label>
            <input
              type="text"
              required
              disabled={!canManageOrg}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-sm text-[var(--ivory)] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
              Workspace Slug
            </label>
            <input
              type="text"
              disabled
              value={initialOrg.slug}
              className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--obsidian)]/60 px-3.5 py-2.5 font-mono text-xs text-[var(--muted-ivory)]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
            Description
          </label>
          <textarea
            rows={2}
            disabled={!canManageOrg}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-sm text-[var(--ivory)] disabled:opacity-60"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
              Monthly AI Token Limit
            </label>
            <input
              type="number"
              min={10000}
              disabled={!canManageOrg}
              value={tokenLimit}
              onChange={(e) => setTokenLimit(Number(e.target.value))}
              className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-sm text-[var(--ivory)] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
              Monthly AI Budget (USD)
            </label>
            <input
              type="number"
              step="0.50"
              min={0}
              disabled={!canManageOrg}
              value={budgetUsd}
              onChange={(e) => setBudgetUsd(Number(e.target.value))}
              className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-sm text-[var(--ivory)] disabled:opacity-60"
            />
          </div>
        </div>

        {canManageOrg && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50 sm:w-auto"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        )}
      </form>

      {/* Integration Boundaries */}
      <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
          <Plug className="h-3.5 w-3.5" />
          Integration Readiness &amp; Server Credentials
        </h2>
        <p className="mt-2 text-xs text-[var(--muted-ivory)]/75">
          Real credential checks only—unconfigured OAuth providers and external
          APIs remain explicitly disconnected until credentials are supplied.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4">
            <p className="text-xs font-semibold text-[var(--ivory)]">
              Google Gemini API
            </p>
            <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
              Server key:{" "}
              <span
                className={
                  envReadiness.geminiConfigured
                    ? "text-emerald-400"
                    : "text-amber-300"
                }
              >
                {envReadiness.geminiConfigured
                  ? "Configured (server-side)"
                  : "Missing GEMINI_API_KEY"}
              </span>
            </p>
          </div>

          <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4">
            <p className="text-xs font-semibold text-[var(--ivory)]">
              Supabase Service Role
            </p>
            <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
              Privileged jobs:{" "}
              <span
                className={
                  envReadiness.serviceRoleConfigured
                    ? "text-emerald-400"
                    : "text-amber-300"
                }
              >
                {envReadiness.serviceRoleConfigured
                  ? "Configured"
                  : "Missing SUPABASE_SERVICE_ROLE_KEY"}
              </span>
            </p>
          </div>

          <div className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4">
            <p className="text-xs font-semibold text-[var(--ivory)]">
              Google OAuth (Gmail &amp; Sheets)
            </p>
            <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/70">
              OAuth App:{" "}
              <span
                className={
                  envReadiness.googleOAuthConfigured
                    ? "text-emerald-400"
                    : "text-amber-300"
                }
              >
                {envReadiness.googleOAuthConfigured
                  ? "Configured (Phases 5-6)"
                  : "Missing GOOGLE_CLIENT_ID / SECRET"}
              </span>
            </p>
          </div>

          {integrations.map((intg) => (
            <div
              key={intg.id}
              className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--ivory)] uppercase">
                  {intg.provider.replace("_", " ")}
                </p>
                <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] text-[var(--muted-ivory)] uppercase">
                  {intg.status}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/65">
                {intg.provider === "lark"
                  ? "Extensible adapter boundary only (not yet implemented)."
                  : "Organisation connection status."}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5">
          <GoogleOAuthSetupCard
            orgSlug={orgSlug}
            initialOAuth={googleOAuthSummary}
            initialAccounts={googleAccounts}
            returnTo="campaigns"
            canManageOrg={canManageOrg}
            canManageOutreach={canManageOutreach}
          />
        </div>
      </section>

      {/* Immutable Audit Log */}
      {canViewAudit && (
        <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
            <ShieldAlert className="h-3.5 w-3.5" />
            Immutable Security Audit Log
          </h2>
          {auditLogs.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--muted-ivory)]/70">
              No security audit events recorded yet.
            </p>
          ) : (
            <>
              {/* Mobile Audit Cards */}
              <div className="mt-4 space-y-2.5 md:hidden">
                {auditLogs.map((log) => (
                  <article
                    key={log.id}
                    className="space-y-1.5 border border-[var(--charcoal)] bg-[var(--obsidian)]/80 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] text-[var(--champagne)]">
                        {log.event_type}
                      </span>
                      <span className="shrink-0 text-[10px] text-[var(--muted-ivory)]/65">
                        {log.resource_type}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted-ivory)]/65">
                      {new Date(log.created_at).toLocaleString()}
                    </p>
                    <p className="break-all font-mono text-[10px] text-[var(--muted-ivory)]/75">
                      {JSON.stringify(log.details)}
                    </p>
                  </article>
                ))}
              </div>

              {/* Desktop Audit Table */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--charcoal)] text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
                      <th className="py-2 pr-4">Timestamp</th>
                      <th className="py-2 pr-4">Event</th>
                      <th className="py-2 pr-4">Resource</th>
                      <th className="py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--charcoal)]">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 whitespace-nowrap text-[11px] text-[var(--muted-ivory)]/75">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-[var(--champagne)]">
                          {log.event_type}
                        </td>
                        <td className="py-2.5 pr-4 text-[11px] text-[var(--ivory)]">
                          {log.resource_type}
                        </td>
                        <td className="py-2.5 font-mono text-[10px] text-[var(--muted-ivory)]/70">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
