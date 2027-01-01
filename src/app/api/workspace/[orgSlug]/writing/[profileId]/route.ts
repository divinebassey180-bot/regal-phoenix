import { NextResponse, type NextRequest } from "next/server";
import { ForbiddenError, requireWorkspaceContext } from "@/server/auth/context";
import { handleApiError } from "@/server/http/api-response";
import { updateWritingProfileSchema } from "@/lib/validation/phase8";
import { hasPermission } from "@/server/security/rbac";
import {
  addWritingRule,
  addWritingSampleText,
  analyzeWritingProfile,
  assignWritingProfileScope,
  deleteWritingProfile,
  editWritingAnalysisManually,
  getWritingProfileDetail,
  previewWritingProfileSampleOutput,
  updateWritingProfileBasics,
} from "@/server/writing/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string; profileId: string }> }
) {
  try {
    const { orgSlug, profileId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const detail = await getWritingProfileDetail(ctx, profileId);
    return NextResponse.json({ detail });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; profileId: string }> }
) {
  try {
    const { orgSlug, profileId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const body = await request.json();
    const parsed = updateWritingProfileSchema.parse(body);

    let preview: { previewText: string; model: string } | null = null;

    switch (parsed.action) {
      case "update_basics": {
        await updateWritingProfileBasics(ctx, profileId, {
          name: parsed.name,
          description: parsed.description,
          plainTextInstructions: parsed.plainTextInstructions,
          isActive: parsed.isActive,
        });
        break;
      }
      case "toggle_active": {
        const current = await getWritingProfileDetail(ctx, profileId);
        await updateWritingProfileBasics(ctx, profileId, {
          name: current.profile.name,
          isActive: parsed.isActive,
        });
        break;
      }
      case "add_sample": {
        await addWritingSampleText(ctx, profileId, {
          title: parsed.title,
          sampleText: parsed.sampleText,
          sampleType: parsed.sampleType,
        });
        break;
      }
      case "add_rule": {
        await addWritingRule(ctx, profileId, {
          ruleCategory: parsed.ruleCategory,
          ruleText: parsed.ruleText,
        });
        break;
      }
      case "reprocess_analysis": {
        await analyzeWritingProfile(ctx, profileId);
        break;
      }
      case "edit_analysis": {
        const { action: _ignored, ...patch } = parsed;
        void _ignored;
        await editWritingAnalysisManually(ctx, profileId, patch);
        break;
      }
      case "assign_scope": {
        await assignWritingProfileScope(ctx, profileId, {
          scopeType: parsed.scopeType,
          targetProjectId: parsed.targetProjectId ?? null,
          targetCampaignId: parsed.targetCampaignId ?? null,
          correspondenceType: parsed.correspondenceType ?? null,
        });
        break;
      }
      case "preview_sample": {
        preview = await previewWritingProfileSampleOutput(ctx, profileId, {
          samplePrompt: parsed.samplePrompt,
          correspondenceType: parsed.correspondenceType,
        });
        break;
      }
    }

    const detail = await getWritingProfileDetail(ctx, profileId);
    return NextResponse.json({ detail, preview });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ orgSlug: string; profileId: string }> }
) {
  try {
    const { orgSlug, profileId } = await context.params;
    const ctx = await requireWorkspaceContext(orgSlug);
    const { searchParams } = new URL(request.url);
    const ruleId = searchParams.get("ruleId");
    const sampleId = searchParams.get("sampleId");
    const assignmentId = searchParams.get("assignmentId");

    if (ruleId || sampleId || assignmentId) {
      const existing = await getWritingProfileDetail(ctx, profileId);
      const isOwnPersonal =
        existing.profile.scope_type === "personal" &&
        existing.profile.owner_user_id === ctx.user.id;
      if (
        !isOwnPersonal &&
        !hasPermission(ctx.role.key, ctx.role.permissions, "writing.manage")
      ) {
        throw new ForbiddenError("Permission writing.manage is required.");
      }

      if (ruleId) {
        await ctx.supabase
          .from("writing_profile_rules")
          .delete()
          .eq("id", ruleId)
          .eq("writing_profile_id", profileId)
          .eq("organisation_id", ctx.organisation.id);
      } else if (sampleId) {
        await ctx.supabase
          .from("writing_profile_samples")
          .delete()
          .eq("id", sampleId)
          .eq("writing_profile_id", profileId)
          .eq("organisation_id", ctx.organisation.id);
      } else if (assignmentId) {
        await ctx.supabase
          .from("writing_profile_assignments")
          .delete()
          .eq("id", assignmentId)
          .eq("writing_profile_id", profileId)
          .eq("organisation_id", ctx.organisation.id);
      }

      const detail = await getWritingProfileDetail(ctx, profileId);
      return NextResponse.json({ detail });
    }

    await deleteWritingProfile(ctx, profileId);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
