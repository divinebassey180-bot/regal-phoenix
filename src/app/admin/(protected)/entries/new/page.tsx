import { requireAdminPage } from "@/lib/auth/require-admin";
import { EntryEditor } from "@/components/admin/EntryEditor";
import type { Category } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export default async function NewEntryPage() {
  const { supabase } = await requireAdminPage();
  const { data } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return <EntryEditor categories={(data ?? []) as Category[]} />;
}
