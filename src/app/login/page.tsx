"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/workspace";

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "auth_callback_failed"
      ? "Authentication callback failed. Please sign in again."
      : null
  );
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const supabase = createBrowserSupabaseClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }
        router.push(safeNext);
        router.refresh();
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            safeNext
          )}`,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      if (data.session) {
        router.push(safeNext);
        router.refresh();
        return;
      }

      setNotice(
        "Account created. Please check your email to confirm your address before signing in."
      );
      setLoading(false);
    } catch {
      setError("Authentication request failed. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#B08D57]/25 bg-[#242426]/40 p-6 shadow-2xl backdrop-blur-md sm:p-10">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#B08D57]/40 bg-[#B08D57]/15 text-[#B08D57]">
          <Lock className="h-4 w-4" />
        </span>
        <div>
          <p className="text-[10px] tracking-[0.24em] text-[#B08D57] uppercase">
            LEADHUNTR X
          </p>
          <h1 className="font-display text-xl font-medium text-[#F3EFE6]">
            {mode === "signin" ? "Workspace Sign In" : "Create Operator Account"}
          </h1>
        </div>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-[#D8D1C4]/80">
        Multi-tenant intelligence platform for MedixDeck, Dovoix Foundation, and
        Gen-GPT.
      </p>

      <div className="mt-6 grid grid-cols-2 rounded-full border border-[#242426] bg-[#0B0B0C] p-1">
        <button
          type="button"
          onClick={() => {
            setMode("signin");
            setError(null);
            setNotice(null);
          }}
          className={`min-h-[44px] rounded-full py-2 text-xs font-medium tracking-[0.12em] uppercase transition-colors ${
            mode === "signin"
              ? "bg-[#B08D57] text-[#0B0B0C]"
              : "text-[#D8D1C4] hover:text-[#F3EFE6]"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setError(null);
            setNotice(null);
          }}
          className={`min-h-[44px] rounded-full py-2 text-xs font-medium tracking-[0.12em] uppercase transition-colors ${
            mode === "signup"
              ? "bg-[#B08D57] text-[#0B0B0C]"
              : "text-[#D8D1C4] hover:text-[#F3EFE6]"
          }`}
        >
          Register
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-[#B08D57]/40 bg-[#B08D57]/10 px-4 py-3 text-xs text-[#E6D5B8]"
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {mode === "signup" && (
          <div>
            <label
              htmlFor="fullName"
              className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
            >
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Divine Bassey"
              className="mt-2 min-h-[44px] w-full rounded-xl border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-base text-[#F3EFE6] outline-none transition-colors focus:border-[#B08D57] sm:text-sm"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
          >
            Email Address
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="operator@organisation.com"
            className="mt-2 min-h-[44px] w-full rounded-xl border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-base text-[#F3EFE6] outline-none transition-colors focus:border-[#B08D57] sm:text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="mt-2 min-h-[44px] w-full rounded-xl border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-base text-[#F3EFE6] outline-none transition-colors focus:border-[#B08D57] sm:text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="min-h-[48px] w-full rounded-full border border-[#B08D57] bg-[#B08D57] px-5 py-3 text-xs font-semibold tracking-[0.16em] text-[#0B0B0C] uppercase transition-colors hover:bg-[#92713D] hover:text-[#F3EFE6] disabled:opacity-50"
        >
          {loading
            ? "Authenticating..."
            : mode === "signin"
              ? "Sign In to Workspace"
              : "Create Account"}
        </button>
      </form>

      <div className="mt-6 flex items-center gap-2 border-t border-[#242426] pt-4 text-[11px] text-[#D8D1C4]/65">
        <ShieldCheck className="h-3.5 w-3.5 text-[#B08D57]" />
        <span>Tenant membership and RBAC enforced server-side.</span>
      </div>
    </div>
  );
}

export default function WorkspaceLoginPage() {
  return (
    <div className="flex min-h-dvh flex-col justify-between gap-6 bg-[#0B0B0C] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#F3EFE6] sm:px-6 sm:py-10">
      <div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-xs tracking-[0.16em] text-[#D8D1C4] uppercase transition-colors hover:text-[#B08D57]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to LEADHUNTR X
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-md border border-[#242426] bg-[#242426]/20 p-10 text-center text-xs text-[#D8D1C4]">
            Loading authentication...
          </div>
        }
      >
        <LoginForm />
      </Suspense>

      <p className="text-center text-[11px] tracking-[0.18em] text-[#D8D1C4]/45 uppercase">
        LEADHUNTR X • Autonomous Business Intelligence Platform
      </p>
    </div>
  );
}
