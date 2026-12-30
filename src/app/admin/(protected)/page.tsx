import { requireAdminPage } from "@/lib/auth/require-admin";
import { EntriesManager } from "@/components/admin/EntriesManager";
import type { Category, EntryWithRelations } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { supabase } = await requireAdminPage();

  const [entriesRes, categoriesRes] = await Promise.all([
    supabase
      .from("entries")
      .select(
        `
        *,
        category:categories(*),
        media:entry_media(*)
      `
      )
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  const entries = (entriesRes.data ?? []).map((row) => ({
    ...row,
    external_links: Array.isArray(row.external_links)
      ? row.external_links
      : [],
    category: row.category ?? null,
    media: Array.isArray(row.media) ? row.media : [],
  })) as EntryWithRelations[];

  const categories = (categoriesRes.data ?? []) as Category[];

  return <EntriesManager initialEntries={entries} categories={categories} />;
}
