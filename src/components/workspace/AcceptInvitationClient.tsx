"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, MailCheck } from "lucide-react";

export function AcceptInvitationClient({
  token,
  userEmail,
}: {
  token: string;
  userEmail: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedSlug, setAcceptedSlug] = useState<string | null>(null);

  async function handleAccept() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/workspace/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to accept invitation.");
        setLoading(false);
        return;
      }
      const slug = json.result?.organisation_slug;
      setAcceptedSlug(slug ?? "");
      setLoading(false);
      if (slug) {
        router.push(`/workspace/${slug}`);
        router.refresh();
      }
    } catch {
      setError("Network error while accepting invitation.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0B0B0C] px-4 py-8 text-[#F3EFE6] sm:px-6">
      <div className="w-full max-w-md border border-[#B08D57]/30 bg-[#242426]/30 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#B08D57]/40 bg-[#B08D57]/10 text-[#B08D57]">
            {acceptedSlug ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <MailCheck className="h-5 w-5" />
            )}
          </span>
          <div>
            <p className="text-[10px] tracking-[0.2em] text-[#B08D57] uppercase">
              Workspace Invitation
            </p>
            <h1 className="font-display text-lg font-medium">
              Join Organisation Workspace
            </h1>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#D8D1C4]/80">
          Signed in as <span className="text-[#E6D5B8]">{userEmail}</span>.
          Accept this invitation only if your account email matches the invited
          recipient.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={handleAccept}
            disabled={loading}
            className="min-h-[48px] w-full border border-[#B08D57] bg-[#B08D57] px-5 py-3 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase hover:bg-[#92713D] disabled:opacity-50"
          >
            {loading ? "Joining..." : "Accept Invitation"}
          </button>

          <Link
            href="/workspace"
            className="inline-flex min-h-[44px] items-center justify-center text-xs text-[#D8D1C4]/70 hover:text-[#F3EFE6]"
          >
            Return to my workspaces
          </Link>
        </div>
      </div>
    </div>
  );
}
