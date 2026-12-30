import { requireAdminPage } from "@/lib/auth/require-admin";
import { CategoriesManager } from "@/components/admin/CategoriesManager";
import type { Category } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const { supabase } = await requireAdminPage();
  const { data } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return <CategoriesManager initialCategories={(data ?? []) as Category[]} />;
}
