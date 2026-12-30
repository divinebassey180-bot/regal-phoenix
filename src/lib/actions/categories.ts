"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/require-admin";
import { generateSlug } from "@/lib/slug";
import type { SectionGroup } from "@/types/portfolio";

export async function createCategoryAction(input: {
  name: string;
  section_group: SectionGroup;
  sort_order: number;
}) {
  const { supabase } = await requireAdminAction();
  const name = input.name.trim();
  if (!name) throw new Error("Category name is required.");

  const slug = generateSlug(name);

  const { data, error } = await supabase
    .from("categories")
    .insert({
      name,
      slug,
      section_group: input.section_group,
      sort_order: Number.isFinite(input.sort_order) ? input.sort_order : 0,
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/");
  revalidatePath("/admin/categories");
  return data;
}

export async function updateCategoryAction(input: {
  id: string;
  name: string;
  section_group: SectionGroup;
  sort_order: number;
}) {
  const { supabase } = await requireAdminAction();
  const name = input.name.trim();
  if (!name) throw new Error("Category name is required.");

  const slug = generateSlug(name);

  const { error } = await supabase
    .from("categories")
    .update({
      name,
      slug,
      section_group: input.section_group,
      sort_order: Number.isFinite(input.sort_order) ? input.sort_order : 0,
    })
    .eq("id", input.id);

  if (error) throw new Error(error.message);
  revalidatePath("/");
  revalidatePath("/admin/categories");
}

export async function deleteCategoryAction(id: string) {
  const { supabase } = await requireAdminAction();
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/");
  revalidatePath("/admin/categories");
}
