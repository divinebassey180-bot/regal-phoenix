import type { Permission, Project, ProjectVisibility } from "@/types/platform";

export function hasPermission(
  roleKey: string,
  rolePermissions: readonly string[],
  required: Permission
): boolean {
  if (roleKey === "owner" || rolePermissions.includes("*")) {
    return true;
  }
  return rolePermissions.includes(required);
}

export function canUserAccessProject(params: {
  visibility: ProjectVisibility;
  roleKey: string;
  rolePermissions: readonly string[];
  isExplicitProjectMember: boolean;
}): boolean {
  if (params.visibility === "organisation") {
    return true;
  }
  if (
    params.roleKey === "owner" ||
    params.roleKey === "admin" ||
    params.rolePermissions.includes("*") ||
    params.rolePermissions.includes("projects.manage")
  ) {
    return true;
  }
  return params.isExplicitProjectMember;
}

export function filterAccessibleProjects<
  T extends Pick<Project, "id" | "visibility">,
>(
  projects: T[],
  roleKey: string,
  rolePermissions: readonly string[],
  memberProjectIds: Set<string>
): T[] {
  return projects.filter((project) =>
    canUserAccessProject({
      visibility: project.visibility,
      roleKey,
      rolePermissions,
      isExplicitProjectMember: memberProjectIds.has(project.id),
    })
  );
}
