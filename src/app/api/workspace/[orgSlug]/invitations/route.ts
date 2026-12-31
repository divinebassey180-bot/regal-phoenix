import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createInvitationSchema } from "@/lib/validation/phase1";
import {
  createOrganisationInvitation,
  revokeOrganisationInvitation,
} from "@/server/tenancy/service";
import { z } from "zod";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "members.manage");
    const body = await request.json();
    const parsed = createInvitationSchema.parse(body);
    const { invitation, inviteToken } = await createOrganisationInvitation(
      ctx,
      parsed
    );

    const origin = request.nextUrl.origin;
    const inviteUrl = `${origin}/workspace/invitations/${encodeURIComponent(
      inviteToken
    )}`;

    return NextResponse.json(
      {
        invitation,
        inviteUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

const revokeSchema = z.object({
  invitation_id: z.string().uuid(),
});

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "members.manage");
    const body = await request.json();
    const parsed = revokeSchema.parse(body);
    await revokeOrganisationInvitation(ctx, parsed.invitation_id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
