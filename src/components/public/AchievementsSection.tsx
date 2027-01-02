"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { Category, EntryWithRelations } from "@/types/portfolio";
import { EntryDetailModal } from "./EntryDetailModal";

export function AchievementsSection({
  entries,
  categories,
}: {
  entries: EntryWithRelations[];
  categories: Category[];
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activeEntry, setActiveEntry] = useState<EntryWithRelations | null>(
    null
  );

  const achievementCategories = useMemo(() => {
    const usedIds = new Set(entries.map((e) => e.category_id).filter(Boolean));
    return categories.filter(
      (c) => c.section_group === "achievements" || usedIds.has(c.id)
    );
  }, [entries, categories]);

  const sorted = useMemo(() => {
    const base =
      selectedCategory === "all"
        ? entries
        : entries.filter((e) => e.category_id === selectedCategory);

    return [...base].sort((a, b) => {
      const da = a.entry_date ? new Date(a.entry_date).getTime() : 0;
      const db = b.entry_date ? new Date(b.entry_date).getTime() : 0;
      return db - da;
    });
  }, [entries, selectedCategory]);

  return (
    <section
      id="achievements"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
          03 / Chronology
        </p>
        <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-4xl">
          Achievements <span className="text-[#E6D5B8]">&amp; Milestones</span>
        </h2>

        {achievementCategories.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-4 py-1.5 text-xs tracking-[0.1em] uppercase transition-colors ${
                selectedCategory === "all"
                  ? "bg-[#B08D57] font-medium text-[#0B0B0C]"
                  : "border border-[#242426] bg-[#242426]/30 text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
              }`}
            >
              All
            </button>
            {achievementCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full px-4 py-1.5 text-xs tracking-[0.1em] uppercase transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-[#B08D57] font-medium text-[#0B0B0C]"
                    : "border border-[#242426] bg-[#242426]/30 text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {sorted.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-[#242426] bg-[#242426]/25 p-12 text-center">
            <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
              No Milestones Published Yet
            </p>
            <p className="mt-2 text-sm text-[#D8D1C4]/75">
              Academic, professional, and personal milestones will be recorded
              here chronologically.
            </p>
          </div>
        ) : (
          <div className="mt-10 space-y-4">
            {sorted.map((entry) => (
              <article
                key={entry.id}
                className="group grid items-center gap-4 rounded-2xl border border-[#242426] bg-[#242426]/25 p-6 transition-colors hover:border-[#B08D57]/45 md:grid-cols-12 md:gap-8"
              >
                <div className="md:col-span-3">
                  <p className="text-xs tracking-[0.14em] text-[#B08D57] uppercase">
                    {entry.entry_date
                      ? new Date(entry.entry_date).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                        })
                      : "Undated"}
                  </p>
                  {entry.category && (
                    <span className="mt-2 inline-block rounded-full border border-[#242426] bg-[#0B0B0C]/70 px-2.5 py-0.5 text-[11px] text-[#D8D1C4]/80">
                      {entry.category.name}
                    </span>
                  )}
                </div>

                <div className="md:col-span-8">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveEntry(entry)}
                      className="text-left"
                    >
                      <h3 className="font-display text-lg font-medium text-[#F3EFE6] transition-colors group-hover:text-[#E6D5B8] sm:text-xl">
                        {entry.title}
                      </h3>
                    </button>
                    {entry.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#B08D57]/15 px-2.5 py-0.5 text-[10px] tracking-[0.14em] text-[#E6D5B8] uppercase">
                        <Sparkles className="h-2.5 w-2.5 text-[#B08D57]" />
                        Featured
                      </span>
                    )}
                  </div>

                  {entry.summary && (
                    <p className="mt-2 text-sm leading-relaxed text-[#D8D1C4]/85">
                      {entry.summary}
                    </p>
                  )}

                  {entry.external_links.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {entry.external_links.map((link, idx) => (
                        <a
                          key={`${link.url}-${idx}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase transition-colors hover:text-[#B08D57]"
                        >
                          {link.label || "Reference"}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end md:col-span-1">
                  <button
                    type="button"
                    onClick={() => setActiveEntry(entry)}
                    aria-label={`Inspect ${entry.title}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B08D57]/35 text-[#E6D5B8] transition-colors group-hover:bg-[#B08D57] group-hover:text-[#0B0B0C]"
                  >
                    <ArrowUpRight className="h-4 w-4" />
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
