"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (signInError || !data.user) {
        setError(signInError?.message || "Invalid credentials.");
        setLoading(false);
        return;
      }

      // Verify user is in admin_users
      const { data: adminRow } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (!adminRow) {
        await supabase.auth.signOut();
        setError("This account does not have administrator permissions.");
        setLoading(false);
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Unable to sign in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-[#0B0B0C] px-4 py-8 text-[#F3EFE6] sm:px-6 sm:py-10">
      <div>
        <Link
          href="/portfolio"
          className="inline-flex min-h-[44px] items-center gap-2 text-xs tracking-[0.16em] text-[#D8D1C4] uppercase transition-colors hover:text-[#B08D57]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Portfolio
        </Link>
      </div>

      <div className="mx-auto w-full max-w-md border border-[#B08D57]/25 bg-[#242426]/30 p-8 sm:p-10">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center border border-[#B08D57]/40 bg-[#B08D57]/10 text-[#B08D57]">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10px] tracking-[0.24em] text-[#B08D57] uppercase">
              Divine Bassey
            </p>
            <h1 className="font-display text-xl font-medium text-[#F3EFE6]">
              Archive Administration
            </h1>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#D8D1C4]/75">
          Sign in with your administrator credentials to manage entries, media,
          categories, and profile details.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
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
              className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-sm text-[#F3EFE6] outline-none transition-colors focus:border-[#B08D57]"
              placeholder="admin@example.com"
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-sm text-[#F3EFE6] outline-none transition-colors focus:border-[#B08D57]"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full border border-[#B08D57] bg-[#B08D57] px-5 py-3 text-xs font-semibold tracking-[0.18em] text-[#0B0B0C] uppercase transition-colors hover:bg-[#92713D] disabled:opacity-50"
          >
            {loading ? "Authenticating..." : "Sign In"}
          </button>
        </form>
      </div>

      <p className="text-center text-[11px] tracking-[0.18em] text-[#D8D1C4]/45 uppercase">
        Private Administrative Environment
      </p>
    </div>
  );
}
