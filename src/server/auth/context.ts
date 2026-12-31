import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canUserAccessProject, hasPermission } from "@/server/security/rbac";
import { mergeThemeWithDefaults, type ThemeTokenValues } from "@/lib/theme/tokens";
import type {
  Organisation,
  Permission,
  Profile,
  Project,
  Role,
  UserOrganisationSummary,
} from "@/types/platform";

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Resource not found.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export interface WorkspaceContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile | null;
  organisation: Organisation;
  role: Role;
  theme: ThemeTokenValues;
  organisations: UserOrganisationSummary[];
}

export async function getAuthenticatedSession() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return { supabase, user };
}

export async function requireAuthenticatedUser(): Promise<{
  supabase: SupabaseClient;
  user: User;
}> {
  const session = await getAuthenticatedSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

export async function listUserOrganisations(
  supabase: SupabaseClient,
  userId: string
): Promise<UserOrganisationSummary[]> {
  const { data, error } = await supabase
    .from("organisation_members")
    .select(
      `
      status,
      organisation:organisations(*),
      role:roles(*)
    `
    )
    .eq("user_id", userId)
    .eq("status", "active");

  if (error || !data) {
    return [];
  }

  const orgIds = data
    .map((row) => {
      const org = Array.isArray(row.organisation)
        ? row.organisation[0]
        : row.organisation;
      return org?.id;
    })
    .filter((id): id is string => Boolean(id));

  const themesByOrg = new Map<string, ThemeTokenValues>();
  if (orgIds.length > 0) {
    const { data: themeRows } = await supabase
      .from("theme_settings")
      .select("*")
      .in("organisation_id", orgIds);

    for (const row of themeRows ?? []) {
      themesByOrg.set(row.organisation_id, mergeThemeWithDefaults(row));
    }
  }

  const summaries: UserOrganisationSummary[] = [];
  for (const row of data) {
    const org = (
      Array.isArray(row.organisation) ? row.organisation[0] : row.organisation
    ) as Organisation | null;
    const role = (
      Array.isArray(row.role) ? row.role[0] : row.role
    ) as Role | null;

    if (!org || !role || org.status !== "active") continue;

    summaries.push({
      organisation: {
        ...org,
        monthly_ai_token_limit: Number(org.monthly_ai_token_limit),
        monthly_ai_budget_usd: Number(org.monthly_ai_budget_usd),
      },
      role: {
        ...role,
        permissions: Array.isArray(role.permissions) ? role.permissions : [],
      },
      theme: themesByOrg.get(org.id) ?? mergeThemeWithDefaults(null),
    });
  }

  summaries.sort((a, b) =>
    a.organisation.name.localeCompare(b.organisation.name)
  );
  return summaries;
}

/**
 * Resolves and validates membership strictly on the server via orgSlug.
 * Never trusts client-supplied organisation_id values.
 */
export async function requireWorkspaceContext(
  orgSlug: string,
  requiredPermission?: Permission
): Promise<WorkspaceContext> {
  const { supabase, user } = await requireAuthenticatedUser();

  const [profileRes, organisations] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    listUserOrganisations(supabase, user.id),
  ]);

  const match = organisations.find(
    (item) => item.organisation.slug === orgSlug
  );

  if (!match) {
    throw new ForbiddenError(
      "You are not an active member of this organisation."
    );
  }

  if (
    requiredPermission &&
    !hasPermission(match.role.key, match.role.permissions, requiredPermission)
  ) {
    throw new ForbiddenError(
      `Missing required permission: ${requiredPermission}`
    );
  }

  return {
    supabase,
    user,
    profile: (profileRes.data as Profile | null) ?? null,
    organisation: match.organisation,
    role: match.role,
    theme: match.theme,
    organisations,
  };
}

export async function requireWorkspacePage(
  orgSlug: string,
  requiredPermission?: Permission
): Promise<WorkspaceContext> {
  const session = await getAuthenticatedSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/workspace/${orgSlug}`)}`);
  }

  try {
    return await requireWorkspaceContext(orgSlug, requiredPermission);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect(`/login?next=${encodeURIComponent(`/workspace/${orgSlug}`)}`);
    }
    throw err;
  }
}

export async function requireProjectAccess(
  ctx: WorkspaceContext,
  projectId: string
): Promise<Project> {
  const { data: project, error } = await ctx.supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (error || !project) {
    throw new NotFoundError("Project not found in this organisation.");
  }

  let isExplicitMember = false;
  if (project.visibility === "restricted") {
    const { data: pm } = await ctx.supabase
      .from("project_members")
      .select("id")
      .eq("project_id", project.id)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    isExplicitMember = Boolean(pm);
  }

  const allowed = canUserAccessProject({
    visibility: project.visibility,
    roleKey: ctx.role.key,
    rolePermissions: ctx.role.permissions,
    isExplicitProjectMember: isExplicitMember,
  });

  if (!allowed) {
    throw new ForbiddenError("You do not have access to this restricted project.");
  }

  return project as Project;
}
