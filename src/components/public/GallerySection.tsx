"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Play } from "lucide-react";
import type { EntryWithRelations } from "@/types/portfolio";
import { MediaLightbox, type GalleryItem } from "./MediaLightbox";

export function GallerySection({ entries }: { entries: EntryWithRelations[] }) {
  const [activeItem, setActiveItem] = useState<GalleryItem | null>(null);

  const items = useMemo<GalleryItem[]>(() => {
    const collected: GalleryItem[] = [];
    for (const entry of entries) {
      for (const media of entry.media) {
        if (media.show_in_gallery) {
          collected.push({
            media,
            entryTitle: entry.title,
            entrySlug: entry.slug,
          });
        }
      }
    }
    return collected;
  }, [entries]);

  return (
    <section
      id="gallery"
      className="scroll-mt-20 border-b border-[#B08D57]/15 bg-[#0B0B0C] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-[11px] font-medium tracking-[0.26em] text-[#B08D57] uppercase">
          05 / Visual Record
        </p>
        <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#F3EFE6] sm:text-4xl">
          Media <span className="text-[#E6D5B8]">Gallery</span>
        </h2>

        {items.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-[#242426] bg-[#242426]/25 p-12 text-center">
            <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
              Gallery Awaits Media
            </p>
            <p className="mt-2 text-sm text-[#D8D1C4]/75">
              Photographs and demonstration videos attached to published entries
              will be curated here.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <button
                key={item.media.id}
                type="button"
                onClick={() => setActiveItem(item)}
                className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#242426] bg-[#242426]/40 text-left transition-colors hover:border-[#B08D57]/60"
              >
                {item.media.media_type === "image" ? (
                  <Image
                    src={item.media.url}
                    alt={item.media.caption || item.entryTitle}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#242426] p-6 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#B08D57]/60 bg-[#0B0B0C]/70 text-[#E6D5B8] transition-colors group-hover:bg-[#B08D57] group-hover:text-[#0B0B0C]">
                      <Play className="h-5 w-5 translate-x-0.5" />
                    </span>
                    <span className="mt-3 text-xs tracking-[0.16em] text-[#E6D5B8] uppercase">
                      Video Recording
                    </span>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0B0C]/90 via-[#0B0B0C]/50 to-transparent p-4">
                  <p className="truncate font-display text-xs font-medium text-[#F3EFE6]">
                    {item.entryTitle}
                  </p>
                  {item.media.caption && (
                    <p className="mt-0.5 truncate text-[11px] text-[#D8D1C4]/80">
                      {item.media.caption}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <MediaLightbox item={activeItem} onClose={() => setActiveItem(null)} />
    </section>
  );
}
