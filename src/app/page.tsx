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
    <div className="min-h-screen bg-[#0B0B0C] text-[#F3EFE6]">
      <header className="sticky top-0 z-40 border-b border-[#B08D57]/20 bg-[#0B0B0C]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center border border-[#B08D57]/60 bg-[#242426] text-xs font-semibold tracking-wider text-[#E6D5B8]">
              RI
            </div>
            <div>
              <div className="font-display text-xs font-semibold tracking-[0.2em] text-[#F3EFE6] uppercase">
                Regal Intelligence
              </div>
              <div className="text-[10px] tracking-[0.14em] text-[#D8D1C4]/70 uppercase">
                Multi-Tenant Operations Platform
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/portfolio"
              className="hidden text-xs tracking-[0.12em] text-[#D8D1C4]/75 uppercase transition-colors hover:text-[#E6D5B8] sm:inline-block"
            >
              Archive Portfolio
            </Link>
            {session ? (
              <Link
                href="/workspace"
                className="inline-flex items-center gap-2 border border-[#B08D57] bg-[#B08D57]/15 px-4 py-2 text-xs font-medium tracking-[0.12em] text-[#E6D5B8] uppercase transition hover:bg-[#B08D57]/25"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 border border-[#B08D57] bg-[#B08D57]/15 px-4 py-2 text-xs font-medium tracking-[0.12em] text-[#E6D5B8] uppercase transition hover:bg-[#B08D57]/25"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-6 py-14">
        {/* Hero */}
        <section className="space-y-6 border-b border-[#242426] pb-12">
          <div className="inline-flex items-center gap-2 border border-[#B08D57]/35 bg-[#242426]/60 px-3 py-1 text-[11px] tracking-[0.16em] text-[#E6D5B8] uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-[#B08D57]" />
            Tenant-Isolated Operational Intelligence • Phases 1–9 Ready
          </div>
          <h1 className="max-w-4xl font-display text-3xl font-light tracking-tight text-[#F3EFE6] sm:text-5xl">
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
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={session ? "/workspace" : "/login"}
              className="inline-flex items-center gap-2 border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6]"
            >
              {session ? "Enter Organisation Workspace" : "Sign In to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/api/health"
              className="inline-flex items-center gap-2 border border-[#242426] bg-[#242426]/50 px-5 py-2.5 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase transition hover:border-[#B08D57]/60 hover:text-[#F3EFE6]"
            >
              System Health Check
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
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="border border-[#242426] bg-[#0B0B0C] p-4 space-y-2.5"
                >
                  <Icon className="h-4 w-4 text-[#B08D57]" />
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

      <footer className="border-t border-[#242426] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#D8D1C4]/60">
          <span>
            Regal Intelligence • Multi-Tenant AI Operations Platform
          </span>
          <div className="flex items-center gap-5">
            <Link href="/workspace" className="hover:text-[#E6D5B8]">
              Workspaces
            </Link>
            <Link href="/login" className="hover:text-[#E6D5B8]">
              Sign In
            </Link>
            <Link href="/portfolio" className="hover:text-[#E6D5B8]">
              Archive Portfolio
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
