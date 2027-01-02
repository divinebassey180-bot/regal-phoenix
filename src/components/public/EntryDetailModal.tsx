"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { X, ArrowUpRight, Calendar, Sparkles } from "lucide-react";
import type { EntryWithRelations } from "@/types/portfolio";
import { parseVideoUrl } from "@/lib/video";

export function EntryDetailModal({
  entry,
  onClose,
}: {
  entry: EntryWithRelations | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0C]/85 p-4 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#B08D57]/30 bg-[#0B0B0C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#B08D57]/20 bg-[#0B0B0C]/95 px-6 py-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3">
            {entry.category && (
              <span className="text-[11px] font-medium tracking-[0.2em] text-[#B08D57] uppercase">
                {entry.category.name}
              </span>
            )}
            {entry.is_featured && (
              <span className="inline-flex items-center gap-1 border border-[#B08D57]/40 bg-[#B08D57]/10 px-2 py-0.5 text-[10px] tracking-[0.15em] text-[#E6D5B8] uppercase">
                <Sparkles className="h-3 w-3" />
                Featured
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/entries/${entry.slug}`}
              className="inline-flex items-center gap-1 text-xs tracking-[0.12em] text-[#E6D5B8] uppercase transition-colors hover:text-[#B08D57]"
            >
              Permalink
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#242426] p-1.5 text-[#D8D1C4] transition-colors hover:border-[#B08D57] hover:text-[#F3EFE6]"
              aria-label="Close entry details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {entry.cover_image_url && (
            <div className="relative mb-6 aspect-[16/9] w-full overflow-hidden border border-[#242426] bg-[#242426]">
              <Image
                src={entry.cover_image_url}
                alt={entry.title}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 768px"
              />
            </div>
          )}

          <h3
            id="entry-modal-title"
            className="font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl"
          >
            {entry.title}
          </h3>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#D8D1C4]/80">
            {entry.entry_date && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#B08D57]" />
                {new Date(entry.entry_date).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </span>
            )}
            {entry.project_status && (
              <span className="border border-[#242426] bg-[#242426]/80 px-2.5 py-0.5 text-[11px] tracking-wider text-[#E6D5B8] uppercase">
                {entry.project_status}
              </span>
            )}
          </div>

          {entry.summary && (
            <p className="mt-5 text-base leading-relaxed text-[#E6D5B8]">
              {entry.summary}
            </p>
          )}

          {entry.description && (
            <div className="mt-5 whitespace-pre-line text-sm leading-7 text-[#D8D1C4]">
              {entry.description}
            </div>
          )}

          {entry.external_links.length > 0 && (
            <div className="mt-7 flex flex-wrap gap-3 border-t border-[#242426] pt-6">
              {entry.external_links.map((link, idx) => (
                <a
                  key={`${link.url}-${idx}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-[#B08D57]/40 bg-[#242426]/60 px-4 py-2 text-xs font-medium tracking-[0.12em] text-[#E6D5B8] uppercase transition-colors hover:border-[#B08D57] hover:bg-[#B08D57] hover:text-[#0B0B0C]"
                >
                  {link.label || "View Link"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              ))}
            </div>
          )}

          {entry.media.length > 0 && (
            <div className="mt-8 space-y-6 border-t border-[#242426] pt-6">
              <h4 className="text-xs font-medium tracking-[0.2em] text-[#B08D57] uppercase">
                Documentation &amp; Media
              </h4>
              <div className="grid gap-5">
                {entry.media.map((item) => {
                  if (item.media_type === "image") {
                    return (
                      <figure
                        key={item.id}
                        className="overflow-hidden border border-[#242426] bg-[#242426]/40"
                      >
                        <div className="relative aspect-[16/10] w-full">
                          <Image
                            src={item.url}
                            alt={item.caption || entry.title}
                            fill
                            className="object-cover"
                            sizes="(max-width: 768px) 100vw, 720px"
                          />
                        </div>
                        {item.caption && (
                          <figcaption className="px-4 py-2.5 text-xs text-[#D8D1C4]">
                            {item.caption}
                          </figcaption>
                        )}
                      </figure>
                    );
                  }

                  const parsed = parseVideoUrl(item.url);
                  return (
                    <figure
                      key={item.id}
                      className="overflow-hidden border border-[#242426] bg-[#242426]/40"
                    >
                      {parsed.kind === "youtube" || parsed.kind === "vimeo" ? (
                        <div className="aspect-video w-full">
                          <iframe
                            src={parsed.embedUrl!}
                            title={item.caption || entry.title}
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <video
                          src={item.url}
                          controls
                          preload="metadata"
                          className="aspect-video w-full bg-black"
                        />
                      )}
                      {item.caption && (
                        <figcaption className="px-4 py-2.5 text-xs text-[#D8D1C4]">
                          {item.caption}
                        </figcaption>
                      )}
                    </figure>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
