"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Sparkles,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Search,
} from "lucide-react";
import type { Category, EntryWithRelations } from "@/types/portfolio";
import {
  deleteEntryAction,
  toggleFeaturedAction,
  togglePublishAction,
  updateEntryOrderAction,
} from "@/lib/actions/entries";

export function EntriesManager({
  initialEntries,
  categories,
}: {
  initialEntries: EntryWithRelations[];
  categories: Category[];
}) {
  const router = useRouter();
  const [entries, setEntries] = useState(initialEntries);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "published" | "draft"
  >("all");
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const stats = useMemo(() => {
    const published = entries.filter((e) => e.status === "published").length;
    const drafts = entries.filter((e) => e.status === "draft").length;
    const featured = entries.filter((e) => e.is_featured).length;
    return {
      total: entries.length,
      published,
      drafts,
      featured,
      categories: categories.length,
    };
  }, [entries, categories.length]);

  const filtered = useMemo(() => {
    return entries.filter((entry) => {
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (sectionFilter !== "all" && entry.section !== sectionFilter)
        return false;
      if (
        search.trim() &&
        !entry.title.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [entries, statusFilter, sectionFilter, search]);

  function handleTogglePublish(entry: EntryWithRelations) {
    const nextStatus = entry.status === "published" ? "draft" : "published";
    setError(null);
    setEntries((prev) =>
      prev.map((e) => (e.id === entry.id ? { ...e, status: nextStatus } : e))
    );
    startTransition(async () => {
      try {
        await togglePublishAction(entry.id, nextStatus);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Update failed.");
        setEntries(initialEntries);
      }
    });
  }

  function handleToggleFeatured(entry: EntryWithRelations) {
    const nextFeatured = !entry.is_featured;
    setError(null);
    setEntries((prev) =>
      prev.map((e) =>
        e.id === entry.id ? { ...e, is_featured: nextFeatured } : e
      )
    );
    startTransition(async () => {
      try {
        await toggleFeaturedAction(entry.id, nextFeatured);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Update failed.");
        setEntries(initialEntries);
      }
    });
  }

  function handleAdjustOrder(entry: EntryWithRelations, delta: number) {
    const nextOrder = entry.sort_order + delta;
    setError(null);
    setEntries((prev) =>
      prev
        .map((e) => (e.id === entry.id ? { ...e, sort_order: nextOrder } : e))
        .sort((a, b) => a.sort_order - b.sort_order)
    );
    startTransition(async () => {
      try {
        await updateEntryOrderAction(entry.id, nextOrder);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Reorder failed.");
        setEntries(initialEntries);
      }
    });
  }

  function handleDelete(id: string) {
    setError(null);
    setConfirmDeleteId(null);
    const snapshot = entries;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    startTransition(async () => {
      try {
        await deleteEntryAction(id);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed.");
        setEntries(snapshot);
      }
    });
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#B08D57]/20 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.24em] text-[#B08D57] uppercase">
            Archive Management
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl">
            Portfolio Entries
          </h1>
        </div>
        <Link
          href="/admin/entries/new"
          className="inline-flex items-center justify-center gap-2 border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#0B0B0C] uppercase transition-colors hover:bg-[#92713D]"
        >
          <Plus className="h-4 w-4" />
          Add New Entry
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Total Entries", value: stats.total },
          { label: "Published", value: stats.published },
          { label: "Drafts", value: stats.drafts },
          { label: "Featured", value: stats.featured },
        ].map((stat) => (
          <div
            key={stat.label}
            className="border border-[#242426] bg-[#242426]/30 p-4"
          >
            <p className="text-[11px] tracking-[0.16em] text-[#D8D1C4]/70 uppercase">
              {stat.label}
            </p>
            <p className="mt-2 font-display text-2xl font-semibold text-[#E6D5B8]">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-4 border border-[#242426] bg-[#242426]/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "published", "draft"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`border px-3 py-1.5 text-[11px] tracking-[0.14em] uppercase transition-colors ${
                statusFilter === status
                  ? "border-[#B08D57] bg-[#B08D57] text-[#0B0B0C] font-medium"
                  : "border-[#242426] text-[#D8D1C4] hover:border-[#B08D57]/40"
              }`}
            >
              {status}
            </button>
          ))}

          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label="Filter by section"
            className="border border-[#242426] bg-[#0B0B0C] px-3 py-1.5 text-[11px] tracking-[0.12em] text-[#D8D1C4] uppercase outline-none focus:border-[#B08D57]"
          >
            <option value="all">All Sections</option>
            <option value="projects">Projects &amp; Products</option>
            <option value="achievements">Achievements</option>
            <option value="experience">Experience</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#D8D1C4]/50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search entries..."
            className="w-full border border-[#242426] bg-[#0B0B0C] py-1.5 pr-3 pl-9 text-xs text-[#F3EFE6] outline-none focus:border-[#B08D57]"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="border border-[#242426] bg-[#242426]/20 p-12 text-center">
          <p className="font-display text-sm tracking-[0.14em] text-[#E6D5B8] uppercase">
            No Matching Entries
          </p>
          <p className="mt-2 text-xs text-[#D8D1C4]/70">
            Create your first portfolio entry or adjust the active filters.
          </p>
          <Link
            href="/admin/entries/new"
            className="mt-5 inline-flex items-center gap-2 border border-[#B08D57] px-4 py-2 text-xs tracking-[0.14em] text-[#E6D5B8] uppercase hover:bg-[#B08D57] hover:text-[#0B0B0C]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Entry
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[#242426] border border-[#242426] bg-[#242426]/15">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-4">
                {entry.cover_image_url ? (
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden border border-[#242426] bg-[#242426]">
                    <Image
                      src={entry.cover_image_url}
                      alt={entry.title}
                      fill
                      className="object-cover"
                      sizes="96px"
                    />
                  </div>
                ) : (
                  <div className="flex h-16 w-24 shrink-0 items-center justify-center border border-[#242426] bg-[#0B0B0C] text-[10px] tracking-[0.16em] text-[#D8D1C4]/40 uppercase">
                    No Cover
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase ${
                        entry.status === "published"
                          ? "border border-[#B08D57]/50 bg-[#B08D57]/15 text-[#E6D5B8]"
                          : "border border-[#242426] bg-[#0B0B0C] text-[#D8D1C4]/70"
                      }`}
                    >
                      {entry.status}
                    </span>
                    <span className="text-[11px] tracking-[0.14em] text-[#B08D57] uppercase">
                      {entry.category?.name ?? entry.section}
                    </span>
                    {entry.is_featured && (
                      <span className="inline-flex items-center gap-1 text-[10px] tracking-[0.12em] text-[#E6D5B8] uppercase">
                        <Sparkles className="h-3 w-3 text-[#B08D57]" />
                        Featured
                      </span>
                    )}
                  </div>

                  <h2 className="mt-1.5 truncate font-display text-base font-medium text-[#F3EFE6]">
                    {entry.title}
                  </h2>

                  <p className="mt-0.5 text-xs text-[#D8D1C4]/65">
                    Order: {entry.sort_order}
                    {entry.entry_date ? ` · ${entry.entry_date}` : ""}
                    {entry.media.length > 0
                      ? ` · ${entry.media.length} media`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAdjustOrder(entry, -1)}
                  title="Move up"
                  className="border border-[#242426] p-2 text-[#D8D1C4] hover:border-[#B08D57] hover:text-[#F3EFE6] disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAdjustOrder(entry, 1)}
                  title="Move down"
                  className="border border-[#242426] p-2 text-[#D8D1C4] hover:border-[#B08D57] hover:text-[#F3EFE6] disabled:opacity-40"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleFeatured(entry)}
                  title={entry.is_featured ? "Unfeature" : "Mark featured"}
                  className={`border p-2 transition-colors disabled:opacity-40 ${
                    entry.is_featured
                      ? "border-[#B08D57] bg-[#B08D57]/15 text-[#E6D5B8]"
                      : "border-[#242426] text-[#D8D1C4] hover:border-[#B08D57]"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleTogglePublish(entry)}
                  title={entry.status === "published" ? "Unpublish" : "Publish"}
                  className="inline-flex items-center gap-1.5 border border-[#242426] px-3 py-2 text-[11px] tracking-[0.12em] text-[#D8D1C4] uppercase hover:border-[#B08D57] hover:text-[#E6D5B8] disabled:opacity-40"
                >
                  {entry.status === "published" ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Unpublish
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5 text-[#B08D57]" />
                      Publish
                    </>
                  )}
                </button>

                {entry.status === "published" && (
                  <Link
                    href={`/entries/${entry.slug}`}
                    target="_blank"
                    title="View live entry"
                    className="border border-[#242426] p-2 text-[#D8D1C4] hover:border-[#B08D57] hover:text-[#E6D5B8]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}

                <Link
                  href={`/admin/entries/${entry.id}`}
                  className="inline-flex items-center gap-1.5 border border-[#B08D57]/40 bg-[#B08D57]/10 px-3 py-2 text-[11px] tracking-[0.12em] text-[#E6D5B8] uppercase hover:bg-[#B08D57] hover:text-[#0B0B0C]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Link>

                {confirmDeleteId === entry.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDelete(entry.id)}
                      className="border border-red-500 bg-red-600 px-2.5 py-2 text-[10px] font-semibold tracking-[0.12em] text-white uppercase"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="border border-[#242426] px-2.5 py-2 text-[10px] tracking-[0.12em] text-[#D8D1C4] uppercase"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(entry.id)}
                    title="Delete entry"
                    className="border border-[#242426] p-2 text-[#D8D1C4] hover:border-red-500/60 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
