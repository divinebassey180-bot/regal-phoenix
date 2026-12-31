import type { SupabaseClient } from "@supabase/supabase-js";

export async function recordActivityLog(
  supabase: SupabaseClient,
  params: {
    organisationId: string;
    projectId?: string | null;
    actorUserId: string;
    entityType: string;
    entityId?: string | null;
    action: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await supabase.from("activity_logs").insert({
    organisation_id: params.organisationId,
    project_id: params.projectId ?? null,
    actor_user_id: params.actorUserId,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    action: params.action,
    summary: params.summary,
    metadata: params.metadata ?? {},
  });

  if (error) {
    console.error("Failed to record activity log:", error.message);
  }
}

export async function recordAuditLog(
  supabase: SupabaseClient,
  params: {
    organisationId?: string | null;
    actorUserId: string;
    eventType: string;
    resourceType: string;
    resourceId?: string | null;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    organisation_id: params.organisationId ?? null,
    actor_user_id: params.actorUserId,
    event_type: params.eventType,
    resource_type: params.resourceType,
    resource_id: params.resourceId ?? null,
    details: params.details ?? {},
  });

  if (error) {
    console.error("Failed to record audit log:", error.message);
  }
}
