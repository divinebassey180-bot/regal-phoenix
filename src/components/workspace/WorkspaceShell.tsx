"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  ChevronDown,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Palette,
  PenTool,
  Plus,
  Settings,
  Shield,
  Target,
  Users,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  Organisation,
  Role,
  UserOrganisationSummary,
} from "@/types/platform";

interface WorkspaceShellProps {
  organisation: Organisation;
  role: Role;
  organisations: UserOrganisationSummary[];
  userEmail: string;
  children: React.ReactNode;
}

export function WorkspaceShell({
  organisation,
  role,
  organisations,
  userEmail,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgDesc, setNewOrgDesc] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [createOrgError, setCreateOrgError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const base = `/workspace/${organisation.slug}`;

  const primaryNav = [
    { href: base, label: "Overview", icon: LayoutDashboard, exact: true },
    { href: `${base}/autonomous`, label: "Autonomous Ops", icon: Bot },
    { href: `${base}/projects`, label: "Projects", icon: FolderKanban },
    { href: `${base}/knowledge`, label: "Knowledge & Docs", icon: FileText },
    { href: `${base}/leads`, label: "Leads & Research", icon: Target },
    { href: `${base}/playbooks`, label: "Playbooks", icon: GitBranch },
    { href: `${base}/campaigns`, label: "Campaigns & Email", icon: Mail },
    { href: `${base}/grants`, label: "Grants & Apps", icon: Award },
    { href: `${base}/reports`, label: "Reporting", icon: BarChart3 },
  ];

  const mobileQuickNav = [
    { href: base, label: "Overview", icon: LayoutDashboard, exact: true },
    { href: `${base}/autonomous`, label: "Autonomous", icon: Bot, exact: false },
    { href: `${base}/leads`, label: "Leads", icon: Target, exact: false },
    { href: `${base}/campaigns`, label: "Campaigns", icon: Mail, exact: false },
  ];

  const settingsNav = [
    { href: `${base}/settings/team`, label: "Team & Roles", icon: Users },
    {
      href: `${base}/settings/appearance`,
      label: "Appearance",
      icon: Palette,
    },
    {
      href: `${base}/settings/writing`,
      label: "Writing Preferences",
      icon: PenTool,
    },
    {
      href: `${base}/settings/organisation`,
      label: "Organisation & Audit",
      icon: Settings,
    },
  ];

  async function handleSwitchOrg(target: UserOrganisationSummary) {
    setSwitcherOpen(false);
    setDrawerOpen(false);
    await fetch("/api/workspace/organisations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organisation_id: target.organisation.id }),
    });
    router.push(`/workspace/${target.organisation.slug}`);
    router.refresh();
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setCreateOrgError(null);
    setCreatingOrg(true);
    try {
      const res = await fetch("/api/workspace/organisations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newOrgName.trim(),
          description: newOrgDesc.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateOrgError(json.error || "Failed to create organisation.");
        setCreatingOrg(false);
        return;
      }
      setCreateOrgOpen(false);
      setNewOrgName("");
      setNewOrgDesc("");
      setCreatingOrg(false);
      router.push(`/workspace/${json.organisation.slug}`);
      router.refresh();
    } catch {
      setCreateOrgError("Network error while creating organisation.");
      setCreatingOrg(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto">
      <div>
        <div className="border-b border-[var(--antique-gold)]/20 px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-semibold tracking-[0.22em] text-[var(--champagne)] uppercase">
              LEADHUNTR X
            </span>
            <div className="flex items-center gap-2">
              <span className="border border-[var(--antique-gold)]/35 bg-[var(--antique-gold)]/10 px-2 py-0.5 text-[10px] tracking-[0.12em] text-[var(--antique-gold)] uppercase">
                {role.name}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex h-11 w-11 items-center justify-center border border-[var(--charcoal)] text-[var(--muted-ivory)] hover:border-[var(--antique-gold)] hover:text-[var(--ivory)] lg:hidden"
                aria-label="Close workspace navigation drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative mt-3">
            <button
              type="button"
              onClick={() => setSwitcherOpen((p) => !p)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[var(--charcoal)] bg-[var(--charcoal)]/60 px-3 py-2.5 text-left transition-colors hover:border-[var(--antique-gold)]/60"
              aria-expanded={switcherOpen}
              aria-label="Switch organisation"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Building2 className="h-4 w-4 shrink-0 text-[var(--antique-gold)]" />
                <span className="truncate text-xs font-semibold tracking-[0.06em] text-[var(--ivory)]">
                  {organisation.name}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted-ivory)]" />
            </button>

            {switcherOpen && (
              <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] shadow-2xl">
                <div className="max-h-64 overflow-y-auto py-1">
                  {organisations.map((item) => {
                    const isCurrent = item.organisation.id === organisation.id;
                    return (
                      <button
                        key={item.organisation.id}
                        type="button"
                        onClick={() => handleSwitchOrg(item)}
                        className={`flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-left text-xs transition-colors ${
                          isCurrent
                            ? "bg-[var(--charcoal)] text-[var(--champagne)]"
                            : "text-[var(--muted-ivory)] hover:bg-[var(--charcoal)]/60 hover:text-[var(--ivory)]"
                        }`}
                      >
                        <span className="truncate font-medium">
                          {item.organisation.name}
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] tracking-[0.1em] text-[var(--antique-gold)] uppercase">
                          {item.role.key}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-[var(--charcoal)] p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSwitcherOpen(false);
                      setDrawerOpen(false);
                      setCreateOrgOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--antique-gold)] transition-colors hover:bg-[var(--charcoal)]"
                  >
                    <Plus className="h-4 w-4" />
                    New Organisation
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-3 py-4">
          <p className="px-3 text-[11px] font-medium tracking-[0.18em] text-[var(--muted-ivory)]/60 uppercase">
            Operations
          </p>
          <nav className="mt-2 space-y-1" aria-label="Workspace operations">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-xs tracking-[0.04em] transition-colors ${
                    active
                      ? "border border-[var(--antique-gold)]/35 bg-[var(--antique-gold)]/12 font-medium text-[var(--champagne)]"
                      : "text-[var(--muted-ivory)] hover:bg-[var(--charcoal)]/50 hover:text-[var(--ivory)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--antique-gold)]" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <p className="mt-6 px-3 text-[11px] font-medium tracking-[0.18em] text-[var(--muted-ivory)]/60 uppercase">
            Settings &amp; Governance
          </p>
          <nav className="mt-2 space-y-1" aria-label="Workspace settings">
            {settingsNav.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-xs tracking-[0.04em] transition-colors ${
                    active
                      ? "border border-[var(--antique-gold)]/35 bg-[var(--antique-gold)]/12 font-medium text-[var(--champagne)]"
                      : "text-[var(--muted-ivory)] hover:bg-[var(--charcoal)]/50 hover:text-[var(--ivory)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--antique-gold)]" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="space-y-3 border-t border-[var(--charcoal)] p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted-ivory)]/75">
          <span className="flex items-center gap-1.5 truncate">
            <Shield className="h-3.5 w-3.5 shrink-0 text-[var(--antique-gold)]" />
            <span className="truncate">{userEmail}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/portfolio"
            onClick={() => setDrawerOpen(false)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--charcoal)] px-2.5 py-2 text-[11px] tracking-[0.1em] text-[var(--muted-ivory)] uppercase transition-colors hover:border-[var(--antique-gold)]/50 hover:text-[var(--ivory)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Portfolio
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--charcoal)] px-2.5 py-2 text-[11px] tracking-[0.1em] text-[var(--muted-ivory)] uppercase transition-colors hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "..." : "Sign Out"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[var(--obsidian)] text-[var(--ivory)] lg:flex">
      {/* Sticky Safe-Area Mobile Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-[var(--antique-gold)]/20 bg-[var(--obsidian)]/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--antique-gold)]/50 bg-[var(--charcoal)]/60 font-display text-xs font-semibold text-[var(--champagne)]">
            LX
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-xs font-semibold tracking-[0.12em] text-[var(--ivory)] uppercase">
              {organisation.name}
            </p>
            <p className="truncate text-[11px] text-[var(--antique-gold)] uppercase">
              LEADHUNTR X • {role.name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--charcoal)] bg-[var(--charcoal)]/40 text-[var(--ivory)] hover:border-[var(--antique-gold)]"
          aria-label="Open workspace navigation"
          aria-expanded={drawerOpen}
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Accessible Slide-Over Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 h-dvh w-full max-w-[320px] border-r border-[var(--antique-gold)]/30 bg-[var(--obsidian)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-[var(--antique-gold)]/20 bg-[var(--obsidian)] lg:block">
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-7 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Android Bottom Quick-Nav Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--antique-gold)]/20 bg-[var(--obsidian)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        {mobileQuickNav.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] transition-colors ${
                active
                  ? "text-[var(--champagne)]"
                  : "text-[var(--muted-ivory)]/75 hover:text-[var(--ivory)]"
              }`}
            >
              <span
                className={`flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                  active ? "bg-[var(--antique-gold)]/18" : ""
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active
                      ? "text-[var(--antique-gold)]"
                      : "text-[var(--muted-ivory)]/70"
                  }`}
                />
              </span>
              <span className="truncate font-medium">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] text-[var(--muted-ivory)]/75 hover:text-[var(--ivory)]"
        >
          <span className="flex items-center justify-center rounded-full px-3 py-1">
            <Menu className="h-4 w-4 text-[var(--antique-gold)]" />
          </span>
          <span className="truncate font-medium">All Tools</span>
        </button>
      </nav>

      {/* Create Organisation Modal */}
      {createOrgOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-org-title"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto border border-[var(--antique-gold)]/35 bg-[var(--obsidian)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
              <h2
                id="create-org-title"
                className="font-display text-base font-medium text-[var(--ivory)]"
              >
                Create New Organisation
              </h2>
              <button
                type="button"
                onClick={() => setCreateOrgOpen(false)}
                className="flex h-11 w-11 items-center justify-center text-[var(--muted-ivory)] hover:text-[var(--ivory)]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createOrgError && (
              <div
                role="alert"
                className="mt-4 border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200"
              >
                {createOrgError}
              </div>
            )}

            <form onSubmit={handleCreateOrg} className="mt-5 space-y-4">
              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Organisation Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="e.g. MedixDeck Labs"
                  className="mt-2 min-h-[44px] w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-3.5 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[var(--muted-ivory)] uppercase">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={newOrgDesc}
                  onChange={(e) => setNewOrgDesc(e.target.value)}
                  placeholder="Primary mission and operational scope"
                  className="mt-2 w-full border border-[var(--charcoal)] bg-[var(--charcoal)]/40 px-3.5 py-2.5 text-base text-[var(--ivory)] outline-none focus:border-[var(--antique-gold)] sm:text-sm"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOrgOpen(false)}
                  className="min-h-[44px] border border-[var(--charcoal)] px-4 py-2 text-xs tracking-[0.12em] text-[var(--muted-ivory)] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingOrg}
                  className="min-h-[44px] border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[var(--obsidian)] uppercase hover:bg-[var(--deep-antique-gold)] disabled:opacity-50"
                >
                  {creatingOrg ? "Creating..." : "Create Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
