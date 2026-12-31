import { generateSlug, makeUniqueSlug } from "@/lib/slug";
import { generateSecureToken, sha256Hex } from "@/server/security/crypto";
import { recordActivityLog, recordAuditLog } from "@/server/security/audit";
import {
  ForbiddenError,
  NotFoundError,
  type WorkspaceContext,
} from "@/server/auth/context";
import { mergeThemeWithDefaults, type ThemeTokenValues } from "@/lib/theme/tokens";
import type {
  ActivityLog,
  AuditLog,
  Organisation,
  OrganisationIntegration,
  OrganisationInvitation,
  OrganisationMember,
  Project,
  ProjectMember,
  Role,
} from "@/types/platform";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function createOrganisation(params: {
  supabase: SupabaseClient;
  userId: string;
  name: string;
  slug?: string;
  description?: string;
}): Promise<Organisation> {
  const baseSlug = params.slug ? generateSlug(params.slug) : generateSlug(params.name);
  const { data: existingRows } = await params.supabase
    .from("organisations")
    .select("slug")
    .ilike("slug", `${baseSlug}%`);

  const taken = (existingRows ?? []).map((r) => r.slug);
  const finalSlug = makeUniqueSlug(baseSlug, taken);

  const { data, error } = await params.supabase
    .from("organisations")
    .insert({
      name: params.name.trim(),
      slug: finalSlug,
      description: params.description?.trim() ?? "",
      created_by: params.userId,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create organisation.");
  }

  await params.supabase
    .from("profiles")
    .update({ default_organisation_id: data.id })
    .eq("id", params.userId);

  await recordAuditLog(params.supabase, {
    organisationId: data.id,
    actorUserId: params.userId,
    eventType: "organisation.created",
    resourceType: "organisations",
    resourceId: data.id,
    details: { name: data.name, slug: data.slug },
  });

  await recordActivityLog(params.supabase, {
    organisationId: data.id,
    actorUserId: params.userId,
    entityType: "organisation",
    entityId: data.id,
    action: "created",
    summary: `Created workspace "${data.name}"`,
  });

  return data as Organisation;
}

export async function switchDefaultOrganisation(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string
): Promise<void> {
  const { data: membership } = await supabase
    .from("organisation_members")
    .select("id")
    .eq("organisation_id", organisationId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (!membership) {
    throw new ForbiddenError("Cannot switch to an organisation you do not belong to.");
  }

  const { error } = await supabase
    .from("profiles")
    .update({ default_organisation_id: organisationId })
    .eq("id", userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateOrganisationSettings(
  ctx: WorkspaceContext,
  input: {
    name: string;
    description: string;
    monthly_ai_token_limit: number;
    monthly_ai_budget_usd: number;
  }
): Promise<Organisation> {
  const { data, error } = await ctx.supabase
    .from("organisations")
    .update({
      name: input.name,
      description: input.description,
      monthly_ai_token_limit: input.monthly_ai_token_limit,
      monthly_ai_budget_usd: input.monthly_ai_budget_usd,
    })
    .eq("id", ctx.organisation.id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to update organisation settings.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "organisation.settings_updated",
    resourceType: "organisations",
    resourceId: ctx.organisation.id,
    details: {
      monthly_ai_token_limit: input.monthly_ai_token_limit,
      monthly_ai_budget_usd: input.monthly_ai_budget_usd,
    },
  });

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    entityType: "organisation",
    entityId: ctx.organisation.id,
    action: "settings_updated",
    summary: `Updated organisation settings & AI quotas`,
  });

  return data as Organisation;
}

export async function updateOrganisationTheme(
  ctx: WorkspaceContext,
  tokens: ThemeTokenValues
): Promise<ThemeTokenValues> {
  const { data, error } = await ctx.supabase
    .from("theme_settings")
    .upsert(
      {
        organisation_id: ctx.organisation.id,
        ...tokens,
        updated_by: ctx.user.id,
      },
      { onConflict: "organisation_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to save theme settings.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "theme.updated",
    resourceType: "theme_settings",
    resourceId: data.id,
    details: { ...tokens },
  });

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    entityType: "theme",
    entityId: data.id,
    action: "updated",
    summary: "Updated organisation appearance theme palette",
  });

  return mergeThemeWithDefaults(data);
}

export async function listOrganisationProjects(
  ctx: WorkspaceContext
): Promise<Project[]> {
  const { data, error } = await ctx.supabase
    .from("projects")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Project[];
}

