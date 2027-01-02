"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Compass, Layers } from "lucide-react";

const ORG_OPTIONS = [
  { slug: "medixdeck", label: "MedixDeck" },
  { slug: "dovoix-foundation", label: "Dovoix Foundation" },
  { slug: "gen-gpt", label: "Gen-GPT" },
];

const MODULE_OPTIONS = [
  { path: "", label: "Workspace Overview" },
  { path: "/autonomous", label: "Autonomous Operations" },
  { path: "/leads", label: "Leads & Research" },
  { path: "/campaigns", label: "Campaigns & Gmail" },
  { path: "/grants", label: "Grants & Applications" },
  { path: "/knowledge", label: "Knowledge & Docs" },
  { path: "/playbooks", label: "Playbooks" },
  { path: "/reports", label: "Reporting & Sheets" },
];

export function QuickWorkspaceBar() {
  const router = useRouter();
  const [orgSlug, setOrgSlug] = useState("medixdeck");
  const [modulePath, setModulePath] = useState("/autonomous");

  function handleLaunch(e: React.FormEvent) {
    e.preventDefault();
    router.push(`/workspace/${orgSlug}${modulePath}`);
  }

  return (
    <form
      onSubmit={handleLaunch}
      className="rounded-2xl border border-[#B08D57]/25 bg-[#242426]/55 p-3 shadow-2xl backdrop-blur-md sm:p-4"
    >
      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto] lg:items-center">
        <div className="flex items-center gap-3 rounded-xl border border-[#242426] bg-[#0B0B0C]/80 px-3.5 py-2.5">
          <Building2 className="h-4 w-4 shrink-0 text-[#B08D57]" />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="quick-org"
              className="block text-[10px] font-medium tracking-[0.14em] text-[#D8D1C4]/60 uppercase"
            >
              Organisation
            </label>
            <select
              id="quick-org"
              value={orgSlug}
              onChange={(e) => setOrgSlug(e.target.value)}
              className="mt-0.5 w-full bg-transparent text-base font-medium text-[#F3EFE6] outline-none sm:text-sm"
            >
              {ORG_OPTIONS.map((o) => (
                <option key={o.slug} value={o.slug} className="bg-[#0B0B0C]">
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[#242426] bg-[#0B0B0C]/80 px-3.5 py-2.5">
          <Layers className="h-4 w-4 shrink-0 text-[#B08D57]" />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="quick-module"
              className="block text-[10px] font-medium tracking-[0.14em] text-[#D8D1C4]/60 uppercase"
            >
              Operational Module
            </label>
            <select
              id="quick-module"
              value={modulePath}
              onChange={(e) => setModulePath(e.target.value)}
              className="mt-0.5 w-full bg-transparent text-base font-medium text-[#F3EFE6] outline-none sm:text-sm"
            >
              {MODULE_OPTIONS.map((m) => (
                <option key={m.label} value={m.path} className="bg-[#0B0B0C]">
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#B08D57] bg-[#B08D57] px-6 py-2.5 text-xs font-semibold tracking-[0.12em] text-[#0B0B0C] uppercase transition hover:bg-[#92713D] hover:text-[#F3EFE6] lg:w-auto"
        >
          <Compass className="h-4 w-4" />
          Open Module
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </form>
  );
}
