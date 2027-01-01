"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Palette, RotateCcw, Save } from "lucide-react";
import {
  DEFAULT_THEME_TOKENS,
  THEME_COLOR_META,
  isValidHexColor,
  type ThemeColorKey,
  type ThemeTokenValues,
} from "@/lib/theme/tokens";
import { useWorkspaceTheme } from "@/components/workspace/WorkspaceThemeProvider";

export function AppearanceEditorClient({
  orgSlug,
  organisationName,
  initialTheme,
  canEdit,
}: {
  orgSlug: string;
  organisationName: string;
  initialTheme: ThemeTokenValues;
  canEdit: boolean;
}) {
  const router = useRouter();
  const { setPreviewTheme } = useWorkspaceTheme();
  const [values, setValues] = useState<ThemeTokenValues>(initialTheme);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  function handleColorChange(key: ThemeColorKey, nextValue: string) {
    const updated = { ...values, [key]: nextValue.toUpperCase() };
    setValues(updated);
    if (isValidHexColor(nextValue)) {
      setPreviewTheme(updated);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);

    for (const meta of THEME_COLOR_META) {
      if (!isValidHexColor(values[meta.key])) {
        setError(`${meta.label} must be a valid 6-digit hex colour (#RRGGBB).`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/theme`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save theme settings.");
        setSaving(false);
        return;
      }
      setValues(json.theme);
      setPreviewTheme(json.theme);
      setStatus(
        "Appearance settings saved in Supabase and applied immediately."
      );
      setSaving(false);
      router.refresh();
    } catch {
      setError("Network error while saving theme settings.");
      setSaving(false);
    }
  }

  async function handleResetDefaults() {
    setError(null);
    setStatus(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/theme`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to reset theme.");
        setSaving(false);
        return;
      }
      setValues(DEFAULT_THEME_TOKENS);
      setPreviewTheme(DEFAULT_THEME_TOKENS);
      setStatus("Reset to default LEADHUNTR X palette.");
      setSaving(false);
      router.refresh();
    } catch {
      setError("Network error while resetting theme.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Organisation Theme
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Appearance Settings — {organisationName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Customize all 7 semantic colour tokens for this organisation.
            Changes persist in Supabase and take effect immediately without
            redeployment.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--charcoal)] px-4 py-2 text-xs tracking-[0.12em] text-[var(--muted-ivory)] uppercase hover:border-[var(--antique-gold)]/50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
          </div>
        )}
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

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {THEME_COLOR_META.map((item) => {
            const val = values[item.key];
            const valid = isValidHexColor(val);
            return (
              <div
                key={item.key}
                className="flex flex-col justify-between gap-4 border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--ivory)]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted-ivory)]/70">
                    {item.role} ({item.cssVar})
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={valid ? val : DEFAULT_THEME_TOKENS[item.key]}
                    onChange={(e) =>
                      handleColorChange(item.key, e.target.value)
                    }
                    aria-label={`${item.label} colour picker`}
                    className="h-11 w-14 cursor-pointer border border-[var(--charcoal)] bg-transparent p-0.5 disabled:cursor-not-allowed"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) =>
                      handleColorChange(item.key, e.target.value)
                    }
                    maxLength={7}
                    aria-label={`${item.label} hex code`}
                    className={`min-h-[44px] w-32 border bg-[var(--obsidian)] px-3 py-2 font-mono text-xs text-[var(--ivory)] outline-none ${
                      valid
                        ? "border-[var(--charcoal)] focus:border-[var(--antique-gold)]"
                        : "border-red-500"
                    }`}
                  />
                </div>
              </div>
            );
          })}

          {canEdit && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-6 py-2.5 text-xs font-semibold tracking-[0.14em] text-[var(--obsidian)] uppercase transition-colors hover:bg-[var(--deep-antique-gold)] disabled:opacity-50 sm:w-auto"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Appearance Theme"}
              </button>
            </div>
          )}
        </div>

        {/* Live Preview Card */}
        <aside className="space-y-4">
          <div className="border border-[var(--antique-gold)]/35 bg-[var(--charcoal)]/30 p-6">
            <div className="flex items-center gap-2 text-[11px] tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              <Palette className="h-3.5 w-3.5" />
              Live Token Preview
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-[var(--ivory)]">
              {organisationName} Executive Brief
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--muted-ivory)]">
              Primary text renders in Ivory while secondary annotations render
              in Muted Ivory over Obsidian and Charcoal surfaces.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/15 px-2.5 py-1 text-[10px] tracking-[0.12em] text-[var(--champagne)] uppercase">
                Champagne Badge
              </span>
              <span className="bg-[var(--antique-gold)] px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase">
                Primary Action
              </span>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
