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
import { getAuthenticatedSession } from "@/server/auth/context";

export const dynamic = "force-dynamic";

const WORKSPACES = [
  {
    slug: "medixdeck",
    name: "MedixDeck",
    focus: "Clinical Partnerships, Pilots & Accelerator Readiness",
    summary:
      "Enforces strict playbook stage gates between connection acceptance, expressed interest, and confirmed partnership while grounding outreach and YC/grant answers in clinical evidence.",
  },
  {
    slug: "dovoix-foundation",
    name: "Dovoix Foundation",
    focus: "Grant Programmes, Institutional Applications & Reporting",
    summary:
      "Manages institutional knowledge bases, multi-screenshot grant extraction, consistency auditing, and tailored non-profit communication profiles.",
  },
  {
    slug: "gen-gpt",
    name: "Gen-GPT",
    focus: "Enterprise AI Business Development & Technical Outreach",
    summary:
      "Combines verified external lead discovery, compatibility scoring, Gmail draft governance, and Google Sheets reconciliation.",
  },
];

const CAPABILITIES = [
  {
    icon: BookOpen,
    title: "Document & Knowledge RAG",
    description:
      "PDF, DOCX, PPTX, XLSX, CSV, JSON, Markdown, and OCR ingestion scoped strictly by organisation and project with pgvector citations.",
  },
  {
    icon: Compass,
    title: "Lead Research & Scoring",
    description:
      "Real external search discovery, URL deduplication, zero fabricated emails, and configurable compatibility scoring.",
  },
  {
    icon: GitBranch,
    title: "Playbook Stage-Gate Engine",
    description:
      "Versioned operational stages with allowed/prohibited actions, approval gates, and conditional response branching.",
  },
  {
    icon: Mail,
    title: "Campaigns, Gmail & Inbound AI",
    description:
      "Human-reviewed Gmail drafts, idempotent confirmed sending, inbound reply intent classification, and follow-up tasks.",
  },
  {
    icon: FileSpreadsheet,
    title: "Google Sheets & Reporting",
    description:
      "OAuth spreadsheet import/mapping, deduplicated export sync, CSV downloads, and multi-org operational & AI usage dashboards.",
  },
  {
    icon: Award,
    title: "Grants & Screenshot Intelligence",
    description:
      "Multimodal Gemini vision OCR for application screenshots, evidence-grounded answers, missing-fact workflows, and consistency audits.",
  },
  {
    icon: PenTool,
    title: "Writing Style Intelligence",
    description:
      "PDF/DOCX sample analysis across 15 linguistic dimensions with 6-tier scope priority and anti-fabrication guardrails.",
  },
  {
    icon: BarChart3,
    title: "Org Appearance & Governance",
    description:
      "Supabase RLS isolation, RBAC permissions, encrypted OAuth secrets, monthly AI token/cost budgets, and live theme settings.",
  },
];

export default async function PlatformLandingPage() {
  const session = await getAuthenticatedSession();

  return (
    <div className="min-h-dvh bg-[#0B0B0C] text-[#F3EFE6]">
      <header className="sticky top-0 z-40 border-b border-[#B08D57]/20 bg-[#0B0B0C]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#B08D57]/60 bg-[#242426] text-xs font-semibold tracking-wider text-[#E6D5B8]">
              LX
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-xs font-semibold tracking-[0.18em] text-[#F3EFE6] uppercase">
                LEADHUNTR X
              </div>
              <div className="text-[10px] tracking-[0.1em] text-[#D8D1C4]/70 uppercase">
                Autonomous AI Ops
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/portfolio"
              className="hidden min-h-[44px] items-center text-xs tracking-[0.12em] text-[#D8D1C4]/75 uppercase transition-colors hover:text-[#E6D5B8] sm:inline-flex"
            >
              Archive Portfolio
            </Link>
            {session ? (
              <Link
                href="/workspace"
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#B08D57] bg-[#B08D57]/15 px-3.5 py-2 text-xs font-medium tracking-[0.12em] text-[#E6D5B8] uppercase transition hover:bg-[#B08D57]/25 sm:px-4"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#B08D57] bg-[#B08D57]/15 px-3.5 py-2 text-xs font-medium tracking-[0.12em] text-[#E6D5B8] uppercase transition hover:bg-[#B08D57]/25 sm:px-4"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:space-y-16 sm:px-6 sm:py-14">
        {/* Hero */}
        <section className="space-y-5 border-b border-[#242426] pb-10 sm:space-y-6 sm:pb-12">
          <div className="inline-flex items-center gap-2 border border-[#B08D57]/35 bg-[#242426]/60 px-3 py-1.5 text-[11px] tracking-[0.14em] text-[#E6D5B8] uppercase">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#B08D57]" />
            LEADHUNTR X • Multi-Tenant Autonomous Operations Platform
          </div>
          <h1 className="max-w-4xl font-display text-2xl font-light tracking-tight text-[#F3EFE6] sm:text-5xl">
            Business Development, Knowledge RAG, Grants &amp; Communication
            Intelligence.
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-[#D8D1C4]/85 sm:text-base">
            Unified multi-tenant command centre engineered for{" "}
            <strong className="font-medium text-[#E6D5B8]">MedixDeck</strong>,{" "}
            <strong className="font-medium text-[#E6D5B8]">
              Dovoix Foundation
            </strong>
            , and <strong className="font-medium text-[#E6D5B8]">Gen-GPT</strong>
            . Grounded in Supabase PostgreSQL + pgvector, Google Gemini
            reasoning, Gmail &amp; Google Sheets OAuth, and strict human
            approval gates.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
            <Link
              href={session ? "/workspace" : "/login"}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6] sm:w-auto"
            >
              {session ? "Enter Organisation Workspace" : "Sign In to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/portfolio"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[#242426] bg-[#242426]/50 px-5 py-2.5 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase transition hover:border-[#B08D57]/60 hover:text-[#F3EFE6] sm:w-auto"
            >
              Explore Archive Portfolio
            </Link>
          </div>
        </section>

        {/* Independent Multi-Tenant Workspaces */}
        <section className="space-y-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#B08D57] uppercase">
              Provisioned Tenant Workspaces
            </p>
            <h2 className="mt-1 font-display text-xl font-light text-[#F3EFE6]">
              Three Independent Organisations, Isolated Row-Level Security
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {WORKSPACES.map((ws) => (
              <Link
                key={ws.slug}
                href={`/workspace/${ws.slug}`}
                className="group border border-[#242426] bg-[#242426]/35 p-5 transition hover:border-[#B08D57]/70 hover:bg-[#242426]/65"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#F3EFE6]">
                    <Building2 className="h-4 w-4 text-[#B08D57]" />
                    {ws.name}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#D8D1C4]/50 transition group-hover:translate-x-0.5 group-hover:text-[#E6D5B8]" />
                </div>
                <div className="mt-2 text-[11px] font-medium tracking-[0.06em] text-[#B08D57] uppercase">
                  {ws.focus}
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[#D8D1C4]/80">
                  {ws.summary}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Core Platform Capabilities */}
        <section className="space-y-6">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#B08D57] uppercase">
              Platform Architecture
            </p>
            <h2 className="mt-1 font-display text-xl font-light text-[#F3EFE6]">
              End-to-End Operational Modules
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="space-y-2.5 border border-[#242426] bg-[#0B0B0C] p-4 transition-colors hover:border-[#B08D57]/45"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-4 w-4 text-[#B08D57]" />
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
