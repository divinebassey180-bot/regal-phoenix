# LEADHUNTR X — Build Status & Audit Checkpoint

**Current Phase:** Phase 1 — Remove Vite & Establish LEADHUNTR X Architecture (Complete — awaiting user approval for Phase 2)  
**Baseline Commit:** `95042ce` (`main`)  
**Live Deployment:** `https://regal-intelligence.vercel.app` (`prj_csAMyCeCNENWXY83yqKeQuAfaaVq`)  
**Supabase Project:** `zokqiscwupvvvrqikuwk` (Migrations `0001`–`0014` applied)

---

## 1. Repository Audit Summary

### A. Fully Implemented Functionality (Preserve)
- **Framework & Routing:** Next.js `16.5.3` (App Router + Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` (`src/app/**`, `src/proxy.ts`). Zero Vite or `@vitejs/*` or `vitest` packages anywhere in `package.json`, `package-lock.json`, `node_modules`, or `src/`.
- **Multi-Tenant Foundation & Auth (`0003`–`0005`):** Supabase SSR auth, `organisations`, `organisation_members`, `roles` (RBAC), `projects`, `project_members`, `organisation_invitations`, `audit_logs`, `theme_settings` with `MedixDeck`, `Dovoix Foundation`, and `Gen-GPT` seeded and isolated via RLS.
- **Document Intelligence & RAG (`0006`):** Upload/extract/OCR/chunk/embed/retrieve pipeline (`src/server/documents/`) supporting PDF, DOCX, PPTX, XLSX, CSV, JSON, Markdown, and images, backed by `pgvector` (`1536`-dim `gemini-embedding-001`) and private bucket `knowledge-documents`.
- **Central Gemini Service & Playbooks (`0007`–`0008`):** Model routing + fallback chain across `generateGeminiText`, `generateStructuredJson`, `generateGeminiVisionStructuredJson`, and `extractOcrWithGemini`, sliding-window org rate limits, monthly token/USD budgets, and versioned stage-gate playbooks (`src/server/playbooks/`).
- **Lead Discovery, Dedup & Scoring (`0009`):** `TavilySearchAdapter`, `SerperSearchAdapter`, `fetchDirectWebsiteHit` with SSRF guard (`assertSafeExternalUrl`), 24h `research_cache`, URL/email deduplication, and explainable weighted scoring (`src/server/leads/`).
- **Campaigns, Gmail & Google Sheets (`0010`–`0011`):** Encrypted Google OAuth (`AES-256-GCM`), Gmail draft creation/sending with idempotency keys & immutable `activity_logs`, inbound reply classification, Google Sheets import/mapping/export, CSV export, and reporting dashboards.
- **Grants & Writing Intelligence (`0012`–`0014`):** Screenshot ingestion + Vision OCR, question extraction, evidence citations, missing-info resolution, consistency audit, 15-dimension writing profile analysis, 6-tier style resolver, and private `writing-samples` bucket hardening.
- **Security & Ops:** Every workspace API route validates server-side auth & membership (`0` service-role RLS bypasses), HTTP security headers in `next.config.ts`, `/api/health` readiness endpoint, and `vercel.json` `maxDuration: 60`.

### B. Remaining Gaps (Phases 2–8)
1. **Android-First UX Gaps (`WorkspaceShell.tsx` & workspace clients — Phase 2):**
   - Uses `100vh`/`h-screen` rather than dynamic `100dvh` (`min-h-[100dvh]`), risking Android Chrome keyboard & address-bar clipping.
   - Missing `viewport-fit=cover` + `env(safe-area-inset-*)` padding.
   - Mobile menu expands inline inside document flow rather than an accessible drawer (`role="dialog"`), and interactive buttons/inputs use `py-1.5`/`py-2` (`< 44px` touch target).
   - Modals (`fixed inset-0 ...`) across `WorkspaceShell`, `CampaignsClient`, `GrantsClient`, `LeadsClient`, `ProjectsClient`, `PlaybooksClient`, `KnowledgeBaseClient` lack `max-h-[90dvh] overflow-y-auto` scroll containers for Android on-screen keyboards.
   - Tables (`LeadsClient`, `TeamManagerClient`, `KnowledgeBaseClient`, `OrganisationSettingsClient`, `ReportsAndSheetsClient`) rely on horizontal table scrolling instead of mobile card layouts on `320px–430px` viewports, and a few inputs use rigid `min-w-52`/`min-w-60`/`min-w-[260px]`.
2. **Autonomous Operations & Background Orchestration (Phases 3–6 Missing):**
   - No `autonomous_assignments`, `autonomous_tasks`, `autonomous_task_dependencies`, `autonomous_task_checkpoints`, `autonomy_policies`, or `autonomous_approval_queue` tables/services.
   - Lead research, campaign drafting, follow-ups, and Gmail inbox sync run only when manually triggered from a browser tab — nothing executes durably when the user closes the browser or logs out.
   - No native background worker tick / Vercel Cron orchestrator (`vercel.json` has no `crons`) or step-level idempotent checkpoint recovery.
3. **Persistent Gmail Inbox Monitoring (Phase 4 Missing):**
   - Inbound sync (`src/app/api/workspace/[orgSlug]/email/inbound/route.ts`) is manual pull only; no Gmail `users.watch` Pub/Sub push webhook (`POST /api/webhooks/gmail/push`), subscription renewal (`gmail_watch_subscriptions`), historyId delta sync, or scheduled resilient polling fallback.
   - No policy-gated autonomous auto-reply executor distinguishing routine replies from sensitive escalations.
4. **External Keyword Search Provider Key:**
   - Live server environment currently lacks `TAVILY_API_KEY` / `SERPER_API_KEY` (`/api/health` shows `tavilyConfigured: false`), meaning multi-company autonomous search by keyword (such as "10 institutional partners in Nigeria") either requires setting `TAVILY_API_KEY`/`SERPER_API_KEY` or adding a Gemini Google Search Grounding fallback adapter inside `search-adapter.ts`.

### C. Completed Work
- **Phase 0:** Inspected full repository tree, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `next.config.ts`, `vercel.json`, `.env.local` keys, `src/app/**`, `src/components/workspace/**`, `src/server/**`, and `supabase/migrations/0001`–`0014`. Created `/docs/LEADHUNTR_X_BUILD_STATUS.md`.
- **Phase 1:**
  - Removed `vitest` (`removed 38 packages` including transitive `vite@7.3.8`) and deleted `vitest.config.ts`.
  - Installed `tsx` (`added 3 packages`), created `src/test-utils/test-runner.ts` built on Node's built-in `node:test` and `node:assert/strict` (including optional timeout compatibility on `it()`), updated `package.json` `"test"` script, and migrated all 14 unit test suites (`src/lib/__tests__/*.test.ts`, `src/server/__tests__/*.test.ts`).
  - Rebranded landing page (`/`), layout metadata, `/login`, `WorkspaceShell` (`LEADHUNTR X` header + `/portfolio` link fix), `AppearanceEditorClient`, and `search-adapter.ts` crawler User-Agent to **LEADHUNTR X**.
  - Verified `npm test` (`79/79` tests across `25` suites pass), `npx tsc --noEmit` (0 errors), `npm run lint` (`eslint` clean), `npm run build` (`next build` Next.js 16.5.3 Turbopack), and `ZERO_VITE_VERIFIED`.

### D. Modified Files (Phase 1)
- `package.json`, `package-lock.json` (removed `vitest`/`vite`, added `tsx`)
- `vitest.config.ts` (deleted)
- `src/test-utils/test-runner.ts` (created)
- `src/lib/__tests__/*.test.ts` (3 files) & `src/server/__tests__/*.test.ts` (11 files)
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx`
- `src/components/workspace/WorkspaceShell.tsx`, `src/components/workspace/AppearanceEditorClient.tsx`
- `src/server/leads/search-adapter.ts`
- `docs/LEADHUNTR_X_BUILD_STATUS.md`

### E. Test Results (Phase 1)
- `npm test`: **79/79 passed** across **25 suites** (0 failed, 0 skipped) via `tsx --test` + `node:test`.
- `npx tsc --noEmit`: **0 errors**.
- `npm run lint`: **0 errors/warnings**.
- `npm run build`: **Succeeded** (Next.js 16.5.3 Turbopack).
- Vite verification: `rg -n "\bvite\b|@vitejs|vitest" package.json package-lock.json src/` -> **ZERO_VITE_VERIFIED**.

### F. Architectural Decisions
1. **Preserve Next.js 16.5.3 App Router + Supabase + Vercel:** Verified app runtime uses Next.js + Turbopack with zero Vite anywhere in dependencies or build tooling.
2. **Native Supabase + Next.js Orchestrator (Zero Make/Zapier/n8n):** Model durable assignment DAGs, checkpoints, idempotency keys, autonomy policies, and approval queues in PostgreSQL with a server-side worker engine invokable by Vercel Cron (`GET /api/cron/orchestrator`) and authenticated workspace triggers.
3. **Resilient External Search Discovery:** Support `TAVILY_API_KEY` / `SERPER_API_KEY` first and add a structured Gemini Search Grounding / domain discovery fallback when neither key is set, preserving strict zero-fabrication contact rules.

### G. Outstanding Tasks
- **Phase 2:** Upgrade Android UX (`viewport-fit=cover`, `100dvh`, safe-area drawer navigation, `>=44px` touch targets, `max-h-[90dvh]` keyboard-safe modals, responsive card views for all tables on `320px–430px`, verify across all workspace modules).
- **Phase 3:** Build Native Autonomous Operations Engine (`autonomous_assignments`, `autonomous_tasks`, dependencies, native task planner, background worker + cron schedule, decision engine, autonomous outreach & follow-up executor).
- **Phase 4:** Build Persistent Gmail Inbox Monitoring (Pub/Sub push endpoint, `users.watch` renewal + historyId polling fallback, deduplication, routine auto-reply vs escalation).
- **Phase 5:** Autonomy Policies & Human Oversight Queue (policy matrix UI + deterministic permission/escalation enforcement).
- **Phase 6:** Persistent Memory & Execution Recovery (checkpoints, idempotent external send guards, retry/backoff state).
- **Phase 7:** Controlled E2E Acceptance Test ("Research 10 potential institutional partners for MedixDeck in Nigeria...").
- **Phase 8:** Production Quality, Android Viewport Verification & Security Review + final Vercel deploy.

### H. Next Exact Implementation Step
Await user approval of completed **Phase 1**, then execute **Phase 2 — Complete and Premium Android UI** (mobile-first navigation drawer, `viewport-fit=cover` + `100dvh`, `>=44px` touch targets, keyboard-safe modals, responsive card tables across all workspace modules).
