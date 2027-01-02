import { ArrowUpRight, Mail } from "lucide-react";
import type { SiteProfile } from "@/types/portfolio";

export function ContactSection({ profile }: { profile: SiteProfile }) {
  const links = [
    profile.linkedin_url
      ? { label: "LinkedIn", href: profile.linkedin_url }
      : null,
    profile.github_url ? { label: "GitHub", href: profile.github_url } : null,
    profile.x_url ? { label: "X / Twitter", href: profile.x_url } : null,
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <section id="contact" className="scroll-mt-20 bg-[#0B0B0C] py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid gap-10 rounded-2xl border border-[#B08D57]/25 bg-[#242426]/35 p-8 sm:p-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
              06 / Correspondence
            </p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-4xl">
              Connect <span className="text-[#E6D5B8]">&amp; Collaborate</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#D8D1C4]/85 sm:text-base">
              For research, product collaborations, speaking, or professional
              inquiries, reach out directly.
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
            {profile.email && (
              <a
                href={`mailto:${profile.email}`}
                className="inline-flex items-center gap-2.5 rounded-full bg-[#B08D57] px-6 py-3 text-xs font-semibold tracking-[0.08em] text-[#0B0B0C] transition-colors hover:bg-[#92713D]"
              >
                <Mail className="h-4 w-4" />
                {profile.email}
              </a>
            )}

            {links.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2.5">
                {links.map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#B08D57]/30 bg-[#0B0B0C]/60 px-4 py-2 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase transition-colors hover:border-[#B08D57] hover:bg-[#B08D57] hover:text-[#0B0B0C]"
                  >
                    {item.label}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
