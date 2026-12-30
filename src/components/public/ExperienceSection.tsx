"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { EntryWithRelations } from "@/types/portfolio";
import { EntryDetailModal } from "./EntryDetailModal";

export function ExperienceSection({
  entries,
}: {
  entries: EntryWithRelations[];
}) {
  const [activeEntry, setActiveEntry] = useState<EntryWithRelations | null>(
    null
  );

  return (
    <section
      id="experience"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
          04 / Appointments &amp; Leadership
        </p>
        <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-4xl">
          Experience &amp; Activities
        </h2>

        {entries.length === 0 ? (
          <div className="mt-12 border border-[#242426] bg-[#242426]/20 p-10 text-center">
            <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
              Experience Log Empty
            </p>
            <p className="mt-2 text-sm text-[#D8D1C4]/75">
              Leadership roles, appointments, collaborations, and events will
              appear here once published.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {entries.map((entry) => (
              <article
                key={entry.id}
                className="flex flex-col border border-[#242426] bg-[#242426]/25 p-6 transition-colors hover:border-[#B08D57]/45"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] tracking-[0.16em] text-[#B08D57] uppercase">
                  <span>{entry.category?.name ?? "Experience"}</span>
                  {entry.entry_date && (
                    <span className="text-[#D8D1C4]/65">
                      {new Date(entry.entry_date).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                      })}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveEntry(entry)}
                  className="mt-4 text-left"
                >
                  <h3 className="font-display text-lg font-medium text-[#F3EFE6] transition-colors hover:text-[#E6D5B8]">
                    {entry.title}
                  </h3>
                </button>

                {entry.summary && (
                  <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-[#D8D1C4]/80">
                    {entry.summary}
                  </p>
                )}

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#242426] pt-4 mt-6">
                  {entry.external_links[0] ? (
                    <a
                      href={entry.external_links[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase hover:text-[#B08D57]"
                    >
                      {entry.external_links[0].label || "Link"}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveEntry(entry)}
                    className="text-xs font-medium tracking-[0.12em] text-[#B08D57] uppercase hover:text-[#E6D5B8]"
                  >
                    Read More
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <EntryDetailModal
        entry={activeEntry}
        onClose={() => setActiveEntry(null)}
      />
    </section>
  );
}
