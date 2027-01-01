import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Calendar, Sparkles } from "lucide-react";
import {
  getPublicPortfolioData,
  getPublishedEntryBySlug,
} from "@/lib/queries/public";
import { parseVideoUrl } from "@/lib/video";
import { Navbar } from "@/components/public/Navbar";
import { Footer } from "@/components/public/Footer";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const entry = await getPublishedEntryBySlug(slug);

  if (!entry) {
    return {
      title: "Entry Not Found",
    };
  }

  return {
    title: entry.title,
    description:
      entry.summary ||
      "Published archive entry from DIVINE BASSEY — Personal Portfolio.",
    openGraph: {
      title: `${entry.title} | DIVINE BASSEY`,
      description: entry.summary || undefined,
      images: entry.cover_image_url ? [entry.cover_image_url] : undefined,
      type: "article",
    },
  };
}

export default async function EntryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [entry, { profile }] = await Promise.all([
    getPublishedEntryBySlug(slug),
    getPublicPortfolioData(),
  ]);

  if (!entry) {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-[#0B0B0C] text-[#F3EFE6]">
      <Navbar
        brandName={profile.brand_name}
        profilePhotoUrl={profile.profile_photo_url}
      />

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-24">
        <Link
          href="/portfolio#projects"
          className="inline-flex min-h-[44px] items-center gap-2 text-xs tracking-[0.16em] text-[#D8D1C4] uppercase transition-colors hover:text-[#B08D57]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Archive
        </Link>

        <header className="mt-8 border-b border-[#B08D57]/20 pb-8">
          <div className="flex flex-wrap items-center gap-3">
            {entry.category && (
              <span className="text-[11px] font-medium tracking-[0.22em] text-[#B08D57] uppercase">
                {entry.category.name}
              </span>
            )}
            {entry.is_featured && (
              <span className="inline-flex items-center gap-1 border border-[#B08D57]/40 bg-[#B08D57]/10 px-2.5 py-0.5 text-[10px] tracking-[0.14em] text-[#E6D5B8] uppercase">
                <Sparkles className="h-3 w-3" />
                Featured
              </span>
            )}
            {entry.project_status && (
              <span className="border border-[#242426] bg-[#242426]/80 px-2.5 py-0.5 text-[10px] tracking-[0.14em] text-[#D8D1C4] uppercase">
                {entry.project_status}
              </span>
            )}
          </div>

          <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-[#F3EFE6] sm:text-5xl">
            {entry.title}
          </h1>

          {entry.entry_date && (
            <p className="mt-4 inline-flex items-center gap-2 text-xs tracking-[0.12em] text-[#D8D1C4]/75 uppercase">
              <Calendar className="h-3.5 w-3.5 text-[#B08D57]" />
              {new Date(entry.entry_date).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          )}

          {entry.summary && (
            <p className="mt-6 text-lg leading-relaxed text-[#E6D5B8]">
              {entry.summary}
            </p>
          )}
        </header>

        {entry.cover_image_url && (
          <div className="relative mt-10 aspect-[16/9] w-full overflow-hidden border border-[#242426] bg-[#242426]">
            <Image
              src={entry.cover_image_url}
              alt={entry.title}
              fill
              priority
              className="object-cover"
              sizes="(max-width: 896px) 100vw, 896px"
            />
          </div>
        )}

        {entry.description && (
          <div className="mt-10 whitespace-pre-line text-base leading-8 text-[#D8D1C4]">
            {entry.description}
          </div>
        )}

        {entry.external_links.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-3 border-t border-[#242426] pt-8">
            {entry.external_links.map((link, idx) => (
              <a
                key={`${link.url}-${idx}`}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#B08D57]/40 bg-[#242426]/60 px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[#E6D5B8] uppercase transition-colors hover:border-[#B08D57] hover:bg-[#B08D57] hover:text-[#0B0B0C]"
              >
                {link.label || "External Link"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        )}

        {entry.media.length > 0 && (
          <section className="mt-14 space-y-6 border-t border-[#242426] pt-10">
            <h2 className="text-xs font-medium tracking-[0.22em] text-[#B08D57] uppercase">
              Attached Media
            </h2>
            <div className="grid gap-6">
              {entry.media.map((item) => {
                if (item.media_type === "image") {
                  return (
                    <figure
                      key={item.id}
                      className="overflow-hidden border border-[#242426] bg-[#242426]/30"
                    >
                      <div className="relative aspect-[16/10] w-full">
                        <Image
                          src={item.url}
                          alt={item.caption || entry.title}
                          fill
                          className="object-cover"
                          sizes="(max-width: 896px) 100vw, 896px"
                        />
                      </div>
                      {item.caption && (
                        <figcaption className="px-5 py-3 text-xs text-[#D8D1C4]">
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
                    className="overflow-hidden border border-[#242426] bg-[#242426]/30"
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
                      <figcaption className="px-5 py-3 text-xs text-[#D8D1C4]">
                        {item.caption}
                      </figcaption>
                    )}
                  </figure>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <Footer brandName={profile.brand_name} />
    </div>
  );
}
