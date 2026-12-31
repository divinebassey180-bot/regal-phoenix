import { redirect } from "next/navigation";
import { getAuthenticatedSession } from "@/server/auth/context";
import { AcceptInvitationClient } from "@/components/workspace/AcceptInvitationClient";

export const dynamic = "force-dynamic";

export default async function AcceptInvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await getAuthenticatedSession();

  if (!session) {
    redirect(
      `/login?next=${encodeURIComponent(`/workspace/invitations/${token}`)}`
    );
  }

  return (
    <AcceptInvitationClient
      token={decodeURIComponent(token)}
      userEmail={session.user.email ?? ""}
    />
  );
}