export async function createProject(
  ctx: WorkspaceContext,
  input: {
    name: string;
    slug?: string;
    description: string;
    status: "active" | "paused" | "completed" | "archived";
    visibility: "organisation" | "restricted";
  }
): Promise<Project> {
  const baseSlug = input.slug ? generateSlug(input.slug) : generateSlug(input.name);
  const { data: existingRows } = await ctx.supabase
    .from("projects")
    .select("slug")
    .eq("organisation_id", ctx.organisation.id)
    .ilike("slug", `${baseSlug}%`);

  const slug = makeUniqueSlug(
    baseSlug,
    (existingRows ?? []).map((r) => r.slug)
  );

  const { data, error } = await ctx.supabase
    .from("projects")
    .insert({
      organisation_id: ctx.organisation.id,
      name: input.name,
      slug,
      description: input.description,
      status: input.status,
      visibility: input.visibility,
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create project.");
  }

  // Ensure creator is added as project lead (useful for restricted projects)
  await ctx.supabase.from("project_members").upsert(
    {
      organisation_id: ctx.organisation.id,
      project_id: data.id,
      user_id: ctx.user.id,
      project_role: "lead",
    },
    { onConflict: "project_id,user_id" }
  );

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    projectId: data.id,
    actorUserId: ctx.user.id,
    entityType: "project",
    entityId: data.id,
    action: "created",
    summary: `Created project "${data.name}" (${data.visibility})`,
  });

  return data as Project;
}

export async function updateProject(
  ctx: WorkspaceContext,
  projectId: string,
  input: {
    name?: string;
    description?: string;
    status?: "active" | "paused" | "completed" | "archived";
    visibility?: "organisation" | "restricted";
  }
): Promise<Project> {
  const { data, error } = await ctx.supabase
    .from("projects")
    .update(input)
    .eq("id", projectId)
    .eq("organisation_id", ctx.organisation.id)
    .select("*")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new NotFoundError("Project not found.");

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    projectId: data.id,
    actorUserId: ctx.user.id,
    entityType: "project",
    entityId: data.id,
    action: "updated",
    summary: `Updated project "${data.name}"`,
  });

  return data as Project;
}

export async function listProjectMembers(
  ctx: WorkspaceContext,
  projectId: string
): Promise<ProjectMember[]> {
  const { data, error } = await ctx.supabase
    .from("project_members")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .eq("project_id", projectId);

  if (error) throw new Error(error.message);

  const userIds = (data ?? []).map((m) => m.user_id);
  const profilesMap = new Map<
    string,
    { id: string; email: string; full_name: string }
  >();
  if (userIds.length > 0) {
    const { data: profiles } = await ctx.supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);
    for (const p of profiles ?? []) {
      profilesMap.set(p.id, p);
    }
  }

  return (data ?? []).map((m) => ({
    ...m,
    profile: profilesMap.get(m.user_id),
  })) as ProjectMember[];
}

export async function assignProjectMember(
  ctx: WorkspaceContext,
  projectId: string,
  input: { user_id: string; project_role: "lead" | "contributor" | "viewer" }
): Promise<void> {
  // Confirm target user belongs to the organisation
  const { data: orgMember } = await ctx.supabase
    .from("organisation_members")
    .select("id")
    .eq("organisation_id", ctx.organisation.id)
    .eq("user_id", input.user_id)
    .eq("status", "active")
    .maybeSingle();

  if (!orgMember) {
    throw new ForbiddenError(
      "User must be an active member of this organisation before assignment."
    );
  }

  const { error } = await ctx.supabase.from("project_members").upsert(
    {
      organisation_id: ctx.organisation.id,
      project_id: projectId,
      user_id: input.user_id,
      project_role: input.project_role,
    },
    { onConflict: "project_id,user_id" }
  );

  if (error) throw new Error(error.message);

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "project.member_assigned",
    resourceType: "project_members",
    resourceId: projectId,
    details: input,
  });
}

