import { requireAdminPage } from "@/lib/auth/require-admin";
import { ProfileEditor } from "@/components/admin/ProfileEditor";
import type { SiteProfile } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage() {
  const { supabase } = await requireAdminPage();
  const { data } = await supabase
    .from("site_profile")
    .select("*")
    .eq("id", 1)
    .single();

  const profile: SiteProfile = {
    ...(data as SiteProfile),
    roles: Array.isArray(data?.roles) ? data.roles : [],
  };

  return <ProfileEditor profile={profile} />;
}
