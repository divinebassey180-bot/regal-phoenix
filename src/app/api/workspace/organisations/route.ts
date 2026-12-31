import { NextResponse, type NextRequest } from "next/server";
import {
  listUserOrganisations,
  requireAuthenticatedUser,
} from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { createOrganisationSchema } from "@/lib/validation/phase1";
import {
  createOrganisation,
  switchDefaultOrganisation,
} from "@/server/tenancy/service";
import { z } from "zod";

export async function GET() {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const organisations = await listUserOrganisations(supabase, user.id);
    return NextResponse.json({ organisations });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const body = await request.json();
    const parsed = createOrganisationSchema.parse(body);

    const organisation = await createOrganisation({
      supabase,
      userId: user.id,
      name: parsed.name,
      slug: parsed.slug,
      description: parsed.description,
    });

    return NextResponse.json({ organisation }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const switchOrgSchema = z.object({
  organisation_id: z.string().uuid(),
});

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedUser();
    const body = await request.json();
    const parsed = switchOrgSchema.parse(body);
    await switchDefaultOrganisation(supabase, user.id, parsed.organisation_id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
