import Link from "next/link";
import { ArrowDownRight } from "lucide-react";
import type { SiteProfile } from "@/types/portfolio";

export function HeroSection({ profile }: { profile: SiteProfile }) {
  return (
    <section className="relative border-b border-[#B08D57]/15 bg-[#0B0B0C]">
      <div className="mx-auto max-w-6xl px-6 py-24 sm:py-32 lg:py-40">
        <div className="max-w-3xl">
          <div className="mb-8 flex items-center gap-4">
            <span className="h-px w-10 bg-[#B08D57]" aria-hidden="true" />
            <span className="text-[11px] font-medium tracking-[0.28em] text-[#B08D57] uppercase">
              Personal Digital Archive
            </span>
          </div>

          <h1 className="font-display text-4xl font-semibold tracking-[0.12em] text-[#F3EFE6] uppercase sm:text-6xl lg:text-7xl">
            {profile.brand_name}
          </h1>

          <p className="mt-6 font-display text-lg leading-relaxed font-normal text-[#E6D5B8] sm:text-2xl">
            {profile.tagline}
          </p>

          {profile.hero_intro && (
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[#D8D1C4]/85 sm:text-base">
              {profile.hero_intro}
            </p>
          )}

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link
              href="#projects"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#B08D57] bg-[#B08D57]/10 px-6 py-3 text-xs font-medium tracking-[0.16em] text-[#E6D5B8] uppercase transition-colors hover:bg-[#B08D57] hover:text-[#0B0B0C]"
            >
              Explore Archive
              <ArrowDownRight className="h-4 w-4" />
            </Link>
            <Link
              href="#about"
              className="inline-flex min-h-[44px] items-center border border-[#242426] px-6 py-3 text-xs font-medium tracking-[0.16em] text-[#D8D1C4] uppercase transition-colors hover:border-[#B08D57]/50 hover:text-[#F3EFE6]"
            >
              About
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
