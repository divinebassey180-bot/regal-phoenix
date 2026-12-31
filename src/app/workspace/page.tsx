import { redirect } from "next/navigation";
import {
  getAuthenticatedSession,
  listUserOrganisations,
} from "@/server/auth/context";
import { CreateFirstOrganisationClient } from "@/components/workspace/CreateFirstOrganisationClient";

export const dynamic = "force-dynamic";

export default async function WorkspaceEntryPage() {
  const session = await getAuthenticatedSession();
  if (!session) {
    redirect("/login?next=/workspace");
  }

  const [profileRes, organisations] = await Promise.all([
    session.supabase
      .from("profiles")
      .select("default_organisation_id")
      .eq("id", session.user.id)
      .maybeSingle(),
    listUserOrganisations(session.supabase, session.user.id),
  ]);

  if (organisations.length > 0) {
    const preferred = organisations.find(
      (o) => o.organisation.id === profileRes.data?.default_organisation_id
    );
    const target = preferred ?? organisations[0];
    redirect(`/workspace/${target.organisation.slug}`);
  }

  return <CreateFirstOrganisationClient userEmail={session.user.email ?? ""} />;
}
