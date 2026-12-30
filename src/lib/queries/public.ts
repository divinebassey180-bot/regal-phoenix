import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  Category,
  EntryWithRelations,
  SiteProfile,
} from "@/types/portfolio";

const FALLBACK_PROFILE: SiteProfile = {
  id: 1,
  brand_name: "DIVINE BASSEY",
  tagline: "An evolving record of ideas, projects, experiences and milestones.",
  hero_intro:
    "A personal digital archive documenting projects, intellectual pursuits, leadership, and milestones as they unfold.",
  about_heading: "Pharmacy Student, Builder & Founder of Gen-GPT",
  about_body:
    "I am a pharmacy student and the founder of Gen-GPT, building at the intersection of technology, systems thinking, and real-world impact.",
  roles: ["Pharmacy Student", "Founder, Gen-GPT"],
  email: "divinebassey180@gmail.com",
  linkedin_url: "",
  github_url: "",
  x_url: "",
  location: "",
  profile_photo_url: "/images/divine-bassey.png",
  profile_photo_storage_path: null,
  updated_at: new Date().toISOString(),
};

export interface PublicPortfolioData {
  profile: SiteProfile;
  categories: Category[];
  entries: EntryWithRelations[];
}

export async function getPublicPortfolioData(): Promise<PublicPortfolioData> {
  const supabase = await createServerSupabaseClient();

  const [profileRes, categoriesRes, entriesRes] = await Promise.all([
    supabase.from("site_profile").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("entries")
      .select(
        `
        *,
        category:categories(*),
        media:entry_media(*)
      `
      )
      .eq("status", "published")
      .order("is_featured", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("entry_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  ]);

  const profile: SiteProfile = profileRes.data
    ? {
        ...FALLBACK_PROFILE,
        ...profileRes.data,
        roles: Array.isArray(profileRes.data.roles)
          ? profileRes.data.roles
          : FALLBACK_PROFILE.roles,
      }
    : FALLBACK_PROFILE;

  const categories: Category[] = (categoriesRes.data ?? []) as Category[];

  const entries: EntryWithRelations[] = (entriesRes.data ?? []).map((row) => ({
    ...row,
    external_links: Array.isArray(row.external_links)
      ? row.external_links
      : [],
    category: row.category ?? null,
    media: Array.isArray(row.media)
      ? [...row.media].sort((a, b) => a.sort_order - b.sort_order)
      : [],
  })) as EntryWithRelations[];

  return { profile, categories, entries };
}

export async function getPublishedEntryBySlug(
  slug: string
): Promise<EntryWithRelations | null> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("entries")
    .select(
      `
      *,
      category:categories(*),
      media:entry_media(*)
    `
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    ...data,
    external_links: Array.isArray(data.external_links)
      ? data.external_links
      : [],
    category: data.category ?? null,
    media: Array.isArray(data.media)
      ? [...data.media].sort((a, b) => a.sort_order - b.sort_order)
      : [],
  } as EntryWithRelations;
}
