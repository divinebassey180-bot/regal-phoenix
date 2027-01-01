"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderPlus,
  Lock,
  Search,
  Settings2,
  Users,
  X,
} from "lucide-react";
import type {
  OrganisationMember,
  Project,
  ProjectMember,
  ProjectStatus,
  ProjectVisibility,
} from "@/types/platform";

export function ProjectsClient({
  orgSlug,
  initialProjects,
  members,
  canCreate,
  canManage,
}: {
  orgSlug: string;
  initialProjects: Project[];
  members: OrganisationMember[];
  canCreate: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] =
    useState<ProjectVisibility>("organisation");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignRole, setAssignRole] = useState<
    "lead" | "contributor" | "viewer"
  >("contributor");
  const [loadingMembers, setLoadingMembers] = useState(false);

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, visibility, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create project.");
        setSubmitting(false);
        return;
      }
      setProjects((prev) => [json.project, ...prev]);
      setCreateOpen(false);
      setName("");
      setDescription("");
      setSubmitting(false);
      router.refresh();
    } catch {
      setError("Network error while creating project.");
      setSubmitting(false);
    }
  }

  async function handleStatusChange(
    project: Project,
    nextStatus: ProjectStatus
  ) {
    const res = await fetch(
      `/api/workspace/${orgSlug}/projects/${project.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      }
    );
    const json = await res.json();
    if (res.ok && json.project) {
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? json.project : p))
      );
      router.refresh();
    }
  }

  async function handleVisibilityToggle(project: Project) {
    const nextVis: ProjectVisibility =
      project.visibility === "organisation" ? "restricted" : "organisation";
    const res = await fetch(
      `/api/workspace/${orgSlug}/projects/${project.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVis }),
      }
    );
    const json = await res.json();
    if (res.ok && json.project) {
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? json.project : p))
      );
      router.refresh();
    }
  }

  async function openProjectAccessModal(project: Project) {
    setSelectedProject(project);
    setLoadingMembers(true);
    setAssignUserId(members[0]?.user_id ?? "");
    const res = await fetch(
      `/api/workspace/${orgSlug}/projects/${project.id}`
    );
    const json = await res.json();
    if (res.ok) {
      setProjectMembers(json.members ?? []);
    }
    setLoadingMembers(false);
  }

  async function handleAssignMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject || !assignUserId) return;
    const res = await fetch(
      `/api/workspace/${orgSlug}/projects/${selectedProject.id}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: assignUserId,
          project_role: assignRole,
        }),
      }
    );
    if (res.ok) {
      await openProjectAccessModal(selectedProject);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Tenant Projects
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
            Project Management
          </h1>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
            Scope knowledge bases, leads, campaigns, and grant applications to
            specific projects and access controls.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase transition-colors hover:bg-[var(--deep-antique-gold)] sm:w-auto"
          >
            <FolderPlus className="h-4 w-4" />
            New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-ivory)]/60" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or description..."
            className="min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/30 py-2.5 pr-4 pl-10 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter projects by status"
          className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/30 px-4 py-2.5 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-10 text-center">
          <p className="text-sm font-medium text-[var(--ivory)]">
            No matching projects found
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/70">
            Create a project or adjust your search filters.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((project) => (
            <div
              key={project.id}
              className="flex flex-col justify-between border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold text-[var(--ivory)]">
                      {project.name}
                    </h2>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--antique-gold)]">
                      /{project.slug}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {project.visibility === "restricted" && (
                      <span className="inline-flex items-center gap-1 border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                        <Lock className="h-2.5 w-2.5" />
                        Restricted
                      </span>
                    )}
                    <span className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--muted-ivory)] uppercase">
                      {project.status}
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[var(--muted-ivory)]/80">
                  {project.description || "No project description."}
                </p>
              </div>

              {canManage && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--charcoal)] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={project.status}
                      onChange={(e) =>
                        handleStatusChange(
                          project,
                          e.target.value as ProjectStatus
                        )
                      }
                      aria-label={`Change status for ${project.name}`}
                      className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-2 text-[11px] text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="completed">Completed</option>
                      <option value="archived">Archived</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handleVisibilityToggle(project)}
                      className="inline-flex min-h-[44px] items-center gap-1 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--muted-ivory)] hover:border-[var(--antique-gold)]/50 hover:text-[var(--ivory)]"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      {project.visibility === "organisation"
                        ? "Make Restricted"
                        : "Make Org-Wide"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openProjectAccessModal(project)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-3.5 py-2 text-[11px] text-[var(--champagne)] hover:bg-[var(--antique-gold)] hover:text-[var(--obsidian)]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Access
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2 className="font-display text-base font-medium text-[var(--ivory)]">
                Create Project
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create project modal"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleCreateProject} className="mt-5 space-y-4">
              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Y Combinator S27 Application"
                  className="mt-2 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2.5 text-sm text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
                />
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3.5 py-2.5 text-sm text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                    Visibility
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) =>
                      setVisibility(e.target.value as ProjectVisibility)
                    }
                    className="mt-2 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2.5 text-xs text-[var(--ivory)]"
                  >
                    <option value="organisation">Organisation-wide</option>
                    <option value="restricted">Restricted Members</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                    Initial Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="mt-2 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2.5 text-xs text-[var(--ivory)]"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-xs text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Project Access Modal */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <div>
                <p className="text-[10px] tracking-[0.18em] text-[var(--antique-gold)] uppercase">
                  Project Access Control
                </p>
                <h2 className="font-display text-base font-medium text-[var(--ivory)]">
                  {selectedProject.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label="Close project access modal"
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleAssignMember}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <select
                value={assignUserId}
                onChange={(e) => setAssignUserId(e.target.value)}
                className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
              >
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile?.email || m.user_id} ({m.role?.name})
                  </option>
                ))}
              </select>
              <select
                value={assignRole}
                onChange={(e) =>
                  setAssignRole(
                    e.target.value as "lead" | "contributor" | "viewer"
                  )
                }
                className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--charcoal)]/35 px-3 py-2 text-xs text-[var(--ivory)]"
              >
                <option value="lead">Lead</option>
                <option value="contributor">Contributor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase"
              >
                Assign
              </button>
            </form>

            <div className="mt-5 border-t border-[var(--charcoal)] pt-4">
              {loadingMembers ? (
                <p className="text-xs text-[var(--muted-ivory)]">
                  Loading assigned project members...
                </p>
              ) : projectMembers.length === 0 ? (
                <p className="text-xs text-[var(--muted-ivory)]/70">
                  No explicit project members assigned yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--charcoal)]">
                  {projectMembers.map((pm) => (
                    <li
                      key={pm.id}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <span className="text-[var(--ivory)]">
                        {pm.profile?.email ?? pm.user_id}
                      </span>
                      <span className="border border-[var(--charcoal)] px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                        {pm.project_role}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
