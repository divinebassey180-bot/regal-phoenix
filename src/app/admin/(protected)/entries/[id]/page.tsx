import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth/require-admin";
import { EntryEditor } from "@/components/admin/EntryEditor";
import type { Category, EntryWithRelations } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export default async function EditEntryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireAdminPage();

  const [entryRes, categoriesRes] = await Promise.all([
    supabase
      .from("entries")
      .select(
        `
        *,
        category:categories(*),
        media:entry_media(*)
      `
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (!entryRes.data) {
    notFound();
  }

  const entry: EntryWithRelations = {
    ...entryRes.data,
    external_links: Array.isArray(entryRes.data.external_links)
      ? entryRes.data.external_links
      : [],
    category: entryRes.data.category ?? null,
    media: Array.isArray(entryRes.data.media)
      ? [...entryRes.data.media].sort((a, b) => a.sort_order - b.sort_order)
      : [],
  } as EntryWithRelations;

  return (
    <EntryEditor
      initialEntry={entry}
      categories={(categoriesRes.data ?? []) as Category[]}
    />
  );
}
