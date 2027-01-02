# LEADHUNTR X — Build Status & Audit Checkpoint

**Current Phase:** Phase 4 — Persistent Inbox Monitoring (Complete — awaiting user approval for Phase 5)  
**Previous Checkpoint:** `161ee4d` (Phase 3)  
**Live Deployment:** `https://regal-intelligence.vercel.app` (`prj_csAMyCeCNENWXY83yqKeQuAfaaVq`)  
**Supabase Project:** `zokqiscwupvvvrqikuwk` (Migrations `0001`–`0016` applied; `0015` & `0016` tracked via `apply_migration`)

---

## 1. Repository Audit Summary

### A. Fully Implemented Functionality (Preserve)
- **Framework & Routing:** Next.js `16.5.3` (App Router + Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3` (`src/app/**`, `src/proxy.ts`). Zero Vite (`vite`, `@vitejs/*`, `vitest`) anywhere in dependencies or source.
- **Android-First Enterprise UI (`src/app/**`, `src/components/**`):** `viewportFit: "cover"`, `min-h-dvh`/`h-dvh`, `overflow-x: clip`, safe-area header & bottom quick-nav bar, slide-over drawer (`role="dialog"`), mobile card views, `>= 44px` touch targets.
- **Multi-Tenant Foundation & Auth (`0003`–`0005`):** Supabase SSR auth, `organisations`, `organisation_members`, `roles` (RBAC), `projects`, `project_members`, `organisation_invitations`, `audit_logs`, `theme_settings` with `MedixDeck`, `Dovoix Foundation`, and `Gen-GPT` active.
- **Document Intelligence & RAG (`0006`):** Upload/extract/OCR/chunk/embed/retrieve pipeline (`src/server/documents/`), backed by `pgvector` (`1536`-dim) and private bucket `knowledge-documents`.
- **Central Gemini Service & Playbooks (`0007`–`0008`):** Model routing + fallback chain, rate limits, monthly token/USD budgets, and versioned stage-gate playbooks (`src/server/playbooks/`).
- **Lead Discovery, Dedup & Scoring (`0009` + Phase 3 Search Upgrade):** `TavilySearchAdapter`, `SerperSearchAdapter`, `GeminiGoogleSearchAdapter` (`tools: [{ googleSearch: {} }]` + SSRF-safe website contact enrichment), 24h `research_cache`, URL/email deduplication, and weighted scoring (`src/server/leads/`).
- **Campaigns, Gmail & Google Sheets (`0010`–`0011`):** Encrypted Google OAuth (`AES-256-GCM`), Gmail draft creation/sending with idempotency keys & immutable `activity_logs`, Google Sheets import/mapping/export, CSV export, and reporting dashboards.
- **Grants & Writing Intelligence (`0012`–`0014`):** Screenshot ingestion + Vision OCR, question extraction, evidence citations, missing-info resolution, consistency audit, 15-dimension writing profile analysis, and 6-tier style resolver.
- **Native Autonomous Operations Engine (`0015` — Phase 3):** DAG task planner, deterministic outbound guardrails, atomic lease worker loop, retry backoff, Next.js `after()` background continuation, approval queue, and `/workspace/[orgSlug]/autonomous` console.
- **Persistent Gmail Inbox Monitoring (`0016` — Phase 4):**
  - Persistent database tables `gmail_watch_subscriptions` (`pubsub_push` / `polling`, `last_history_id`, `watch_expires_at`, `consecutive_failures`) and idempotent `gmail_push_events` (`pubsub_message_id` unique constraint) plus unique inbound message dedup index (`outreach_messages_org_dir_gmail_msg_uidx`) and `email_events.assignment_id` linkage.
  - Gmail Adapter extensions (`src/server/email/gmail-adapter.ts`): `watchGmailInbox`, `stopGmailWatch`, `getGmailProfile`, `listGmailHistoryMessages` (with `HistoryIdExpiredError` 404 detection), `decodePubSubPushNotification`, and RFC `Message-ID`/`In-Reply-To` extraction.
  - Persistent Inbox Monitor Engine (`src/server/email/inbox-monitor.ts`):
    - Thread-first correlation (`gmailThreadId` -> `outreach_messages`, fallback to `leads.public_email`) and assignment linkage (`autonomous_assignments.campaign_id`).
    - Automatic cancellation of obsolete pending `follow_up_tasks` (`follow_up_cancelled` event) and rejection marking on opt-outs/negative replies.
    - Deterministic `evaluateInboundReplyPolicy` with automated sender filtering (`noreply@`, `mailer-daemon@`), loop protection (`<= 2` auto-replies per thread), sensitive escalation detection (`escalation_decision`), supervised draft queueing (`send_routine_reply`), and policy-authorised automatic routine replies (`auto_reply_sent` with `idempotency_key: auto-reply:<id>`).
    - `runScheduledInboxMaintenance` renewing Pub/Sub watches expiring within 24h and executing resilient incremental polling across all connected Gmail accounts inside `GET /api/cron/orchestrator`.
  - Authenticated Pub/Sub push webhook (`POST /api/webhooks/gmail/push`) + workspace Watch & Delta Sync routes (`GET/POST /api/workspace/[orgSlug]/email/watch`, upgraded `POST /api/workspace/[orgSlug]/email/inbound`) + Persistent Inbox Monitor controls in `CampaignsClient.tsx`.

### B. Remaining Gaps (Phases 5–8)
1. **Autonomy Policies & Human Oversight UI Refinement (Phase 5):** Full cross-module escalation visibility, policy audit reporting, and granular override/cancellation ergonomics across campaigns, follow-ups, and autonomous ops.
2. **Persistent Memory & Execution Recovery Verification (Phase 6):** Expanded multi-step interruption recovery tests, checkpoint replay diagnostics, and idempotent send recovery validation.
3. **Environment Variables for Full Live Background Push & Polling:**
   - Optional Google Pub/Sub push requires `GMAIL_PUBSUB_TOPIC`, `GMAIL_PUBSUB_VERIFICATION_TOKEN` (`>= 16` chars), and `SUPABASE_SERVICE_ROLE_KEY`; without `GMAIL_PUBSUB_TOPIC`, the monitor cleanly falls back to resilient `historyId` polling via Cron + UI/assignment ticks.

### C. Completed Work (Phase 4)
- Applied SQL migration `supabase/migrations/0016_phase4_inbox_monitoring.sql` via Supabase `apply_migration`.
- Added Gmail watch/history/Pub/Sub helpers to `src/server/email/gmail-adapter.ts` and types to `src/types/platform.ts`.
- Upgraded `processInboundEmail` & `syncGmailInbox` in `src/server/campaigns/service.ts` with dedup, thread-first + assignment correlation, and auto follow-up cancellation.
- Created `src/server/email/inbox-monitor.ts` and wired `syncAccountInboxPersistent` into `src/server/autonomous/executor.ts`.
- Added `POST /api/webhooks/gmail/push`, `GET/POST /api/workspace/[orgSlug]/email/watch`, integrated `runScheduledInboxMaintenance` into `GET /api/cron/orchestrator`, and updated `/api/health`.
- Surfaced Persistent Inbox Monitor status, `historyId` cursor, Activate/Renew/Pause actions, and delta telemetry in `CampaignsClient.tsx` + `src/app/workspace/[orgSlug]/campaigns/page.tsx`.
- Added automated test suite `src/server/__tests__/phase4-inbox-monitoring.test.ts` and Pub/Sub webhook token check in `src/server/__tests__/phase9-readiness.test.ts`.

### D. Verification Results (Phase 4)
- `npm test`: **89/89 passed** across **27 suites** (`0` failed, `0` skipped).
- `npx tsc --noEmit`: **0 errors**.
- `npm run lint`: **0 errors/warnings**.
- `npm run build`: **Succeeded** cleanly (Next.js 16.5.3 Turbopack).
- Live local endpoint verification (`next start` on port `3103`): `GET /api/health` -> `200 healthy`, `POST /api/webhooks/gmail/push` -> `503` (fail-closed when token unset), `GET /api/workspace/medixdeck/email/watch` -> `401` unauthenticated.
- CSS check: `ZERO_FIXED_VH_VERIFIED`.
- Limitation noted: Live Google Pub/Sub `users.watch` push against Gmail OAuth could not run end-to-end in the sandbox without `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`GMAIL_PUBSUB_TOPIC` and an interactive Gmail OAuth grant; verified via unit/policy tests, schema application, build compilation, and webhook fail-closed runtime tests.

### E. Next Exact Implementation Step
Await user approval of completed **Phase 4**, then execute **Phase 5 — Autonomy Policies and Human Oversight** (comprehensive role-based execution policies, approval queue SLA/filtering & escalation routing across outreach/replies/follow-ups, rate limits, recipient validation, and campaign/assignment cancellation controls).
