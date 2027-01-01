import { describe, expect, it } from "@/test-utils/test-runner";
import {
  canUserAccessProject,
  filterAccessibleProjects,
  hasPermission,
} from "../security/rbac";

describe("RBAC permissions", () => {
  it("grants everything to owner or wildcard roles", () => {
    expect(hasPermission("owner", [], "theme.manage")).toBe(true);
    expect(hasPermission("custom", ["*"], "audit.view")).toBe(true);
  });

  it("checks explicit permission membership for operator/reviewer roles", () => {
    const operatorPerms = ["projects.create", "documents.manage", "leads.manage"];
    expect(hasPermission("operator", operatorPerms, "documents.manage")).toBe(
      true
    );
    expect(hasPermission("operator", operatorPerms, "members.manage")).toBe(
      false
    );
  });
});

describe("Project-level isolation", () => {
  it("allows organisation-wide projects to all org members", () => {
    expect(
      canUserAccessProject({
        visibility: "organisation",
        roleKey: "viewer",
        rolePermissions: ["reports.view"],
        isExplicitProjectMember: false,
      })
    ).toBe(true);
  });

  it("blocks non-members from restricted projects while allowing explicit members and admins", () => {
    expect(
      canUserAccessProject({
        visibility: "restricted",
        roleKey: "operator",
        rolePermissions: ["documents.manage"],
        isExplicitProjectMember: false,
      })
    ).toBe(false);

    expect(
      canUserAccessProject({
        visibility: "restricted",
        roleKey: "operator",
        rolePermissions: ["documents.manage"],
        isExplicitProjectMember: true,
      })
    ).toBe(true);

    expect(
      canUserAccessProject({
        visibility: "restricted",
        roleKey: "admin",
        rolePermissions: ["projects.manage"],
        isExplicitProjectMember: false,
      })
    ).toBe(true);
  });

  it("filters restricted projects properly", () => {
    const projects = [
      { id: "p1", visibility: "organisation" as const },
      { id: "p2", visibility: "restricted" as const },
      { id: "p3", visibility: "restricted" as const },
    ];
    const visible = filterAccessibleProjects(
      projects,
      "operator",
      ["documents.manage"],
      new Set(["p2"])
    );
    expect(visible.map((p) => p.id)).toEqual(["p1", "p2"]);
  });
});
