import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getAdminContext() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: adminRow } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRow) {
    return null;
  }

  return { supabase, user };
}

export async function requireAdminPage() {
  const ctx = await getAdminContext();
  if (!ctx) {
    redirect("/admin/login");
  }
  return ctx;
}

export async function requireAdminAction() {
  const ctx = await getAdminContext();
  if (!ctx) {
    throw new Error("Unauthorized: administrator access required.");
  }
  return ctx;
}
