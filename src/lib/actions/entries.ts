"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/require-admin";
import { generateSlug, makeUniqueSlug } from "@/lib/slug";
import type {
  EntrySection,
  EntryStatus,
  ExternalLink,
} from "@/types/portfolio";

export interface EntryMediaInput {
  id?: string;
  media_type: "image" | "video";
  source_type: "upload" | "external";
  url: string;
  storage_path: string | null;
  caption: string | null;
  show_in_gallery: boolean;
  sort_order: number;
}

export interface SaveEntryInput {
  id?: string;
  title: string;
  summary: string;
  description: string;
  category_id: string | null;
  section: EntrySection;
  status: EntryStatus;
  project_status: string | null;
  entry_date: string | null;
  cover_image_url: string | null;
  cover_storage_path: string | null;
  external_links: ExternalLink[];
  is_featured: boolean;
  sort_order: number;
  media: EntryMediaInput[];
}

function revalidatePortfolio(slug?: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  if (slug) {
    revalidatePath(`/entries/${slug}`);
  }
}

export async function saveEntryAction(
  input: SaveEntryInput
): Promise<{ id: string; slug: string }> {
  const { supabase } = await requireAdminAction();

  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    throw new Error("Title is required.");
  }

  // Build unique slug
  const baseSlug = generateSlug(trimmedTitle);
  const { data: existingSlugsRows } = await supabase
    .from("entries")
    .select("id, slug")
    .ilike("slug", `${baseSlug}%`);

  const takenSlugs = (existingSlugsRows ?? [])
    .filter((row) => row.id !== input.id)
    .map((row) => row.slug);

  const slug = makeUniqueSlug(baseSlug, takenSlugs);

  const cleanLinks = (input.external_links ?? [])
    .filter((l) => l.url && l.url.trim().length > 0)
    .map((l) => ({
      label: l.label.trim() || "Link",
      url: l.url.trim(),
      kind: l.kind || "external",
    }));

  const payload = {
    title: trimmedTitle,
    slug,
    summary: input.summary.trim(),
    description: input.description.trim(),
    category_id: input.category_id || null,
    section: input.section,
    status: input.status,
    project_status: input.project_status?.trim() || null,
    entry_date: input.entry_date || null,
    cover_image_url: input.cover_image_url || null,
    cover_storage_path: input.cover_storage_path || null,
    external_links: cleanLinks,
    is_featured: Boolean(input.is_featured),
    sort_order: Number.isFinite(input.sort_order) ? input.sort_order : 0,
  };

  let entryId = input.id;
  let oldCoverPath: string | null = null;
  let oldSlug: string | null = null;

  if (entryId) {
    const { data: existing } = await supabase
      .from("entries")
      .select("slug, cover_storage_path")
      .eq("id", entryId)
      .single();

    oldCoverPath = existing?.cover_storage_path ?? null;
    oldSlug = existing?.slug ?? null;

    const { error } = await supabase
      .from("entries")
      .update(payload)
      .eq("id", entryId);

    if (error) {
      throw new Error(error.message);
    }

    // Remove replaced cover image from storage if changed
    if (oldCoverPath && oldCoverPath !== payload.cover_storage_path) {
      await supabase.storage.from("portfolio-media").remove([oldCoverPath]);
    }
  } else {
    const { data: inserted, error } = await supabase
      .from("entries")
      .insert(payload)
      .select("id")
      .single();

    if (error || !inserted) {
      throw new Error(error?.message || "Failed to create entry.");
    }
    entryId = inserted.id;
  }

  // Sync entry_media
  if (input.id) {
    const { data: existingMedia } = await supabase
      .from("entry_media")
      .select("id, storage_path")
      .eq("entry_id", entryId);

    const incomingPaths = new Set(
      (input.media ?? []).map((m) => m.storage_path).filter(Boolean)
    );
    const pathsToDelete = (existingMedia ?? [])
      .map((m) => m.storage_path)
      .filter((p): p is string => Boolean(p) && !incomingPaths.has(p));

    if (pathsToDelete.length > 0) {
      await supabase.storage.from("portfolio-media").remove(pathsToDelete);
    }

    await supabase.from("entry_media").delete().eq("entry_id", entryId);
  }

  if (input.media && input.media.length > 0) {
    const mediaRows = input.media.map((m, idx) => ({
      entry_id: entryId,
      media_type: m.media_type,
      source_type: m.source_type,
      url: m.url,
      storage_path: m.storage_path || null,
      caption: m.caption?.trim() || null,
      show_in_gallery: m.show_in_gallery,
      sort_order: idx,
    }));

    const { error: mediaError } = await supabase
      .from("entry_media")
      .insert(mediaRows);

    if (mediaError) {
      throw new Error(mediaError.message);
    }
  }

  if (oldSlug && oldSlug !== slug) {
    revalidatePath(`/entries/${oldSlug}`);
  }
  revalidatePortfolio(slug);

  return { id: entryId!, slug };
}

export async function togglePublishAction(
  id: string,
  nextStatus: EntryStatus
): Promise<void> {
  const { supabase } = await requireAdminAction();
  const { data, error } = await supabase
    .from("entries")
    .update({ status: nextStatus })
    .eq("id", id)
    .select("slug")
    .single();

  if (error) throw new Error(error.message);
  revalidatePortfolio(data?.slug);
}

export async function toggleFeaturedAction(
  id: string,
  nextFeatured: boolean
): Promise<void> {
  const { supabase } = await requireAdminAction();
  const { data, error } = await supabase
    .from("entries")
    .update({ is_featured: nextFeatured })
    .eq("id", id)
    .select("slug")
    .single();

  if (error) throw new Error(error.message);
  revalidatePortfolio(data?.slug);
}

export async function updateEntryOrderAction(
  id: string,
  sortOrder: number
): Promise<void> {
  const { supabase } = await requireAdminAction();
  const { data, error } = await supabase
    .from("entries")
    .update({ sort_order: sortOrder })
    .eq("id", id)
    .select("slug")
    .single();

  if (error) throw new Error(error.message);
  revalidatePortfolio(data?.slug);
}

export async function deleteEntryAction(id: string): Promise<void> {
  const { supabase } = await requireAdminAction();

  const { data: entry } = await supabase
    .from("entries")
    .select("slug, cover_storage_path")
    .eq("id", id)
    .single();

  const { data: media } = await supabase
    .from("entry_media")
    .select("storage_path")
    .eq("entry_id", id);

  const storagePaths = [
    entry?.cover_storage_path,
    ...(media ?? []).map((m) => m.storage_path),
  ].filter((p): p is string => Boolean(p));

  if (storagePaths.length > 0) {
    await supabase.storage.from("portfolio-media").remove(storagePaths);
  }

  const { error } = await supabase.from("entries").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePortfolio(entry?.slug);
}
