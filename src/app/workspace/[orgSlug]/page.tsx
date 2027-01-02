import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Cpu,
  FolderKanban,
  Plug,
  Users,
} from "lucide-react";
import { requireWorkspacePage } from "@/server/auth/context";
import { getOrganisationOverviewData } from "@/server/tenancy/service";

export const dynamic = "force-dynamic";

export default async function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const ctx = await requireWorkspacePage(orgSlug);
  const overview = await getOrganisationOverviewData(ctx);

  const tokenQuota = ctx.organisation.monthly_ai_token_limit || 1;
  const usagePct = Math.min(
    100,
    Math.round((overview.monthlyUsage.totalTokens / tokenQuota) * 100)
  );
  const activeProjects = overview.projects.filter(
    (p) => p.status === "active"
  ).length;

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--charcoal)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
            Operational Workspace
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)] sm:text-3xl">
            {ctx.organisation.name}
          </h1>
          {ctx.organisation.description && (
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--muted-ivory)]/80">
              {ctx.organisation.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/workspace/${orgSlug}/autonomous`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--antique-gold)] bg-[var(--antique-gold)] px-5 py-2 text-xs font-semibold tracking-[0.1em] text-[var(--obsidian)] uppercase transition-colors hover:bg-[var(--deep-antique-gold)] hover:text-[var(--ivory)]"
          >
            Autonomous Ops
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/workspace/${orgSlug}/projects`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--charcoal)] bg-[var(--charcoal)]/45 px-5 py-2 text-xs tracking-[0.1em] text-[var(--champagne)] uppercase transition-colors hover:border-[var(--antique-gold)]/50"
          >
            Manage Projects
          </Link>
          <Link
            href={`/workspace/${orgSlug}/settings/appearance`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--charcoal)] bg-[var(--charcoal)]/45 px-5 py-2 text-xs tracking-[0.1em] text-[var(--champagne)] uppercase transition-colors hover:border-[var(--antique-gold)]/50"
          >
            Theme Settings
          </Link>
        </div>
      </header>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/75 uppercase">
              Active Projects
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--antique-gold)]/30 bg-[var(--antique-gold)]/10 text-[var(--antique-gold)]">
              <FolderKanban className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-[var(--ivory)]">
            {activeProjects}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/65">
            {overview.projects.length} total workspace projects
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/75 uppercase">
              Team Members
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--antique-gold)]/30 bg-[var(--antique-gold)]/10 text-[var(--antique-gold)]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-[var(--ivory)]">
            {overview.membersCount}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/65">
            Your role: {ctx.role.name}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/75 uppercase">
              Monthly AI Quota
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--antique-gold)]/30 bg-[var(--antique-gold)]/10 text-[var(--antique-gold)]">
              <Cpu className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-[var(--ivory)]">
            {overview.monthlyUsage.totalTokens.toLocaleString()}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--charcoal)]">
            <div
              className="h-full rounded-full bg-[var(--antique-gold)]"
              style={{ width: `${usagePct}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/65">
            {usagePct}% of{" "}
            {ctx.organisation.monthly_ai_token_limit.toLocaleString()} tokens ($
            {overview.monthlyUsage.totalCostUsd.toFixed(2)} / $
            {ctx.organisation.monthly_ai_budget_usd.toFixed(2)})
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/25 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] tracking-[0.14em] text-[var(--muted-ivory)]/75 uppercase">
              Integrations
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--antique-gold)]/30 bg-[var(--antique-gold)]/10 text-[var(--antique-gold)]">
              <Plug className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-[var(--ivory)]">
            {
              overview.integrations.filter((i) => i.status === "connected")
                .length
            }{" "}
            / {overview.integrations.length}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ivory)]/65">
            Connected providers
          </p>
        </div>
      </section>

      {/* Projects & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-6">
          <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
            <h2 className="text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              Accessible Projects
            </h2>
            <Link
              href={`/workspace/${orgSlug}/projects`}
              className="text-xs text-[var(--champagne)] hover:underline"
            >
              View all
            </Link>
          </div>

          {overview.projects.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--muted-ivory)]/70">
              No projects created yet in this workspace.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--charcoal)]">
              {overview.projects.slice(0, 5).map((project) => (
                <li
                  key={project.id}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ivory)]">
                      {project.name}
                    </p>
                    <p className="truncate text-xs text-[var(--muted-ivory)]/70">
                      {project.description || "No description provided."}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full border border-[var(--charcoal)] bg-[var(--obsidian)] px-2.5 py-0.5 text-[10px] tracking-[0.1em] text-[var(--muted-ivory)] uppercase">
                      {project.visibility}
                    </span>
                    <span className="rounded-full border border-[var(--antique-gold)]/40 bg-[var(--antique-gold)]/10 px-2.5 py-0.5 text-[10px] tracking-[0.1em] text-[var(--champagne)] uppercase">
                      {project.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[var(--charcoal)] bg-[var(--charcoal)]/20 p-6">
          <div className="flex items-center justify-between border-b border-[var(--charcoal)] pb-3">
            <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-[var(--antique-gold)] uppercase">
              <Activity className="h-3.5 w-3.5" />
              Recent Activity
            </h2>
            <Link
              href={`/workspace/${orgSlug}/settings/organisation`}
              className="text-xs text-[var(--champagne)] hover:underline"
            >
              Audit log
            </Link>
          </div>

          {overview.recentActivity.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--muted-ivory)]/70">
              No operational events recorded yet. Actions across projects,
              documents, outreach, and applications appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--charcoal)]">
              {overview.recentActivity.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="text-xs font-medium text-[var(--ivory)]">
                    {item.summary}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--muted-ivory)]/60">
                    {item.entity_type} · {item.action} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
