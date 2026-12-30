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

  revalidatePath("/");
  revalidatePath("/admin/profile");
}