export async function listOrganisationMembersAndRoles(ctx: WorkspaceContext): Promise<{
  members: OrganisationMember[];
  roles: Role[];
  invitations: OrganisationInvitation[];
}> {
  const [membersRes, rolesRes, invRes] = await Promise.all([
    ctx.supabase
      .from("organisation_members")
      .select("*, role:roles(*)")
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: true }),
    ctx.supabase
      .from("roles")
      .select("*")
      .eq("organisation_id", ctx.organisation.id)
      .order("is_system", { ascending: false })
      .order("name", { ascending: true }),
    ctx.supabase
      .from("organisation_invitations")
      .select("*, role:roles(id, key, name)")
      .eq("organisation_id", ctx.organisation.id)
      .order("created_at", { ascending: false }),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (rolesRes.error) throw new Error(rolesRes.error.message);

  const memberRows = membersRes.data ?? [];
  const userIds = memberRows.map((m) => m.user_id);
  const profilesMap = new Map<
    string,
    { id: string; email: string; full_name: string; avatar_url: string | null }
  >();

  if (userIds.length > 0) {
    const { data: profiles } = await ctx.supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .in("id", userIds);

    for (const p of profiles ?? []) {
      profilesMap.set(p.id, p);
    }
  }

  const members: OrganisationMember[] = memberRows.map((row) => {
    const role = (Array.isArray(row.role) ? row.role[0] : row.role) as Role;
    return {
      ...row,
      role,
      profile: profilesMap.get(row.user_id),
    } as OrganisationMember;
  });

  const invitations: OrganisationInvitation[] = (invRes.data ?? []).map((inv) => ({
    ...inv,
    role: Array.isArray(inv.role) ? inv.role[0] : inv.role,
  })) as OrganisationInvitation[];

  return {
    members,
    roles: (rolesRes.data ?? []) as Role[],
    invitations,
  };
}

export async function createOrganisationInvitation(
  ctx: WorkspaceContext,
  input: { email: string; role_id: string }
): Promise<{ invitation: OrganisationInvitation; inviteToken: string }> {
  // Verify role belongs to this organisation
  const { data: role } = await ctx.supabase
    .from("roles")
    .select("id, key, name")
    .eq("id", input.role_id)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (!role) {
    throw new NotFoundError("Selected role does not belong to this organisation.");
  }

  const rawToken = generateSecureToken(24);
  const tokenHash = sha256Hex(rawToken);

  const { data, error } = await ctx.supabase
    .from("organisation_invitations")
    .insert({
      organisation_id: ctx.organisation.id,
      email: input.email.toLowerCase(),
      role_id: input.role_id,
      token_hash: tokenHash,
      invited_by: ctx.user.id,
    })
    .select("*, role:roles(id, key, name)")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create invitation.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "member.invitation_created",
    resourceType: "organisation_invitations",
    resourceId: data.id,
    details: { email: input.email.toLowerCase(), role_key: role.key },
  });

  await recordActivityLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    entityType: "invitation",
    entityId: data.id,
    action: "invited",
    summary: `Invited ${input.email.toLowerCase()} as ${role.name}`,
  });

  return {
    invitation: {
      ...data,
      role: Array.isArray(data.role) ? data.role[0] : data.role,
    } as OrganisationInvitation,
    inviteToken: rawToken,
  };
}

export async function revokeOrganisationInvitation(
  ctx: WorkspaceContext,
  invitationId: string
): Promise<void> {
  const { error } = await ctx.supabase
    .from("organisation_invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId)
    .eq("organisation_id", ctx.organisation.id);

  if (error) throw new Error(error.message);

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "member.invitation_revoked",
    resourceType: "organisation_invitations",
    resourceId: invitationId,
  });
}

export async function updateOrganisationMember(
  ctx: WorkspaceContext,
  input: {
    member_id: string;
    role_id?: string;
    status?: "active" | "suspended";
  }
): Promise<void> {
  const { data: targetMember } = await ctx.supabase
    .from("organisation_members")
    .select("id, user_id, role:roles(key)")
    .eq("id", input.member_id)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (!targetMember) {
    throw new NotFoundError("Organisation member not found.");
  }

  const currentRole = Array.isArray(targetMember.role)
    ? targetMember.role[0]
    : targetMember.role;

  if (currentRole?.key === "owner" && targetMember.user_id === ctx.user.id) {
    throw new ForbiddenError("You cannot downgrade or suspend your own owner membership.");
  }

  if (input.role_id) {
    const { data: role } = await ctx.supabase
      .from("roles")
      .select("id")
      .eq("id", input.role_id)
      .eq("organisation_id", ctx.organisation.id)
      .maybeSingle();

    if (!role) {
      throw new NotFoundError("Target role does not belong to this organisation.");
    }
  }

  const updatePayload: Record<string, unknown> = {};
  if (input.role_id) updatePayload.role_id = input.role_id;
  if (input.status) updatePayload.status = input.status;

  const { error } = await ctx.supabase
    .from("organisation_members")
    .update(updatePayload)
    .eq("id", input.member_id)
    .eq("organisation_id", ctx.organisation.id);

  if (error) throw new Error(error.message);

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "member.updated",
    resourceType: "organisation_members",
    resourceId: input.member_id,
    details: updatePayload,
  });
}

