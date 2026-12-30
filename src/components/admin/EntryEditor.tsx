"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Upload,
  Trash2,
  Plus,
  Video,
  Link as LinkIcon,
  Save,
  Eye,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  saveEntryAction,
  type EntryMediaInput,
} from "@/lib/actions/entries";
import type {
  Category,
  EntrySection,
  EntryStatus,
  EntryWithRelations,
  ExternalLink,
} from "@/types/portfolio";

async function uploadToStorage(
  file: File,
  folder: "covers" | "media"
): Promise<{ publicUrl: string; storagePath: string }> {
  const supabase = createBrowserSupabaseClient();
  const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  const storagePath = `${folder}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from("portfolio-media")
    .upload(storagePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("portfolio-media").getPublicUrl(storagePath);

  return { publicUrl, storagePath };
}

export function EntryEditor({
  initialEntry,
  categories,
}: {
  initialEntry?: EntryWithRelations | null;
  categories: Category[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(initialEntry?.title ?? "");
  const [section, setSection] = useState<EntrySection>(
    initialEntry?.section ?? "projects"
  );
  const [categoryId, setCategoryId] = useState<string>(
    initialEntry?.category_id ?? categories[0]?.id ?? ""
  );
  const [status, setStatus] = useState<EntryStatus>(
    initialEntry?.status ?? "draft"
  );
  const [projectStatus, setProjectStatus] = useState(
    initialEntry?.project_status ?? ""
  );
  const [entryDate, setEntryDate] = useState(initialEntry?.entry_date ?? "");
  const [summary, setSummary] = useState(initialEntry?.summary ?? "");
  const [description, setDescription] = useState(
    initialEntry?.description ?? ""
  );
  const [isFeatured, setIsFeatured] = useState(
    initialEntry?.is_featured ?? false
  );
  const [sortOrder, setSortOrder] = useState<number>(
    initialEntry?.sort_order ?? 0
  );

  const [coverUrl, setCoverUrl] = useState<string | null>(
    initialEntry?.cover_image_url ?? null
  );
  const [coverPath, setCoverPath] = useState<string | null>(
    initialEntry?.cover_storage_path ?? null
  );

  const [links, setLinks] = useState<ExternalLink[]>(
    initialEntry?.external_links ?? []
  );

  const [media, setMedia] = useState<EntryMediaInput[]>(
    initialEntry?.media.map((m, idx) => ({
      id: m.id,
      media_type: m.media_type,
      source_type: m.source_type,
      url: m.url,
      storage_path: m.storage_path,
      caption: m.caption,
      show_in_gallery: m.show_in_gallery,
      sort_order: idx,
    })) ?? []
  );

  const [externalVideoUrl, setExternalVideoUrl] = useState("");
  const [externalVideoCaption, setExternalVideoCaption] = useState("");

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingCover(true);
    try {
      const { publicUrl, storagePath } = await uploadToStorage(file, "covers");
      setCoverUrl(publicUrl);
      setCoverPath(storagePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cover upload failed.");
    } finally {
      setUploadingCover(false);
      e.target.value = "";
    }
  }

  async function handleMediaFilesUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError(null);
    setUploadingMedia(true);
    try {
      const uploaded: EntryMediaInput[] = [];
      for (const file of files) {
        const isVideo = file.type.startsWith("video/");
        const { publicUrl, storagePath } = await uploadToStorage(file, "media");
        uploaded.push({
          media_type: isVideo ? "video" : "image",
          source_type: "upload",
          url: publicUrl,
          storage_path: storagePath,
          caption: "",
          show_in_gallery: true,
          sort_order: media.length + uploaded.length,
        });
      }
      setMedia((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media upload failed.");
    } finally {
      setUploadingMedia(false);
      e.target.value = "";
    }
  }

  function handleAddExternalVideo() {
    const trimmed = externalVideoUrl.trim();
    if (!trimmed) return;
    setMedia((prev) => [
      ...prev,
      {
        media_type: "video",
        source_type: "external",
        url: trimmed,
        storage_path: null,
        caption: externalVideoCaption.trim() || null,
        show_in_gallery: true,
        sort_order: prev.length,
      },
    ]);
    setExternalVideoUrl("");
    setExternalVideoCaption("");
  }

  function handleSave(overrideStatus?: EntryStatus) {
    setError(null);
    setSuccessMessage(null);
    const targetStatus = overrideStatus ?? status;

    startTransition(async () => {
      try {
        const result = await saveEntryAction({
          id: initialEntry?.id,
          title,
          summary,
          description,
          category_id: categoryId || null,
          section,
          status: targetStatus,
          project_status: projectStatus || null,
          entry_date: entryDate || null,
          cover_image_url: coverUrl,
          cover_storage_path: coverPath,
          external_links: links,
          is_featured: isFeatured,
          sort_order: sortOrder,
          media,
        });

        setStatus(targetStatus);
        setSuccessMessage(
          targetStatus === "published"
            ? "Entry published and live on the public portfolio."
            : "Entry saved as draft."
        );

        if (!initialEntry?.id) {
          router.push(`/admin/entries/${result.id}`);
        } else {
          router.refresh();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save entry.");
      }
    });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#B08D57]/20 pb-6 sm:flex-row sm:items-end">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase hover:text-[#B08D57]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Entries
          </Link>
          <h1 className="mt-3 font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl">
            {initialEntry ? "Edit Entry" : "Add New Entry"}
          </h1>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={isPending || uploadingCover || uploadingMedia}
            onClick={() => handleSave("draft")}
            className="inline-flex items-center gap-2 border border-[#242426] bg-[#242426]/60 px-4 py-2.5 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase transition-colors hover:border-[#B08D57]/50 hover:text-[#F3EFE6] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </button>

          <button
            type="button"
            disabled={isPending || uploadingCover || uploadingMedia}
            onClick={() => handleSave("published")}
            className="inline-flex items-center gap-2 border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase transition-colors hover:bg-[#92713D] disabled:opacity-50"
          >
            <Eye className="h-3.5 w-3.5" />
            {isPending ? "Saving..." : "Publish Live"}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="border border-[#B08D57]/50 bg-[#B08D57]/10 px-4 py-3 text-xs text-[#E6D5B8]"
        >
          {successMessage}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Main content fields */}
        <div className="space-y-6 lg:col-span-8">
          <div className="border border-[#242426] bg-[#242426]/20 p-6 space-y-5">
            <div>
              <label
                htmlFor="entry-title"
                className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
              >
                Title *
              </label>
              <input
                id="entry-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Gen-GPT Clinical Workflow Engine"
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-sm text-[#F3EFE6] outline-none focus:border-[#B08D57]"
              />
            </div>

            <div>
              <label
                htmlFor="entry-summary"
                className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
              >
                Summary
              </label>
              <textarea
                id="entry-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Concise one-to-two sentence overview for cards and OpenGraph previews..."
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-sm text-[#F3EFE6] outline-none focus:border-[#B08D57]"
              />
            </div>

            <div>
              <label
                htmlFor="entry-description"
                className="block text-[11px] font-medium tracking-[0.16em] text-[#D8D1C4] uppercase"
              >
                Full Description
              </label>
              <textarea
                id="entry-description"
                rows={7}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detailed context, architecture, outcomes, or reflections..."
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-4 py-3 text-sm leading-relaxed text-[#F3EFE6] outline-none focus:border-[#B08D57]"
              />
            </div>
          </div>

          {/* External Links */}
          <div className="border border-[#242426] bg-[#242426]/20 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
                <LinkIcon className="h-3.5 w-3.5" />
                External &amp; Project Links
              </h2>
              <button
                type="button"
                onClick={() =>
                  setLinks((prev) => [
                    ...prev,
                    { label: "Live Product", url: "", kind: "live" },
                  ])
                }
                className="inline-flex items-center gap-1 border border-[#242426] px-3 py-1 text-[11px] tracking-[0.12em] text-[#E6D5B8] uppercase hover:border-[#B08D57]"
              >
                <Plus className="h-3 w-3" />
                Add Link
              </button>
            </div>

            {links.length === 0 ? (
              <p className="text-xs text-[#D8D1C4]/60">
                Add live product URLs, GitHub repositories, or supporting
                references.
              </p>
            ) : (
              <div className="space-y-3">
                {links.map((link, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 border border-[#242426] bg-[#0B0B0C] p-3 sm:grid-cols-12"
                  >
                    <select
                      value={link.kind}
                      onChange={(e) =>
                        setLinks((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  kind: e.target.value as ExternalLink["kind"],
                                }
                              : item
                          )
                        )
                      }
                      className="border border-[#242426] bg-[#242426]/40 px-2.5 py-2 text-xs text-[#F3EFE6] sm:col-span-3"
                    >
                      <option value="live">Live Product</option>
                      <option value="github">GitHub</option>
                      <option value="external">Supporting</option>
                    </select>
                    <input
                      type="text"
                      value={link.label}
                      onChange={(e) =>
                        setLinks((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Label"
                      className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6] sm:col-span-3"
                    />
                    <input
                      type="url"
                      value={link.url}
                      onChange={(e) =>
                        setLinks((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, url: e.target.value } : item
                          )
                        )
                      }
                      placeholder="https://..."
                      className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6] sm:col-span-5"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLinks((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove link"
                      className="flex items-center justify-center border border-[#242426] p-2 text-[#D8D1C4] hover:border-red-500/50 hover:text-red-300 sm:col-span-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Media Manager */}
          <div className="border border-[#242426] bg-[#242426]/20 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
                Additional Photographs &amp; Videos
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2 border border-[#B08D57]/40 bg-[#B08D57]/10 px-3.5 py-2 text-[11px] tracking-[0.14em] text-[#E6D5B8] uppercase hover:bg-[#B08D57] hover:text-[#0B0B0C]">
                <Upload className="h-3.5 w-3.5" />
                {uploadingMedia ? "Uploading..." : "Upload Photos / Videos"}
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={handleMediaFilesUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* External video URL adder */}
            <div className="grid gap-2 border border-[#242426] bg-[#0B0B0C] p-3 sm:grid-cols-12">
              <input
                type="url"
                value={externalVideoUrl}
                onChange={(e) => setExternalVideoUrl(e.target.value)}
                placeholder="External video URL (YouTube, Vimeo, or MP4)..."
                className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6] sm:col-span-6"
              />
              <input
                type="text"
                value={externalVideoCaption}
                onChange={(e) => setExternalVideoCaption(e.target.value)}
                placeholder="Optional caption..."
                className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6] sm:col-span-4"
              />
              <button
                type="button"
                onClick={handleAddExternalVideo}
                className="inline-flex items-center justify-center gap-1 border border-[#242426] bg-[#242426]/60 px-3 py-2 text-[11px] tracking-[0.12em] text-[#E6D5B8] uppercase hover:border-[#B08D57] sm:col-span-2"
              >
                <Video className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {media.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {media.map((item, idx) => (
                  <div
                    key={`${item.url}-${idx}`}
                    className="border border-[#242426] bg-[#0B0B0C] p-3 space-y-3"
                  >
                    {item.media_type === "image" ? (
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#242426]">
                        <Image
                          src={item.url}
                          alt={item.caption || "Uploaded media"}
                          fill
                          className="object-cover"
                          sizes="360px"
                        />
                      </div>
                    ) : (
                      <div className="flex aspect-[16/10] items-center justify-center bg-[#242426]/50 px-3 text-center">
                        <p className="truncate text-xs text-[#E6D5B8]">
                          Video ({item.source_type}): {item.url}
                        </p>
                      </div>
                    )}

                    <input
                      type="text"
                      value={item.caption ?? ""}
                      onChange={(e) =>
                        setMedia((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, caption: e.target.value } : m
                          )
                        )
                      }
                      placeholder="Caption..."
                      className="w-full border border-[#242426] bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F3EFE6]"
                    />

                    <div className="flex items-center justify-between text-[11px] text-[#D8D1C4]">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.show_in_gallery}
                          onChange={(e) =>
                            setMedia((prev) =>
                              prev.map((m, i) =>
                                i === idx
                                  ? { ...m, show_in_gallery: e.target.checked }
                                  : m
                              )
                            )
                          }
                          className="accent-[#B08D57]"
                        />
                        Show in Gallery
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setMedia((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-300 hover:text-red-200"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Metadata & Cover Image */}
        <div className="space-y-6 lg:col-span-4">
          <div className="border border-[#242426] bg-[#242426]/20 p-6 space-y-5">
            <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
              Classification &amp; Visibility
            </h2>

            <div>
              <label
                htmlFor="entry-section"
                className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase"
              >
                Section
              </label>
              <select
                id="entry-section"
                value={section}
                onChange={(e) => setSection(e.target.value as EntrySection)}
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
              >
                <option value="projects">Projects &amp; Products</option>
                <option value="achievements">Achievements &amp; Milestones</option>
                <option value="experience">Experience &amp; Activities</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="entry-category"
                className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase"
              >
                Category
              </label>
              <select
                id="entry-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="entry-date"
                className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase"
              >
                Date
              </label>
              <input
                id="entry-date"
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
              />
            </div>

            {section === "projects" && (
              <div>
                <label
                  htmlFor="project-status"
                  className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase"
                >
                  Project Status
                </label>
                <input
                  id="project-status"
                  type="text"
                  value={projectStatus}
                  onChange={(e) => setProjectStatus(e.target.value)}
                  placeholder="e.g. Completed, In Progress, Active"
                  className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="sort-order"
                className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase"
              >
                Display Order (lower appears first)
              </label>
              <input
                id="sort-order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
              />
            </div>

            <label className="flex items-center gap-3 pt-2 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#B08D57]"
              />
              Mark as Featured
            </label>
          </div>

          {/* Cover Image */}
          <div className="border border-[#242426] bg-[#242426]/20 p-6 space-y-4">
            <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
              Cover Image
            </h2>

            {coverUrl ? (
              <div className="space-y-3">
                <div className="relative aspect-[16/10] w-full overflow-hidden border border-[#242426] bg-[#242426]">
                  <Image
                    src={coverUrl}
                    alt="Cover preview"
                    fill
                    className="object-cover"
                    sizes="360px"
                  />
                </div>
                <div className="flex gap-2">
                  <label className="flex-1 cursor-pointer border border-[#242426] py-2 text-center text-[11px] tracking-[0.12em] text-[#E6D5B8] uppercase hover:border-[#B08D57]">
                    {uploadingCover ? "Uploading..." : "Replace"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverUrl(null);
                      setCoverPath(null);
                    }}
                    className="border border-[#242426] px-3 py-2 text-[11px] tracking-[0.12em] text-red-300 uppercase hover:border-red-500/50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center border border-dashed border-[#B08D57]/40 bg-[#0B0B0C] px-4 py-10 text-center transition-colors hover:border-[#B08D57]">
                <Upload className="h-5 w-5 text-[#B08D57]" />
                <span className="mt-2 text-xs tracking-[0.12em] text-[#E6D5B8] uppercase">
                  {uploadingCover ? "Uploading..." : "Upload Cover Image"}
                </span>
                <span className="mt-1 text-[11px] text-[#D8D1C4]/60">
                  PNG, JPG, WebP
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
