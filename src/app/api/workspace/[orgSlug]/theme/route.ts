import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateThemeSchema } from "@/lib/validation/phase1";
import { updateOrganisationTheme } from "@/server/tenancy/service";
import { DEFAULT_THEME_TOKENS } from "@/lib/theme/tokens";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    return NextResponse.json({ theme: ctx.theme });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "theme.manage");
    const body = await request.json();
    const parsed = updateThemeSchema.parse(body);
    const theme = await updateOrganisationTheme(ctx, parsed);
    return NextResponse.json({ theme });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ orgSlug: string }> }
) {
  try {
    const { orgSlug } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug, "theme.manage");
    const theme = await updateOrganisationTheme(ctx, DEFAULT_THEME_TOKENS);
    return NextResponse.json({ theme });
  } catch (err) {
    return handleApiError(err);
  }
}
