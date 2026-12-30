"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/require-admin";

export interface UpdateProfileInput {
  brand_name: string;
  tagline: string;
  hero_intro: string;
  about_heading: string;
  about_body: string;
  roles: string[];
  email: string;
  linkedin_url: string;
  github_url: string;
  x_url: string;
  location: string;
}

export async function updateProfileAction(input: UpdateProfileInput) {
  const { supabase } = await requireAdminAction();

  const { error } = await supabase
    .from("site_profile")
    .update({
      brand_name: input.brand_name.trim() || "DIVINE BASSEY",
      tagline: input.tagline.trim(),
      hero_intro: input.hero_intro.trim(),
      about_heading: input.about_heading.trim(),
      about_body: input.about_body.trim(),
      roles: input.roles.map((r) => r.trim()).filter(Boolean),
      email: input.email.trim(),
      linkedin_url: input.linkedin_url.trim(),
      github_url: input.github_url.trim(),
      x_url: input.x_url.trim(),
      location: input.location.trim(),
    })
    .eq("id", 1);

  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
  revalidatePath("/admin/profile");
}

export async function updateProfilePhotoAction(input: {
  profile_photo_url: string;
  profile_photo_storage_path: string;
}): Promise<{ profile_photo_url: string; profile_photo_storage_path: string }> {
  const { supabase } = await requireAdminAction();

  if (!input.profile_photo_url || !input.profile_photo_storage_path) {
    throw new Error("Profile photo URL and storage path are required.");
  }

  const { data: existing } = await supabase
    .from("site_profile")
    .select("profile_photo_storage_path")
    .eq("id", 1)
    .single();

  const oldPath = existing?.profile_photo_storage_path ?? null;

  const { error } = await supabase
    .from("site_profile")
    .update({
      profile_photo_url: input.profile_photo_url,
      profile_photo_storage_path: input.profile_photo_storage_path,
    })
    .eq("id", 1);

  if (error) {
    throw new Error(error.message);
  }

  // Only remove previous storage object after DB update succeeds
  if (oldPath && oldPath !== input.profile_photo_storage_path) {
    await supabase.storage.from("portfolio-media").remove([oldPath]);
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/profile");

  return input;
}

export async function removeProfilePhotoAction(): Promise<void> {
  const { supabase } = await requireAdminAction();

  const { data: existing } = await supabase
    .from("site_profile")
    .select("profile_photo_storage_path")
    .eq("id", 1)
    .single();

  const oldPath = existing?.profile_photo_storage_path ?? null;

  const { error } = await supabase
    .from("site_profile")
    .update({
      profile_photo_url: null,
      profile_photo_storage_path: null,
    })
    .eq("id", 1);

  if (error) {
    throw new Error(error.message);
  }

  if (oldPath) {
    await supabase.storage.from("portfolio-media").remove([oldPath]);
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/profile");
}
