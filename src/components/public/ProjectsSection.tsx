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
              Projects &amp; Products
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setSortBy((s) => (s === "curated" ? "newest" : "curated"))
              }
              className="min-h-[44px] border border-[#242426] bg-[#242426]/50 px-4 py-2 text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase transition-colors hover:border-[#B08D57]/50 hover:text-[#E6D5B8]"
            >
              Sort: {sortBy === "curated" ? "Curated" : "Chronological"}
            </button>
          </div>
        </div>

        {projectCategories.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`min-h-[44px] border px-4 py-2 text-xs tracking-[0.12em] uppercase transition-colors ${
                selectedCategory === "all"
                  ? "border-[#B08D57] bg-[#B08D57] text-[#0B0B0C] font-medium"
                  : "border-[#242426] text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
              }`}
            >
              All
            </button>
            {projectCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[44px] border px-4 py-2 text-xs tracking-[0.12em] uppercase transition-colors ${
                  selectedCategory === cat.id
                    ? "border-[#B08D57] bg-[#B08D57] text-[#0B0B0C] font-medium"
                    : "border-[#242426] text-[#D8D1C4] hover:border-[#B08D57]/40 hover:text-[#F3EFE6]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="mt-12 border border-[#242426] bg-[#242426]/20 p-10 text-center">
            <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
              Archive Pending
            </p>
            <p className="mt-2 text-sm text-[#D8D1C4]/75">
              Published projects and products will appear here as they are
              documented.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {filtered.map((entry) => (
              <article
                key={entry.id}
                className="group flex flex-col border border-[#242426] bg-[#242426]/30 transition-colors hover:border-[#B08D57]/45"
              >
                {entry.cover_image_url && (
                  <button
                    type="button"
                    onClick={() => setActiveEntry(entry)}
                    className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#242426] bg-[#242426] text-left"
                  >
                    <Image
                      src={entry.cover_image_url}
                      alt={entry.title}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                      sizes="(max-width: 768px) 100vw, 560px"
                    />
                  </button>
                )}

                <div className="flex flex-1 flex-col p-6 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium tracking-[0.18em] text-[#B08D57] uppercase">
                      {entry.category?.name ?? "Project"}
                    </span>
                    <div className="flex items-center gap-2">
                      {entry.is_featured && (
                        <span className="inline-flex items-center gap-1 border border-[#B08D57]/40 bg-[#B08D57]/10 px-2 py-0.5 text-[10px] tracking-[0.14em] text-[#E6D5B8] uppercase">
                          <Sparkles className="h-2.5 w-2.5" />
                          Featured
                        </span>
                      )}
                      {entry.project_status && (
                        <span className="border border-[#242426] bg-[#0B0B0C] px-2 py-0.5 text-[10px] tracking-[0.12em] text-[#D8D1C4] uppercase">
                          {entry.project_status}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveEntry(entry)}
                    className="mt-4 text-left"
                  >
                    <h3 className="font-display text-xl font-medium text-[#F3EFE6] transition-colors group-hover:text-[#E6D5B8]">
                      {entry.title}
                    </h3>
                  </button>

                  {entry.summary && (
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#D8D1C4]/85">
                      {entry.summary}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-[#242426] pt-5 mt-6">
                    <span className="text-xs text-[#D8D1C4]/65">
                      {entry.entry_date
                        ? new Date(entry.entry_date).toLocaleDateString(
                            "en-US",
                            { year: "numeric", month: "short" }
                          )
                        : "Ongoing"}
                    </span>

                    <div className="flex flex-wrap items-center gap-3">
                      {entry.external_links.slice(0, 2).map((link, idx) => (
                        <a
                          key={`${link.url}-${idx}`}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase transition-colors hover:text-[#B08D57]"
                        >
                          {link.label || "Link"}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ))}
                      <button
                        type="button"
                        onClick={() => setActiveEntry(entry)}
                        className="text-xs font-medium tracking-[0.12em] text-[#B08D57] uppercase transition-colors hover:text-[#E6D5B8]"
                      >
                        Details
                      </button>
                    </div>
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
