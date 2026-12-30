import { requireAdminPage } from "@/lib/auth/require-admin";
import { ProfileEditor } from "@/components/admin/ProfileEditor";
import { ProfilePhotoManager } from "@/components/admin/ProfilePhotoManager";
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

  return (
    <div className="space-y-8">
      <div className="border-b border-[#B08D57]/20 pb-6">
        <p className="text-[11px] font-medium tracking-[0.24em] text-[#B08D57] uppercase">
          Identity &amp; Correspondence
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl">
          Profile Settings
        </h1>
      </div>

      <ProfilePhotoManager initialPhotoUrl={profile.profile_photo_url ?? null} />
      <ProfileEditor profile={profile} />
    </div>
  );
}
