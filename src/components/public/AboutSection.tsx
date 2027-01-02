import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { SiteProfile } from "@/types/portfolio";

export function AboutSection({ profile }: { profile: SiteProfile }) {
  return (
    <section
      id="about"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
              01 / About
            </p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-3xl">
              {profile.about_heading}
            </h2>
            {profile.location && (
              <p className="mt-4 text-xs tracking-[0.18em] text-[#B08D57] uppercase">
                Based in {profile.location}
              </p>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#242426] bg-[#242426]/30 p-6 sm:p-8">
              <p className="whitespace-pre-line text-base leading-8 text-[#D8D1C4]">
                {profile.about_body}
              </p>
            </div>
          </div>
        </div>

        {profile.roles.length > 0 && (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {profile.roles.map((role, idx) => (
              <Link
                key={role}
                href="#projects"
                className="group flex flex-col justify-between rounded-2xl border border-[#242426] bg-[#242426]/35 p-6 transition-colors hover:border-[#B08D57]/50"
              >
                <div>
                  <span className="font-display text-xs font-medium tracking-[0.2em] text-[#B08D57]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-3 font-display text-base font-medium text-[#F3EFE6] transition-colors group-hover:text-[#E6D5B8]">
                    {role}
                  </h3>
                </div>
                <div className="mt-6 flex justify-end">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#B08D57]/30 text-[#E6D5B8] transition-colors group-hover:bg-[#B08D57] group-hover:text-[#0B0B0C]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
