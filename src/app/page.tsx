import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Compass,
  FileSpreadsheet,
  GitBranch,
  Lock,
  Mail,
  PenTool,
  ShieldCheck,
} from "lucide-react";
import { QuickWorkspaceBar } from "@/components/public/QuickWorkspaceBar";
import { getAuthenticatedSession } from "@/server/auth/context";

export const dynamic = "force-dynamic";

const WORKSPACES = [
  {
    slug: "medixdeck",
    name: "MedixDeck",
    focus: "Clinical Partnerships & Pilots",
    summary:
      "Enforces playbook stage gates between connection acceptance, expressed interest, and confirmed partnership while grounding outreach and accelerator answers in clinical evidence.",
  },
  {
    slug: "dovoix-foundation",
    name: "Dovoix Foundation",
    focus: "Grants & Institutional Applications",
    summary:
      "Manages institutional knowledge bases, multi-screenshot grant extraction, consistency auditing, and tailored non-profit communication profiles.",
  },
  {
    slug: "gen-gpt",
    name: "Gen-GPT",
    focus: "Enterprise AI Business Development",
    summary:
      "Combines verified external lead discovery, compatibility scoring, Gmail draft governance, and Google Sheets reconciliation.",
  },
];

const CAPABILITIES = [
  {
    icon: BookOpen,
    title: "Document & Knowledge RAG",
    description:
      "PDF, DOCX, PPTX, XLSX, CSV, JSON, Markdown, and OCR ingestion scoped by organisation and project with pgvector citations.",
  },
  {
    icon: Compass,
    title: "Lead Research & Scoring",
    description:
      "Verified external search discovery, URL deduplication, zero fabricated emails, and configurable compatibility scoring.",
  },
  {
    icon: GitBranch,
    title: "Playbook Stage-Gate Engine",
    description:
      "Versioned operational stages with allowed and prohibited actions, approval gates, and conditional response branching.",
  },
  {
    icon: Mail,
    title: "Campaigns & Inbound Gmail",
    description:
      "Human-reviewed Gmail drafts, idempotent confirmed sending, inbound reply classification, and automated follow-up tasks.",
  },
  {
    icon: FileSpreadsheet,
    title: "Google Sheets & Reporting",
    description:
      "OAuth spreadsheet import and mapping, deduplicated export sync, CSV downloads, and multi-org usage dashboards.",
  },
  {
    icon: Award,
    title: "Grants & Screenshot OCR",
    description:
      "Multimodal Gemini vision OCR for application screenshots, evidence-grounded answers, and consistency audits.",
  },
  {
    icon: PenTool,
    title: "Writing Style Intelligence",
    description:
      "PDF/DOCX sample analysis across 15 linguistic dimensions with 6-tier scope priority and anti-fabrication guardrails.",
  },
  {
    icon: BarChart3,
    title: "Governance & Appearance",
    description:
      "Supabase RLS isolation, RBAC permissions, encrypted OAuth secrets, AI token budgets, and live theme settings.",
  },
];

