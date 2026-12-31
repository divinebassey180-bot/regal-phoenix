import { NextResponse, type NextRequest } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { acceptInvitationSchema } from "@/lib/validation/phase1";
import { sha256Hex } from "@/server/security/crypto";

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requireAuthenticatedUser();
    const body = await request.json();
    const parsed = acceptInvitationSchema.parse(body);
    const tokenHash = sha256Hex(parsed.token);

    const { data, error } = await supabase.rpc("accept_org_invitation", {
      p_token_hash: tokenHash,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ result: data });
  } catch (err) {
    return handleApiError(err);
  }
}
