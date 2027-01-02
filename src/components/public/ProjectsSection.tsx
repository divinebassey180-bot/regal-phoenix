"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { Category, EntryWithRelations } from "@/types/portfolio";
import { EntryDetailModal } from "./EntryDetailModal";

export function ProjectsSection({
  entries,
  categories,
}: {
  entries: EntryWithRelations[];
  categories: Category[];
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"curated" | "newest">("curated");
  const [activeEntry, setActiveEntry] = useState<EntryWithRelations | null>(
    null
  );

  const projectCategories = useMemo(() => {
    const usedIds = new Set(entries.map((e) => e.category_id).filter(Boolean));
    return categories.filter(
      (c) => c.section_group === "projects" || usedIds.has(c.id)
    );
  }, [entries, categories]);

  const filtered = useMemo(() => {
    const base =
      selectedCategory === "all"
        ? entries
        : entries.filter((e) => e.category_id === selectedCategory);

    if (sortBy === "newest") {
      return [...base].sort((a, b) => {
        const da = a.entry_date ? new Date(a.entry_date).getTime() : 0;
        const db = b.entry_date ? new Date(b.entry_date).getTime() : 0;
        return db - da;
      });
    }
    return base;
  }, [entries, selectedCategory, sortBy]);

  return (
    <section
      id="projects"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
              02 / Selected Works
            </p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-4xl">
              Projects <span className="text-[#E6D5B8]">&amp; Products</span>
            </h2>
          </div>
        </div>

        {/* Sleek rounded filter & sort bar */}
        <div className="mt-8 flex flex-col justify-between gap-3 rounded-2xl border border-[#242426] bg-[#242426]/40 p-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-4 py-1.5 text-xs tracking-[0.1em] uppercase transition-colors ${
                selectedCategory === "all"
                  ? "bg-[#B08D57] font-medium text-[#0B0B0C]"
                  : "border border-[#242426] bg-[#0B0B0C]/60 text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
              }`}
            >
              All
            </button>
            {projectCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full px-4 py-1.5 text-xs tracking-[0.1em] uppercase transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-[#B08D57] font-medium text-[#0B0B0C]"
                    : "border border-[#242426] bg-[#0B0B0C]/60 text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setSortBy((s) => (s === "curated" ? "newest" : "curated"))
            }
            className="shrink-0 self-start rounded-full border border-[#B08D57]/30 bg-[#0B0B0C]/70 px-4 py-1.5 text-[11px] tracking-[0.12em] text-[#E6D5B8] uppercase transition-colors hover:border-[#B08D57] sm:self-auto"
          >
            Sort: {sortBy === "curated" ? "Curated" : "Chronological"}
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-[#242426] bg-[#242426]/25 p-12 text-center">
            <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
              Archive Pending
            </p>
            <p className="mt-2 text-sm text-[#D8D1C4]/75">
              Published projects and products will appear here as they are
              documented.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((entry) => (
              <article
                key={entry.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#242426] bg-[#242426]/35 transition-colors hover:border-[#B08D57]/50"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#242426] bg-[#242426]">
                  {entry.cover_image_url ? (
                    <button
                      type="button"
                      onClick={() => setActiveEntry(entry)}
                      className="block h-full w-full text-left"
                    >
                      <Image
                        src={entry.cover_image_url}
                        alt={entry.title}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 380px"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveEntry(entry)}
                      className="flex h-full w-full items-center justify-center bg-[#0B0B0C]/60 text-[11px] tracking-[0.2em] text-[#D8D1C4]/45 uppercase"
                    >
                      {entry.category?.name ?? "Project"}
                    </button>
                  )}

                  <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
                    <span className="rounded-full border border-[#B08D57]/35 bg-[#0B0B0C]/80 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.14em] text-[#E6D5B8] uppercase backdrop-blur-sm">
                      {entry.category?.name ?? "Project"}
                    </span>
                    {entry.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#B08D57] px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#0B0B0C] uppercase">
                        <Sparkles className="h-2.5 w-2.5" />
                        Featured
                      </span>
                    )}
                  </div>

                  {entry.project_status && (
                    <span className="pointer-events-none absolute top-3 right-3 rounded-full border border-[#242426] bg-[#0B0B0C]/80 px-2.5 py-0.5 text-[10px] tracking-[0.12em] text-[#D8D1C4] uppercase backdrop-blur-sm">
                      {entry.project_status}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <button
                    type="button"
                    onClick={() => setActiveEntry(entry)}
                    className="text-left"
                  >
                    <h3 className="font-display text-lg font-medium text-[#F3EFE6] transition-colors group-hover:text-[#E6D5B8]">
                      {entry.title}
                    </h3>
                  </button>

                  {entry.summary && (
                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#D8D1C4]/80 sm:text-sm">
                      {entry.summary}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#242426] pt-4 mt-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[11px] text-[#D8D1C4]/65">
                        {entry.entry_date
                          ? new Date(entry.entry_date).toLocaleDateString(
                              "en-US",
                              { year: "numeric", month: "short" }
                            )
                          : "Ongoing"}
                      </span>
                      {entry.external_links.slice(0, 1).map((link, idx) => (
                        <a
                          key={`${link.url}-${idx}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] tracking-[0.1em] text-[#E6D5B8] uppercase transition-colors hover:text-[#B08D57]"
                        >
                          {link.label || "Link"}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveEntry(entry)}
                      aria-label={`Inspect ${entry.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B08D57]/35 text-[#E6D5B8] transition-colors group-hover:bg-[#B08D57] group-hover:text-[#0B0B0C]"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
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
