"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, X } from "lucide-react";
import { updateProfileAction } from "@/lib/actions/profile";
import type { SiteProfile } from "@/types/portfolio";

export function ProfileEditor({ profile }: { profile: SiteProfile }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [brandName, setBrandName] = useState(profile.brand_name);
  const [tagline, setTagline] = useState(profile.tagline);
  const [heroIntro, setHeroIntro] = useState(profile.hero_intro);
  const [aboutHeading, setAboutHeading] = useState(profile.about_heading);
  const [aboutBody, setAboutBody] = useState(profile.about_body);
  const [roles, setRoles] = useState<string[]>(profile.roles);
  const [newRole, setNewRole] = useState("");
  const [email, setEmail] = useState(profile.email);
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedin_url);
  const [githubUrl, setGithubUrl] = useState(profile.github_url);
  const [xUrl, setXUrl] = useState(profile.x_url);
  const [location, setLocation] = useState(profile.location);

  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  function handleAddRole() {
    const trimmed = newRole.trim();
    if (!trimmed) return;
    if (!roles.includes(trimmed)) {
      setRoles((prev) => [...prev, trimmed]);
    }
    setNewRole("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        await updateProfileAction({
          brand_name: brandName,
          tagline,
          hero_intro: heroIntro,
          about_heading: aboutHeading,
          about_body: aboutBody,
          roles,
          email,
          linkedin_url: linkedinUrl,
          github_url: githubUrl,
          x_url: xUrl,
          location,
        });
        setStatus("Profile and contact details updated on the public site.");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to save profile."
        );
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#B08D57]/20 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.24em] text-[#B08D57] uppercase">
            Identity &amp; Correspondence
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl">
            Profile &amp; Contact
          </h1>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase hover:bg-[#92713D] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {isPending ? "Saving..." : "Save Changes"}
        </button>
      </div>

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
          className="border border-[#B08D57]/50 bg-[#B08D57]/10 px-4 py-3 text-xs text-[#E6D5B8]"
        >
          {status}
        </div>
      )}

      <div className="grid gap-6 border border-[#242426] bg-[#242426]/20 p-6">
        <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
          Hero Presentation
        </h2>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Brand Name
          </label>
          <input
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Positioning Tagline
          </label>
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Hero Introduction
          </label>
          <textarea
            rows={2}
            value={heroIntro}
            onChange={(e) => setHeroIntro(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>
      </div>

      <div className="grid gap-6 border border-[#242426] bg-[#242426]/20 p-6">
        <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
          About &amp; Roles
        </h2>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            About Heading
          </label>
          <input
            type="text"
            value={aboutHeading}
            onChange={(e) => setAboutHeading(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            About Biography
          </label>
          <textarea
            rows={5}
            value={aboutBody}
            onChange={(e) => setAboutBody(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm leading-relaxed text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Roles / Identities
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((role) => (
              <span
                key={role}
                className="inline-flex items-center gap-2 border border-[#B08D57]/40 bg-[#0B0B0C] px-3 py-1 text-xs text-[#E6D5B8]"
              >
                {role}
                <button
                  type="button"
                  onClick={() =>
                    setRoles((prev) => prev.filter((r) => r !== role))
                  }
                  aria-label={`Remove ${role}`}
                  className="text-[#D8D1C4]/70 hover:text-red-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Add role (e.g. Founder, Gen-GPT)"
              className="flex-1 border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6]"
            />
            <button
              type="button"
              onClick={handleAddRole}
              className="inline-flex items-center gap-1 border border-[#242426] bg-[#242426]/60 px-4 py-2 text-xs tracking-[0.12em] text-[#E6D5B8] uppercase hover:border-[#B08D57]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 border border-[#242426] bg-[#242426]/20 p-6 sm:grid-cols-2">
        <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase sm:col-span-2">
          Contact Links
        </h2>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Location (Optional)
          </label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            LinkedIn URL
          </label>
          <input
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="https://linkedin.com/in/..."
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div>
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            GitHub URL
          </label>
          <input
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="https://github.com/..."
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            X / Twitter URL
          </label>
          <input
            type="url"
            value={xUrl}
            onChange={(e) => setXUrl(e.target.value)}
            placeholder="https://x.com/..."
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>
      </div>
    </form>
  );
}
