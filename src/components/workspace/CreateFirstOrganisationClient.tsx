"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, LogOut } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export function CreateFirstOrganisationClient({
  userEmail,
}: {
  userEmail: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/workspace/organisations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not create workspace.");
        setLoading(false);
        return;
      }
      router.push(`/workspace/${json.organisation.slug}`);
      router.refresh();
    } catch {
      setError("Network error while creating workspace.");
      setLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B0B0C] px-4 py-8 text-[#F3EFE6] sm:px-6 sm:py-12">
      <div className="w-full max-w-lg border border-[#B08D57]/30 bg-[#242426]/30 p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#B08D57]/40 bg-[#B08D57]/10 text-[#B08D57]">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] tracking-[0.22em] text-[#B08D57] uppercase">
                Onboarding
              </p>
              <h1 className="font-display text-lg font-medium">
                Create Your First Organisation
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs text-[#D8D1C4]/70 hover:text-[#F3EFE6]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#D8D1C4]/80">
          Signed in as <span className="text-[#E6D5B8]">{userEmail}</span>. You
          are not a member of any organisation yet. Create a workspace or open
          an invitation link sent by your administrator.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
              Organisation Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. MedixDeck"
              className="mt-2 min-h-[44px] w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6] outline-none focus:border-[#B08D57]"
            />
          </div>

          <div>
            <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Operational mission and workspace focus"
              className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6] outline-none focus:border-[#B08D57]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full border border-[#B08D57] bg-[#B08D57] px-5 py-3 text-xs font-semibold tracking-[0.16em] text-[#0B0B0C] uppercase hover:bg-[#92713D] disabled:opacity-50"
          >
            {loading ? "Creating..." : "Create Organisation Workspace"}
          </button>
        </form>
      </div>
    </div>
  );
}