export default async function PlatformLandingPage() {
  const session = await getAuthenticatedSession();

  return (
    <div className="min-h-dvh bg-[#0B0B0C] text-[#F3EFE6]">
      <header className="sticky top-0 z-40 border-b border-[#B08D57]/15 bg-[#0B0B0C]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 sm:py-4">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#B08D57]/50 bg-[#242426] font-display text-xs font-semibold tracking-wider text-[#E6D5B8]">
              LX
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-xs font-semibold tracking-[0.2em] text-[#F3EFE6] uppercase">
                LEADHUNTR X
              </div>
              <div className="text-[10px] tracking-[0.12em] text-[#D8D1C4]/65 uppercase">
                Autonomous AI Ops
              </div>
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-xs font-medium tracking-[0.08em] text-[#D8D1C4]/80 md:flex"
          >
            <a href="#workspaces" className="transition-colors hover:text-[#E6D5B8]">
              Workspaces
            </a>
            <a href="#capabilities" className="transition-colors hover:text-[#E6D5B8]">
              Capabilities
            </a>
            <Link href="/portfolio" className="transition-colors hover:text-[#E6D5B8]">
              Archive Portfolio
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            {session ? (
              <Link
                href="/workspace"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#B08D57] bg-[#B08D57] px-4 py-2 text-xs font-semibold tracking-[0.1em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6] sm:px-5"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#B08D57] bg-[#B08D57] px-4 py-2 text-xs font-semibold tracking-[0.1em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6] sm:px-5"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-8 sm:space-y-20 sm:px-6 sm:py-14">
        {/* Asymmetric Editorial Hero + Featured Snapshot */}
        <section className="space-y-8">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B08D57]/35 bg-[#242426]/60 px-3.5 py-1.5 text-[11px] tracking-[0.14em] text-[#E6D5B8] uppercase">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#B08D57]" />
                Multi-Tenant Operational Intelligence
              </div>

              <h1 className="font-display text-3xl leading-[1.12] font-light tracking-tight text-[#F3EFE6] sm:text-5xl">
                Autonomous operations{" "}
                <span className="text-[#E6D5B8]">built for real oversight.</span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#D8D1C4]/85 sm:text-base">
                Unified command centre engineered for{" "}
                <strong className="font-medium text-[#E6D5B8]">MedixDeck</strong>,{" "}
                <strong className="font-medium text-[#E6D5B8]">
                  Dovoix Foundation
                </strong>
                , and <strong className="font-medium text-[#E6D5B8]">Gen-GPT</strong>
                . Grounded in Supabase PostgreSQL + pgvector, Gemini reasoning,
                Gmail &amp; Google Sheets OAuth, and deterministic human approval
                gates.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
                <Link
                  href={session ? "/workspace" : "/login"}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#B08D57] bg-[#B08D57] px-6 py-2.5 text-xs font-semibold tracking-[0.12em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6] sm:w-auto"
                >
                  {session ? "Enter Organisation Workspace" : "Sign In to Workspace"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/portfolio"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#242426] bg-[#242426]/55 px-6 py-2.5 text-xs tracking-[0.12em] text-[#D8D1C4] uppercase transition hover:border-[#B08D57]/60 hover:text-[#F3EFE6] sm:w-auto"
                >
                  Explore Archive Portfolio
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#B08D57]/30 bg-gradient-to-br from-[#242426]/85 via-[#242426]/45 to-[#0B0B0C]/95 p-6 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-[0.2em] text-[#B08D57] uppercase">
                    Verified Architecture
                  </span>
                  <span className="rounded-full border border-[#B08D57]/35 bg-[#B08D57]/10 px-2.5 py-0.5 text-[10px] tracking-[0.12em] text-[#E6D5B8] uppercase">
                    RLS Enforced
                  </span>
                </div>

                <h2 className="mt-3 font-display text-2xl font-light text-[#F3EFE6]">
                  LEADHUNTR X Engine
                </h2>
                <p className="mt-1 text-xs text-[#D8D1C4]/75">
                  Persistent DAG execution, inbox monitoring &amp; approval queues
                </p>

                <div className="mt-6 grid grid-cols-3 gap-3 border-y border-[#B08D57]/20 py-4">
                  <div>
                    <div className="font-display text-xl font-semibold text-[#F3EFE6]">
                      3
                    </div>
                    <div className="mt-0.5 text-[10px] tracking-[0.1em] text-[#D8D1C4]/65 uppercase">
                      Tenants
                    </div>
                  </div>
                  <div className="border-x border-[#242426] px-3">
                    <div className="font-display text-xl font-semibold text-[#E6D5B8]">
                      9
                    </div>
                    <div className="mt-0.5 text-[10px] tracking-[0.1em] text-[#D8D1C4]/65 uppercase">
                      DAG Stages
                    </div>
                  </div>
                  <div className="pl-1">
                    <div className="font-display text-xl font-semibold text-[#F3EFE6]">
                      100%
                    </div>
                    <div className="mt-0.5 text-[10px] tracking-[0.1em] text-[#D8D1C4]/65 uppercase">
                      Policy Gated
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] tracking-[0.1em] text-[#D8D1C4]/65 uppercase">
                      Default Oversight
                    </div>
                    <div className="mt-0.5 text-sm font-medium text-[#E6D5B8]">
                      Human-Reviewed Sends
                    </div>
                  </div>
                  <Link
                    href={session ? "/workspace" : "/login"}
                    aria-label="Open Workspace"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#B08D57]/50 bg-[#B08D57]/15 text-[#E6D5B8] transition hover:bg-[#B08D57] hover:text-[#0B0B0C]"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Quick Workspace Command Bar */}
          <QuickWorkspaceBar />
        </section>

        {/* Independent Multi-Tenant Workspaces */}
        <section id="workspaces" className="space-y-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#B08D57] uppercase">
                Provisioned Tenant Workspaces
              </p>
              <h2 className="mt-1 font-display text-2xl font-light text-[#F3EFE6]">
                Three Independent Organisations,{" "}
                <span className="text-[#E6D5B8]">Isolated Row-Level Security</span>
              </h2>
            </div>
            <Link
              href={session ? "/workspace" : "/login"}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium tracking-[0.08em] text-[#E6D5B8] transition-colors hover:text-[#B08D57]"
            >
              View workspace hub
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {WORKSPACES.map((ws) => (
              <Link
                key={ws.slug}
                href={`/workspace/${ws.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-[#242426] bg-[#242426]/35 p-6 transition hover:border-[#B08D57]/60 hover:bg-[#242426]/65"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-base font-medium text-[#F3EFE6]">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B08D57]/35 bg-[#B08D57]/10 text-[#B08D57]">
                        <Building2 className="h-4 w-4" />
                      </span>
                      {ws.name}
                    </div>
                    <span className="rounded-full border border-[#B08D57]/25 bg-[#0B0B0C]/60 px-2.5 py-0.5 text-[10px] tracking-[0.1em] text-[#E6D5B8] uppercase">
                      Active
                    </span>
                  </div>
                  <div className="mt-4 text-[11px] font-medium tracking-[0.08em] text-[#B08D57] uppercase">
                    {ws.focus}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#D8D1C4]/80">
                    {ws.summary}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#242426] pt-4 text-xs font-medium text-[#E6D5B8]">
                  <span>Enter workspace</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#242426] bg-[#0B0B0C] transition group-hover:border-[#B08D57]/60 group-hover:translate-x-0.5">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Core Platform Capabilities */}
        <section id="capabilities" className="space-y-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#B08D57] uppercase">
              Platform Architecture
            </p>
            <h2 className="mt-1 font-display text-2xl font-light text-[#F3EFE6]">
              End-to-End Operational Modules
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="flex flex-col justify-between space-y-3 rounded-2xl border border-[#242426] bg-[#242426]/20 p-5 transition-colors hover:border-[#B08D57]/45"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#B08D57]/30 bg-[#B08D57]/10 text-[#B08D57]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-[10px] tracking-[0.14em] text-[#D8D1C4]/45">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <h3 className="text-xs font-semibold tracking-[0.08em] text-[#E6D5B8] uppercase">
                      {cap.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#D8D1C4]/75">
                      {cap.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#242426] py-6 sm:py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#D8D1C4]/60 sm:px-6">
          <span>
            LEADHUNTR X • Multi-Tenant Autonomous Operations Platform
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/workspace"
              className="inline-flex min-h-[44px] items-center hover:text-[#E6D5B8]"
            >
              Workspaces
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center hover:text-[#E6D5B8]"
            >
              Sign In
            </Link>
            <Link
              href="/portfolio"
              className="inline-flex min-h-[44px] items-center hover:text-[#E6D5B8]"
            >
              Archive Portfolio
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
