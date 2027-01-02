import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Layers, Sparkles } from "lucide-react";
import type { EntryWithRelations, SiteProfile } from "@/types/portfolio";

export function HeroSection({
  profile,
  featuredEntry,
  counts,
}: {
  profile: SiteProfile;
  featuredEntry: EntryWithRelations | null;
  counts: {
    projects: number;
    achievements: number;
    experience: number;
  };
}) {
  const nameParts = profile.brand_name.trim().split(/\s+/);
  const firstWord = nameParts[0] ?? profile.brand_name;
  const restWords = nameParts.slice(1).join(" ");

  return (
    <section className="relative overflow-hidden border-b border-[#B08D57]/15 bg-[#0B0B0C]">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 sm:py-28 lg:grid-cols-12 lg:gap-10 lg:py-32">
        {/* Left editorial column */}
        <div className="lg:col-span-7">
          <div className="mb-6 flex items-center gap-3">
            <span className="h-px w-8 bg-[#B08D57]" aria-hidden="true" />
            <span className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
              Personal Digital Archive
            </span>
          </div>

          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#F3EFE6] uppercase sm:text-6xl lg:text-[64px] lg:leading-[1.06]">
            {firstWord}
            {restWords ? (
              <>
                {" "}
                <span className="text-[#E6D5B8]">{restWords}</span>
              </>
            ) : null}
          </h1>

          <p className="mt-5 max-w-xl font-display text-lg leading-relaxed font-normal text-[#E6D5B8]/95 sm:text-xl">
            {profile.tagline}
          </p>

          {profile.hero_intro && (
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#D8D1C4]/80 sm:text-base">
              {profile.hero_intro}
            </p>
          )}

          <div className="mt-9 flex flex-wrap items-center gap-3.5">
            <Link
              href="#projects"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full bg-[#B08D57] px-6 py-3 text-xs font-semibold tracking-[0.08em] text-[#0B0B0C] transition-colors hover:bg-[#92713D]"
            >
              <span>Explore Archive</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0B0C]/15">
                <ArrowRight className="h-3 w-3" />
              </span>
            </Link>

            <Link
              href="#about"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#242426] bg-[#242426]/40 px-6 py-3 text-xs font-medium tracking-[0.08em] text-[#F3EFE6] transition-colors hover:border-[#B08D57]/50 hover:text-[#E6D5B8]"
            >
              About Me
            </Link>
          </div>
        </div>

        {/* Right architectural spotlight card */}
        <div className="lg:col-span-5">
          {featuredEntry ? (
            <Link
              href={`/entries/${featuredEntry.slug}`}
              className="group block overflow-hidden rounded-2xl border border-[#B08D57]/30 bg-[#242426]/55 backdrop-blur-md transition-colors hover:border-[#B08D57]/70"
            >
              {featuredEntry.cover_image_url && (
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#B08D57]/15 bg-[#242426]">
                  <Image
                    src={featuredEntry.cover_image_url}
                    alt={featuredEntry.title}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 440px"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
              )}

              <div className="p-6 sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-medium tracking-[0.2em] text-[#B08D57] uppercase">
                    <Sparkles className="h-3 w-3" />
                    {featuredEntry.is_featured
                      ? "Featured Entry"
                      : "Latest Entry"}
                  </span>
                  {featuredEntry.category && (
                    <span className="rounded-full border border-[#B08D57]/30 bg-[#0B0B0C]/60 px-2.5 py-0.5 text-[10px] tracking-[0.12em] text-[#E6D5B8] uppercase">
                      {featuredEntry.category.name}
                    </span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-xl font-medium text-[#F3EFE6] transition-colors group-hover:text-[#E6D5B8]">
                  {featuredEntry.title}
                </h2>

                {featuredEntry.summary && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#D8D1C4]/80">
                    {featuredEntry.summary}
                  </p>
                )}

                <div className="mt-6 flex items-center justify-between border-t border-[#B08D57]/15 pt-4">
                  <span className="text-[11px] tracking-[0.14em] text-[#E6D5B8] uppercase">
                    View Entry
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#B08D57]/40 text-[#E6D5B8] transition-colors group-hover:bg-[#B08D57] group-hover:text-[#0B0B0C]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </Link>
          ) : (
            <div className="rounded-2xl border border-[#B08D57]/25 bg-[#242426]/50 p-6 backdrop-blur-md sm:p-7">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium tracking-[0.22em] text-[#B08D57] uppercase">
                  <Layers className="h-3.5 w-3.5" />
                  Current Focus
                </span>
                {profile.location && (
                  <span className="text-[11px] text-[#D8D1C4]/70">
                    {profile.location}
                  </span>
                )}
              </div>

              <h2 className="mt-4 font-display text-xl font-medium text-[#F3EFE6]">
                {profile.about_heading}
              </h2>

              {profile.roles.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {profile.roles.map((role) => (
                    <span
                      key={role}
                      className="rounded-full border border-[#B08D57]/30 bg-[#0B0B0C]/60 px-3 py-1 text-xs text-[#E6D5B8]"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[#B08D57]/15 pt-5 text-center">
                <div className="rounded-xl bg-[#0B0B0C]/50 px-2 py-3">
                  <p className="font-display text-lg font-semibold text-[#E6D5B8]">
                    {counts.projects}
                  </p>
                  <p className="mt-0.5 text-[10px] tracking-[0.14em] text-[#D8D1C4]/70 uppercase">
                    Projects
                  </p>
                </div>
                <div className="rounded-xl bg-[#0B0B0C]/50 px-2 py-3">
                  <p className="font-display text-lg font-semibold text-[#E6D5B8]">
                    {counts.achievements}
                  </p>
                  <p className="mt-0.5 text-[10px] tracking-[0.14em] text-[#D8D1C4]/70 uppercase">
                    Milestones
                  </p>
                </div>
                <div className="rounded-xl bg-[#0B0B0C]/50 px-2 py-3">
                  <p className="font-display text-lg font-semibold text-[#E6D5B8]">
                    {counts.experience}
                  </p>
                  <p className="mt-0.5 text-[10px] tracking-[0.14em] text-[#D8D1C4]/70 uppercase">
                    Roles
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#B08D57]/15 pt-4">
                <span className="text-[11px] tracking-[0.14em] text-[#D8D1C4]/80 uppercase">
                  Explore Biography
                </span>
                <Link
                  href="#about"
                  aria-label="Scroll to About section"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#B08D57]/40 text-[#E6D5B8] transition-colors hover:bg-[#B08D57] hover:text-[#0B0B0C]"
                >
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
