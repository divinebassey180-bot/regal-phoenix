"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { X, ArrowUpRight } from "lucide-react";
import type { EntryMedia } from "@/types/portfolio";
import { parseVideoUrl } from "@/lib/video";

export interface GalleryItem {
  media: EntryMedia;
  entryTitle: string;
  entrySlug: string;
}

export function MediaLightbox({
  item,
  onClose,
}: {
  item: GalleryItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const { media, entryTitle, entrySlug } = item;
  const parsedVideo =
    media.media_type === "video" ? parseVideoUrl(media.url) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0C]/92 p-4 backdrop-blur-md sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={media.caption || entryTitle}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#B08D57]/30 bg-[#0B0B0C]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#B08D57]/20 px-5 py-3.5">
          <div className="min-w-0 pr-4">
            <p className="truncate font-display text-sm font-medium text-[#F3EFE6]">
              {entryTitle}
            </p>
            {media.caption && (
              <p className="truncate text-xs text-[#D8D1C4]/80">
                {media.caption}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/entries/${entrySlug}`}
              className="inline-flex items-center gap-1 text-xs tracking-[0.12em] text-[#E6D5B8] uppercase hover:text-[#B08D57]"
            >
              View Entry
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#242426] p-1.5 text-[#D8D1C4] hover:border-[#B08D57] hover:text-[#F3EFE6]"
              aria-label="Close media viewer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="bg-black">
          {media.media_type === "image" ? (
            <div className="relative h-[65vh] w-full">
              <Image
                src={media.url}
                alt={media.caption || entryTitle}
                fill
                className="object-contain"
                sizes="100vw"
              />
            </div>
          ) : parsedVideo?.kind === "youtube" ||
            parsedVideo?.kind === "vimeo" ? (
            <div className="aspect-video w-full">
              <iframe
                src={parsedVideo.embedUrl!}
                title={media.caption || entryTitle}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <video
              src={media.url}
              controls
              autoPlay
              className="max-h-[70vh] w-full bg-black"
            />
          )}
        </div>
      </div>
    </div>
  );
}
