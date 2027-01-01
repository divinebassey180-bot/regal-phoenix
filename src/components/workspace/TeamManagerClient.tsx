"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Plus, Shield, Trash2, UserPlus } from "lucide-react";
import {
  ALL_PERMISSIONS,
  type OrganisationInvitation,
  type OrganisationMember,
  type Permission,
  type Role,
} from "@/types/platform";

export function TeamManagerClient({
  orgSlug,
  currentUserId,
  initialMembers,
  initialRoles,
  initialInvitations,
  canManageMembers,
  canManageRoles,
}: {
  orgSlug: string;
  currentUserId: string;
  initialMembers: OrganisationMember[];
  initialRoles: Role[];
  initialInvitations: OrganisationInvitation[];
  canManageMembers: boolean;
  canManageRoles: boolean;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<OrganisationMember[]>(initialMembers);
  const [roles, setRoles] = useState<Role[]>(initialRoles);
  const [invitations, setInvitations] =
    useState<OrganisationInvitation[]>(initialInvitations);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState(
    initialRoles.find((r) => r.key === "operator")?.id ??
      initialRoles[0]?.id ??
      ""
  );
  const [inviting, setInviting] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const [roleName, setRoleName] = useState("");
  const [roleKey, setRoleKey] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>([
    "reports.view",
  ]);
  const [creatingRole, setCreatingRole] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setGeneratedInviteUrl(null);
    setInviting(true);

    try {
      const res = await fetch(`/api/workspace/${orgSlug}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role_id: inviteRoleId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create invitation.");
        setInviting(false);
        return;
      }
      setInvitations((prev) => [json.invitation, ...prev]);
      setGeneratedInviteUrl(json.inviteUrl);
      setInviteEmail("");
      setStatus("Invitation created. Share the secure invite link below.");
      setInviting(false);
      router.refresh();
    } catch {
      setError("Network error while creating invitation.");
      setInviting(false);
    }
  }

  async function handleRevokeInvite(invitationId: string) {
    setError(null);
    const res = await fetch(`/api/workspace/${orgSlug}/invitations`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invitation_id: invitationId }),
    });
    if (res.ok) {
      setInvitations((prev) =>
        prev.map((inv) =>
          inv.id === invitationId ? { ...inv, status: "revoked" } : inv
        )
      );
      router.refresh();
    }
  }

  async function handleMemberRoleChange(memberId: string, roleId: string) {
    setError(null);
    const res = await fetch(`/api/workspace/${orgSlug}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: memberId, role_id: roleId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to update member role.");
      return;
    }
    const nextRole = roles.find((r) => r.id === roleId);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId ? { ...m, role_id: roleId, role: nextRole } : m
      )
    );
    setStatus("Member role updated.");
    router.refresh();
  }

  async function handleMemberStatusToggle(
    memberId: string,
    nextStatus: "active" | "suspended"
  ) {
    setError(null);
    const res = await fetch(`/api/workspace/${orgSlug}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: memberId, status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to update member status.");
      return;
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, status: nextStatus } : m))
    );
    router.refresh();
  }

  function togglePerm(perm: Permission) {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setCreatingRole(true);
    try {
      const res = await fetch(`/api/workspace/${orgSlug}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: roleName,
          key: roleKey,
          description: roleDesc,
          permissions: selectedPerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to create role.");
        setCreatingRole(false);
        return;
      }
      setRoles((prev) => [...prev, json.role]);
      setRoleName("");
      setRoleKey("");
      setRoleDesc("");
      setStatus(`Role "${json.role.name}" created.`);
      setCreatingRole(false);
      router.refresh();
    } catch {
      setError("Network error while creating role.");
      setCreatingRole(false);
    }
  }

  async function copyInviteUrl() {
    if (!generatedInviteUrl) return;
    await navigator.clipboard.writeText(generatedInviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--charcoal)] pb-5">
        <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
          Access Governance
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
          Team Members, Invitations &amp; Roles
        </h1>
        <p className="mt-1 text-xs text-[var(--muted-ivory)]/75">
          Invite collaborators, manage organisation membership, and define
          role-based permissions.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}
      {status && (
        <div
          role="status"
          className="border border-[var(--antique-gold)]/50 bg-[var(--antique-gold)]/10 px-4 py-3 text-xs text-[var(--champagne)]"
        >
          {status}
        </div>
      )}

      {/* Invite Form */}
      {canManageMembers && (
        <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-4 sm:p-6">
          <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
            <UserPlus className="h-3.5 w-3.5" />
            Invite Team Member
          </h2>
          <form
            onSubmit={handleInvite}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="min-h-[44px] flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)]"
            />
            <select
              value={inviteRoleId}
              onChange={(e) => setInviteRoleId(e.target.value)}
              className="min-h-[44px] border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={inviting}
              className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
            >
              {inviting ? "Creating..." : "Generate Invite"}
            </button>
          </form>

          {generatedInviteUrl && (
            <div className="mt-4 flex flex-col justify-between gap-2 border border-[var(--antique-gold)]/40 bg-[var(--obsidian)] p-3 sm:flex-row sm:items-center">
              <code className="truncate text-[11px] text-[var(--champagne)]">
                {generatedInviteUrl}
              </code>
              <button
                type="button"
                onClick={copyInviteUrl}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 border border-[var(--charcoal)] px-3 py-2 text-[11px] text-[var(--ivory)] hover:border-[var(--antique-gold)]"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-[var(--antique-gold)]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copied ? "Copied" : "Copy Link"}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Active Members */}
      <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
        <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
          Organisation Members ({members.length})
        </h2>

        {/* Mobile Member Cards */}
        <div className="mt-4 space-y-3 md:hidden">
          {members.map((member) => {
            const isSelf = member.user_id === currentUserId;
            const isOwner = member.role?.key === "owner";
            return (
              <article
                key={member.id}
                className="space-y-3 border border-[var(--charcoal)] bg-[var(--obsidian)]/80 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--ivory)]">
                      {member.profile?.full_name ||
                        member.profile?.email ||
                        member.user_id}
                      {isSelf && (
                        <span className="ml-1.5 text-[10px] text-[var(--antique-gold)]">
                          (You)
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-[var(--muted-ivory)]/65">
                      {member.profile?.email}
                    </p>
                  </div>
                  <span className="shrink-0 border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-2 py-0.5 text-[10px] uppercase">
                    {member.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManageMembers && !(isOwner && isSelf) ? (
                    <select
                      value={member.role_id}
                      onChange={(e) =>
                        handleMemberRoleChange(member.id, e.target.value)
                      }
                      aria-label={`Role for ${member.profile?.email ?? member.user_id}`}
                      className="min-h-[44px] min-w-0 flex-1 border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2.5 py-1 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                      {member.role?.name ?? "Member"}
                    </span>
                  )}

                  {canManageMembers && !(isOwner && isSelf) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleMemberStatusToggle(
                          member.id,
                          member.status === "active" ? "suspended" : "active"
                        )
                      }
                      className="min-h-[44px] border border-[var(--charcoal)] px-3.5 py-2 text-xs text-[var(--muted-ivory)] hover:border-[var(--antique-gold)]"
                    >
                      {member.status === "active" ? "Suspend" : "Restore"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Desktop Member Table */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--charcoal)] text-[10px] tracking-[0.14em] text-[var(--muted-ivory)]/70 uppercase">
                <th className="py-2.5 pr-4">Member</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Status</th>
                {canManageMembers && <th className="py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--charcoal)]">
              {members.map((member) => {
                const isSelf = member.user_id === currentUserId;
                const isOwner = member.role?.key === "owner";
                return (
                  <tr key={member.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[var(--ivory)]">
                        {member.profile?.full_name ||
                          member.profile?.email ||
                          member.user_id}
                        {isSelf && (
                          <span className="ml-2 text-[10px] text-[var(--antique-gold)]">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[var(--muted-ivory)]/65">
                        {member.profile?.email}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      {canManageMembers && !(isOwner && isSelf) ? (
                        <select
                          value={member.role_id}
                          onChange={(e) =>
                            handleMemberRoleChange(member.id, e.target.value)
                          }
                          aria-label={`Role for ${member.profile?.email ?? member.user_id}`}
                          className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-1 text-xs text-[var(--ivory)]"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2 py-0.5 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                          {member.role?.name ?? "Member"}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-2 py-0.5 text-[10px] uppercase">
                        {member.status}
                      </span>
                    </td>
                    {canManageMembers && (
                      <td className="py-3 text-right">
                        {!(isOwner && isSelf) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleMemberStatusToggle(
                                member.id,
                                member.status === "active"
                                  ? "suspended"
                                  : "active"
                              )
                            }
                            className="border border-[var(--charcoal)] px-2.5 py-1 text-[11px] text-[var(--muted-ivory)] hover:border-[var(--antique-gold)]"
                          >
                            {member.status === "active" ? "Suspend" : "Restore"}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-4 sm:p-6">
          <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
            Invitations ({invitations.length})
          </h2>
          <ul className="mt-4 divide-y divide-[var(--charcoal)]">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--ivory)]">
                    {inv.email}
                  </p>
                  <p className="text-[11px] text-[var(--muted-ivory)]/65">
                    Role: {inv.role?.name ?? "Member"} · Status: {inv.status}
                  </p>
                </div>
                {canManageMembers && inv.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handleRevokeInvite(inv.id)}
                    className="inline-flex min-h-[44px] items-center gap-1 border border-red-500/40 px-3 py-2 text-[11px] text-red-200 hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Roles & Permissions */}
      <section className="border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-6">
        <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
          <Shield className="h-3.5 w-3.5" />
          Organisation Roles &amp; Permissions
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roles.map((r) => (
            <div
              key={r.id}
              className="border border-[var(--charcoal)] bg-[var(--obsidian)] p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--ivory)]">
                  {r.name}
                </p>
                <span className="text-[10px] tracking-[0.12em] text-[var(--antique-gold)] uppercase">
                  {r.is_system ? "System" : "Custom"}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--muted-ivory)]/70">
                {r.description || r.key}
              </p>
              <div className="mt-3 flex flex-wrap gap-1">
                {r.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-1.5 py-0.5 font-mono text-[10px] text-[var(--champagne)]"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {canManageRoles && (
          <form
            onSubmit={handleCreateRole}
            className="mt-6 space-y-4 border-t border-[var(--charcoal)] pt-6"
          >
            <h3 className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-[var(--champagne)] uppercase">
              <Plus className="h-3.5 w-3.5" />
              Create Custom Role
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="Role Name (e.g. Grant Analyst)"
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
              />
              <input
                type="text"
                required
                pattern="^[a-z0-9_]+$"
                value={roleKey}
                onChange={(e) => setRoleKey(e.target.value.toLowerCase())}
                placeholder="role_key (e.g. grant_analyst)"
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 font-mono text-xs text-[var(--ivory)]"
              />
              <input
                type="text"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="Short description"
                className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3 py-2 text-xs text-[var(--ivory)]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {ALL_PERMISSIONS.map((perm) => {
                const checked = selectedPerms.includes(perm);
                return (
                  <button
                    key={perm}
                    type="button"
                    onClick={() => togglePerm(perm)}
                    className={`border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      checked
                        ? "border-[var(--antique-gold)] bg-[var(--antique-gold)]/20 text-[var(--champagne)]"
                        : "border-[var(--charcoal)] bg-[var(--obsidian)] text-[var(--muted-ivory)]/70"
                    }`}
                  >
                    {perm}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={creatingRole}
              className="border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold text-[var(--obsidian)] uppercase disabled:opacity-50"
            >
              {creatingRole ? "Creating..." : "Create Custom Role"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
