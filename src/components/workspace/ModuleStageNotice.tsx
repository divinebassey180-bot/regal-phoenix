import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

export function ModuleStageNotice({
  orgSlug,
  organisationName,
  phase,
  title,
  description,
  plannedCapabilities,
}: {
  orgSlug: string;
  organisationName: string;
  phase: string;
  title: string;
  description: string;
  plannedCapabilities: string[];
}) {
  return (
    <div className="space-y-6">
      <header className="border-b border-[var(--charcoal)] pb-5">
        <p className="text-[11px] font-medium tracking-[0.22em] text-[var(--antique-gold)] uppercase">
          {phase} · {organisationName}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ivory)]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--muted-ivory)]/80">
          {description}
        </p>
      </header>

      <div className="border border-[var(--antique-gold)]/30 bg-[var(--charcoal)]/25 p-6">
        <div className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-[var(--champagne)] uppercase">
          <Layers className="h-4 w-4 text-[var(--antique-gold)]" />
          Queued Implementation Scope
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--muted-ivory)]/80">
          No simulated or mock operations are enabled in this module. The
          backend pipeline, database tables, and UI workflows for this surface
          are scheduled in <span className="text-[var(--ivory)]">{phase}</span>:
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {plannedCapabilities.map((item) => (
            <li
              key={item}
              className="border border-[var(--charcoal)] bg-[var(--obsidian)] px-3.5 py-2.5 text-xs text-[var(--ivory)]"
            >
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-6">
          <Link
            href={`/workspace/${orgSlug}`}
            className="inline-flex items-center gap-2 border border-[var(--charcoal)] px-4 py-2 text-xs tracking-[0.12em] text-[var(--muted-ivory)] uppercase hover:border-[var(--antique-gold)] hover:text-[var(--ivory)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