export async function createCustomRole(
  ctx: WorkspaceContext,
  input: {
    name: string;
    key: string;
    description: string;
    permissions: string[];
  }
): Promise<Role> {
  const { data, error } = await ctx.supabase
    .from("roles")
    .insert({
      organisation_id: ctx.organisation.id,
      name: input.name,
      key: input.key,
      description: input.description,
      permissions: input.permissions,
      is_system: false,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create role.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "role.created",
    resourceType: "roles",
    resourceId: data.id,
    details: { key: input.key, permissions: input.permissions },
  });

  return data as Role;
}

export async function updateCustomRole(
  ctx: WorkspaceContext,
  input: {
    role_id: string;
    name?: string;
    description?: string;
    permissions?: string[];
  }
): Promise<Role> {
  const { data: existing } = await ctx.supabase
    .from("roles")
    .select("*")
    .eq("id", input.role_id)
    .eq("organisation_id", ctx.organisation.id)
    .maybeSingle();

  if (!existing) {
    throw new NotFoundError("Role not found.");
  }
  if (existing.key === "owner") {
    throw new ForbiddenError("The system Owner role cannot be modified.");
  }

  const updatePayload: Record<string, unknown> = {};
  if (input.name !== undefined) updatePayload.name = input.name;
  if (input.description !== undefined) updatePayload.description = input.description;
  if (input.permissions !== undefined) updatePayload.permissions = input.permissions;

  const { data, error } = await ctx.supabase
    .from("roles")
    .update(updatePayload)
    .eq("id", input.role_id)
    .eq("organisation_id", ctx.organisation.id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to update role.");
  }

  await recordAuditLog(ctx.supabase, {
    organisationId: ctx.organisation.id,
    actorUserId: ctx.user.id,
    eventType: "role.updated",
    resourceType: "roles",
    resourceId: data.id,
    details: updatePayload,
  });

  return data as Role;
}

export async function getOrganisationOverviewData(ctx: WorkspaceContext): Promise<{
  projects: Project[];
  membersCount: number;
  integrations: OrganisationIntegration[];
  recentActivity: ActivityLog[];
  monthlyUsage: { totalTokens: number; totalCostUsd: number };
}> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [projectsRes, membersCountRes, integrationsRes, activityRes, usageRes] =
    await Promise.all([
      ctx.supabase
        .from("projects")
        .select("*")
        .eq("organisation_id", ctx.organisation.id)
        .order("created_at", { ascending: false }),
      ctx.supabase
        .from("organisation_members")
        .select("id", { count: "exact", head: true })
        .eq("organisation_id", ctx.organisation.id)
        .eq("status", "active"),
      ctx.supabase
        .from("organisation_integrations")
        .select("*")
        .eq("organisation_id", ctx.organisation.id)
        .order("provider", { ascending: true }),
      ctx.supabase
        .from("activity_logs")
        .select("*")
        .eq("organisation_id", ctx.organisation.id)
        .order("created_at", { ascending: false })
        .limit(12),
      ctx.supabase
        .from("ai_usage_records")
        .select("total_tokens, estimated_cost_usd")
        .eq("organisation_id", ctx.organisation.id)
        .gte("created_at", monthStart.toISOString()),
    ]);

  let totalTokens = 0;
  let totalCostUsd = 0;
  for (const row of usageRes.data ?? []) {
    totalTokens += Number(row.total_tokens ?? 0);
    totalCostUsd += Number(row.estimated_cost_usd ?? 0);
  }

  return {
    projects: (projectsRes.data ?? []) as Project[],
    membersCount: membersCountRes.count ?? 0,
    integrations: (integrationsRes.data ?? []) as OrganisationIntegration[],
    recentActivity: (activityRes.data ?? []) as ActivityLog[],
    monthlyUsage: { totalTokens, totalCostUsd },
  };
}

export async function listOrganisationAuditLogs(
  ctx: WorkspaceContext,
  limit = 50
): Promise<AuditLog[]> {
  const { data, error } = await ctx.supabase
    .from("audit_logs")
    .select("*")
    .eq("organisation_id", ctx.organisation.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as AuditLog[];
}
