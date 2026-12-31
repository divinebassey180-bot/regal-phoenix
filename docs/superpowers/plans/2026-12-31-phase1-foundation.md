# Phase 1 — Multi-Tenant Foundation Implementation Plan

> **For agentic workers:** Implementing Phase 1 systematically with test-first verification before advancing to Phase 2.

**Goal:** Deliver multi-tenant authentication, organisations (**MedixDeck**, **Dovoix Foundation**, **Gen-GPT**, plus user-created orgs), RBAC roles, team invitations, projects, organisation settings, usage limits, audit/activity logs, and live configurable appearance theme settings backed by Supabase RLS.

**Architecture:** Modular Next.js App Router (`src/server/` domain & security services + `/workspace` routes + `/api/workspace/*` route handlers) with Tailwind v4 CSS custom properties driven per-organisation from Supabase `theme_settings`. Existing public portfolio (`/`, `/entries/[slug]`) and `/admin` remain untouched.

**Tech Stack:** Next.js 16.5.3, React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3, Supabase Postgres 17 + Auth + RLS, Zod, Vitest.

**Spec:** Architecture & Roadmap artifact (`architecture-and-roadmap.md`).

---

### Task 1: Phase 1 Database Schema, RLS & Seed Migrations
- **Files:**
  - `supabase/migrations/0003_phase1_multi_tenant_foundation.sql`
  - `supabase/migrations/0004_phase1_seed_organisations.sql`
- **Verification:** Execute on live Supabase (`zokqiscwupvvvrqikuwk`), verify `pgvector` enabled, verify all tables have RLS enabled and FK indexes, verify `supabase:get_advisors` returns no new security/performance regressions, verify MedixDeck, Dovoix Foundation, and Gen-GPT exist with default roles, projects, and Regal Phoenix theme settings.

### Task 2: Server Security, Validation, Cryptography & Tenancy Core
- **Files:**
  - `src/types/platform.ts` — Multi-tenant domain types (`Profile`, `Organisation`, `Role`, `OrganisationMember`, `Project`, `ProjectMember`, `ThemeSettings`, `Permission`, etc.)
  - `src/lib/validation/phase1.ts` — Zod schemas for orgs, projects, roles, invitations, theme hex colours, usage limits
  - `src/lib/theme/tokens.ts` — Theme colour defaults, contrast/hex validation, CSS variable serialization
  - `src/server/security/crypto.ts` — AES-256-GCM encryption/decryption for OAuth secrets & SHA-256 token hashing for invitations
  - `src/server/security/audit.ts` — `recordAuditLog` and `recordActivityLog`
  - `src/server/auth/context.ts` — `getAuthenticatedUser`, `requireWorkspaceContext(orgSlug, requiredPermission?)`, `requireProjectAccess(...)` (never trusts client `organisation_id`)
- **Tests:** `src/lib/__tests__/phase1-validation.test.ts`, `src/server/__tests__/crypto.test.ts`, `src/server/__tests__/rbac.test.ts`

### Task 3: Auth Routes & Proxy Protection
- **Files:**
  - `src/proxy.ts` — Extend session refresh & unauthenticated redirects for `/workspace/*` alongside `/admin/*`
  - `src/app/login/page.tsx` — Unified sign-in / sign-up / password reset / invite-accept aware login screen
  - `src/app/auth/callback/route.ts` — Supabase PKCE code exchange callback
- **Verification:** Unauthenticated request to `/workspace` redirects to `/login`.

### Task 4: Multi-Tenant API & Server Actions
- **Files:**
  - `src/server/tenancy/service.ts` — Org creation (auto-seeding roles, theme, owner membership), org switching, team invitations + acceptance, member role updates/removal, project CRUD + project member assignment, org settings & usage limits, theme updates.
  - `src/app/api/workspace/organisations/route.ts` — `GET` user's orgs, `POST` create org
  - `src/app/api/workspace/[orgSlug]/projects/route.ts` & `[projectId]/route.ts`
  - `src/app/api/workspace/[orgSlug]/members/route.ts` & `invitations/route.ts`
  - `src/app/api/workspace/[orgSlug]/roles/route.ts`
  - `src/app/api/workspace/[orgSlug]/theme/route.ts`
  - `src/app/api/workspace/[orgSlug]/settings/route.ts`
  - `src/app/api/workspace/invitations/accept/route.ts`
- **Verification:** Unit tests + live Supabase RLS isolation tests proving cross-tenant access is denied at DB and server layers.

### Task 5: Enterprise Workspace UI & Dynamic Appearance Theme
- **Files:**
  - `src/components/workspace/WorkspaceThemeProvider.tsx` — Injects `--obsidian`, `--charcoal`, `--antique-gold`, `--deep-antique-gold`, `--champagne`, `--ivory`, `--muted-ivory` dynamically per active org without redeployment
  - `src/components/workspace/WorkspaceShell.tsx` — Persistent enterprise sidebar + top bar with Org Switcher (`MedixDeck`, `Dovoix Foundation`, `Gen-GPT`), Create Org modal, Project Switcher, Navigation (Overview, Projects, Knowledge Base, Leads, Playbooks, Campaigns, Grants & Applications, Writing Preferences, Reporting, Team & Roles, Appearance, Settings)
  - `src/app/workspace/page.tsx` — Resolves user's default/first org and redirects to `/workspace/[orgSlug]`
  - `src/app/workspace/[orgSlug]/layout.tsx` — Server-side `requireWorkspaceContext` + theme injection
  - `src/app/workspace/[orgSlug]/page.tsx` — Workspace Overview (active projects, usage quota meter, recent activity, module readiness)
  - `src/app/workspace/[orgSlug]/projects/page.tsx` — Project management & project member access control
  - `src/app/workspace/[orgSlug]/settings/team/page.tsx` — Team invitations, member list, role assignment, custom role permissions
  - `src/app/workspace/[orgSlug]/settings/appearance/page.tsx` — Live colour editor for all 7 palette tokens with validation, live preview, reset-to-default, persisted in Supabase
  - `src/app/workspace/[orgSlug]/settings/organisation/page.tsx` — Org details, AI token/budget quotas, integrations overview, audit log viewer
  - `src/app/workspace/invitations/[token]/page.tsx` — Secure invitation acceptance flow

### Task 6: Phase 1 Verification & Gate Check
- Run Vitest suite (unit + RLS isolation tests against live Supabase).
- Run `npm run lint`, `npx tsc --noEmit`, `npm run build`.
- Verify live rendering in headless/browser check if local dev server started.
