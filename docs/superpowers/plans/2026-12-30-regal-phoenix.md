# Regal Phoenix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy **Regal Phoenix**, a dark-editorial personal digital portfolio and archive with a public Next.js showcase and a private Supabase-authenticated admin CMS.

**Architecture:** Next.js App Router with `@supabase/ssr` for server-rendered public pages (`/`, `/entries/[slug]`), on-demand `revalidatePath` for instant publishing, and a protected `/admin` dashboard backed by Supabase Postgres (with strict RLS), Supabase Auth (single admin), and Supabase Storage (`portfolio-media`).

**Tech Stack:** Next.js 15+ (App Router), TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, Vitest (unit tests), Vercel (hosting).

**Spec:** `/home/antigravity/docs/superpowers/specs/2026-12-30-regal-phoenix-design.md`

## Global Constraints

- Exact color palette: Antique Gold `#B08D57`, Deep Antique Gold `#92713D`, Obsidian `#0B0B0C`, Charcoal `#242426`, Champagne `#E6D5B8`, Ivory `#F3EFE6`, Muted Ivory `#D8D1C4`.
- Typography: `Sora` (headings/display) + `Inter` (body/UI) via `next/font/google`.
- Aesthetic: Premium editorial design, dark foundation, restrained antique-gold accents, generous whitespace, no excessive gradients or glowing effects.
- Identity: Pharmacy student and founder of Gen-GPT; do not make healthcare the entire identity; do not invent accomplishments, awards, clients, or qualifications.
- Security: RLS enabled on all `public` tables; never use `user_metadata` in RLS; never expose `service_role` key in frontend code or git; never hardcode admin passwords in source code.
- Admin account: `divinebassey180@gmail.com` provisioned in Supabase Auth and `public.admin_users`.

## Review Focus

- **Draft leakage:** Draft entries (`status = 'draft'`) must never appear on `/` or `/entries/[slug]` (even via direct slug URL) and must return 404 to public visitors.
- **Unauthorized admin access:** Unauthenticated visitors or non-admin authenticated users hitting `/admin` or invoking admin server actions must be redirected/rejected before any mutation runs.
- **External video URLs & malformed links:** Pasting YouTube (`watch?v=`, `youtu.be/`, `shorts/`), Vimeo, direct `.mp4`, or invalid URLs must safely parse or fall back without throwing runtime errors or XSS.
- **Slug collisions:** Creating two entries with the same title (or editing a title) must generate a unique slug cleanly without failing with a Postgres unique-constraint error.
- **Media replacement & cleanup:** Replacing or deleting a cover image or `entry_media` item in `/admin` must update the UI preview immediately and remove orphaned files from Supabase Storage where applicable.

---

### Task 1: Provision Supabase Project, GitHub Repo & Next.js Scaffold

**Files:**
- Create: `regal-phoenix/package.json`, `regal-phoenix/tsconfig.json`, `regal-phoenix/next.config.ts`, `regal-phoenix/src/app/layout.tsx`, `regal-phoenix/src/app/globals.css`, `regal-phoenix/.env.local`, `regal-phoenix/vitest.config.ts`

**Interfaces:**
- Produces: Initialized Next.js + Tailwind + Vitest workspace in `/home/antigravity/regal-phoenix`, connected to new GitHub repo `divinebassey180-bot/regal-phoenix` and new Supabase project with URL + publishable/anon key in `.env.local`.

- [ ] **Step 1: Create new Supabase project via MCP**
  Call `supabase:create_project` in organization `vercel_icfg_DJa7Jj4uxCeftKsfAKlFpyMM` with name `regal-phoenix` and region `us-east-1` (matching Vercel `iad1`). Wait until active and retrieve project URL (`get_project_url`) and publishable/anon key (`get_publishable_keys`).
- [ ] **Step 2: Create new GitHub repository and clone/initialize workspace**
  Call `create_github_repository` with name `regal-phoenix` (`private: false`, `auto_init: false`).
- [ ] **Step 3: Scaffold Next.js App Router + TypeScript + Tailwind CSS**
  Run `npx create-next-app@latest regal-phoenix --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --yes` in `/home/antigravity`, then install `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, and dev dependency `vitest`.
- [ ] **Step 4: Configure fonts, palette tokens, and `next.config.ts`**
  Configure `Sora` and `Inter` in `src/app/layout.tsx`, define Regal Phoenix CSS variables/theme tokens (`#0B0B0C`, `#242426`, `#B08D57`, `#92713D`, `#E6D5B8`, `#F3EFE6`, `#D8D1C4`) in `src/app/globals.css`, and add Supabase Storage hostname to `images.remotePatterns` in `next.config.ts`. Write `.env.local` (gitignored) with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or publishable key).
- [ ] **Step 5: Verify build & test runner**
  Run `npm run build` and `npx vitest --version` in `/home/antigravity/regal-phoenix`. Initialize git remote `origin` and commit initial scaffold.

---

### Task 2: Database Schema, RLS Policies, Storage Bucket & Admin Provisioning

**Files:**
- Create: `regal-phoenix/supabase/migrations/0001_initial_schema.sql`

**Interfaces:**
- Produces: Tables `admin_users`, `site_profile`, `categories`, `entries`, `entry_media`; function `public.is_admin()`; RLS policies; `portfolio-media` Storage bucket + policies; seeded categories (10) & `site_profile`; provisioned admin user `divinebassey180@gmail.com` in `auth.users` and `public.admin_users`.

- [ ] **Step 1: Write `supabase/migrations/0001_initial_schema.sql`**
  Define `admin_users`, `is_admin()`, `site_profile`, `categories`, `entries`, `entry_media`, indexes (`entries(status, section, sort_order)`, `entries(category_id)`, `entry_media(entry_id, sort_order)`), `updated_at` trigger, RLS policies (public `SELECT` on `site_profile`, `categories`, published `entries`, and `entry_media` of published entries; admin full CRUD via `public.is_admin()`), `portfolio-media` bucket + storage RLS policies, and seed data for `categories` and `site_profile`.
- [ ] **Step 2: Apply schema to the new Supabase project**
  Run SQL via Supabase MCP `execute_sql` (and save the migration file in `supabase/migrations/0001_initial_schema.sql`).
- [ ] **Step 3: Provision admin user `divinebassey180@gmail.com`**
  Create the Supabase Auth user for `divinebassey180@gmail.com` with the user-supplied password via Supabase Auth Admin API (using temporary env var in shell, never written to any file) and insert their `user_id` into `public.admin_users`.
- [ ] **Step 4: Run Supabase security & performance advisors**
  Call `supabase:get_advisors` (`type: "security"` and `type: "performance"`) and verify zero critical warnings. Verify `anon` can read `site_profile` & `categories`, and cannot insert/update `entries`.
- [ ] **Step 5: Commit migration file**
  Commit `supabase/migrations/0001_initial_schema.sql`.

---

### Task 3: Domain Types, Supabase SSR Clients, Auth Proxy & Utilities

**Files:**
- Create: `regal-phoenix/src/types/portfolio.ts`
- Create: `regal-phoenix/src/lib/supabase/client.ts`
- Create: `regal-phoenix/src/lib/supabase/server.ts`
- Create: `regal-phoenix/src/proxy.ts` (or `src/middleware.ts` depending on Next.js version installed — verify Next.js 15 vs 16 convention)
- Create: `regal-phoenix/src/lib/slug.ts`
- Create: `regal-phoenix/src/lib/video.ts`
- Test: `regal-phoenix/src/lib/__tests__/slug.test.ts`
- Test: `regal-phoenix/src/lib/__tests__/video.test.ts`

**Interfaces:**
- Produces:
  - Types: `SiteProfile`, `Category`, `Entry`, `EntryMedia`, `ExternalLink`, `EntryWithRelations`
  - `createBrowserSupabaseClient()` in `src/lib/supabase/client.ts`
  - `createServerSupabaseClient()` in `src/lib/supabase/server.ts`
  - `generateSlug(title: string): string` and `makeUniqueSlug(base: string, existingSlugs: string[]): string` in `src/lib/slug.ts`
  - `parseVideoUrl(url: string): { kind: 'youtube' | 'vimeo' | 'direct' | 'unknown'; embedUrl: string | null }` in `src/lib/video.ts`

- [ ] **Step 1: Write failing unit tests for `slug.ts` and `video.ts`**
  Test slug normalization, special characters, empty fallback, unique suffixing (`-2`, `-3`), and YouTube (`watch?v=`, `youtu.be/`, `shorts/`), Vimeo, `.mp4`/`.webm`, and invalid URLs.
- [ ] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run` -> Expected: FAIL (modules not found).
- [ ] **Step 3: Implement `src/types/portfolio.ts`, `src/lib/slug.ts`, `src/lib/video.ts`**
  Implement exact exported signatures and types.
- [ ] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run` -> Expected: PASS.
- [ ] **Step 5: Implement Supabase browser/server clients and Next.js session/admin proxy**
  Implement `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, and session refresh + `/admin` protection in `middleware.ts` / `proxy.ts` (allowing `/admin/login` unauthenticated, redirecting unauthenticated `/admin/*` to `/admin/login`).
- [ ] **Step 6: Commit**
  Commit types, utilities, tests, and Supabase client/proxy files.

---

### Task 4: Public Portfolio (`/` and `/entries/[slug]`)

**Files:**
- Create: `regal-phoenix/src/lib/queries/public.ts`
- Modify: `regal-phoenix/src/app/layout.tsx`
- Create: `regal-phoenix/src/app/page.tsx`
- Create: `regal-phoenix/src/app/entries/[slug]/page.tsx`
- Create: `regal-phoenix/src/components/public/Navbar.tsx`
- Create: `regal-phoenix/src/components/public/HeroSection.tsx`
- Create: `regal-phoenix/src/components/public/AboutSection.tsx`
- Create: `regal-phoenix/src/components/public/ProjectsSection.tsx`
- Create: `regal-phoenix/src/components/public/AchievementsSection.tsx`
- Create: `regal-phoenix/src/components/public/ExperienceSection.tsx`
- Create: `regal-phoenix/src/components/public/GallerySection.tsx`
- Create: `regal-phoenix/src/components/public/ContactSection.tsx`
- Create: `regal-phoenix/src/components/public/EntryDetailModal.tsx`
- Create: `regal-phoenix/src/components/public/MediaLightbox.tsx`
- Create: `regal-phoenix/src/components/public/Footer.tsx`

**Interfaces:**
- Consumes: `src/types/portfolio.ts`, `createServerSupabaseClient()`, `parseVideoUrl()`
- Produces: `getPublicPortfolioData()` and `getPublishedEntryBySlug(slug: string)` in `src/lib/queries/public.ts`, complete public homepage `/` and shareable `/entries/[slug]` with dynamic `generateMetadata`.

- [ ] **Step 1: Implement `src/lib/queries/public.ts`**
  Fetch `site_profile`, `categories`, published `entries` (ordered by `is_featured DESC, sort_order ASC, entry_date DESC NULLS LAST, created_at DESC`), and `entry_media` for published entries. `getPublishedEntryBySlug(slug)` must filter `status = 'published'` and return `null` for drafts.
- [ ] **Step 2: Build editorial layout & section components**
  Implement `Navbar` (with mobile drawer), `HeroSection` (`REGAL PHOENIX`, tagline, subtle antique-gold hairline, section jump links), `AboutSection` (roles + editable bio), `ProjectsSection` (category filters, chronological/curated sort toggle, featured badge, cover image, status, links, quick-view modal + `/entries/[slug]` link), `AchievementsSection` (chronological archive with category filter, date, media thumbnails, links), `ExperienceSection`, `GallerySection` (photo & video grid + `MediaLightbox`), `ContactSection` (Email, LinkedIn, GitHub, X), and `Footer`. Include refined editorial empty states when sections have zero published items.
- [ ] **Step 3: Build `src/app/page.tsx` and `src/app/entries/[slug]/page.tsx`**
  Wire `getPublicPortfolioData()` into `page.tsx` and `getPublishedEntryBySlug(slug)` into `entries/[slug]/page.tsx` with `notFound()` for missing/draft entries and `generateMetadata` for LinkedIn OpenGraph previews.
- [ ] **Step 4: Verify TypeScript & production build**
  Run `npx tsc --noEmit` and `npm run build` -> Expected: PASS with 0 errors.
- [ ] **Step 5: Commit**
  Commit public portfolio pages and components.

---

### Task 5: Admin Authentication (`/admin/login`) & Protected Dashboard Shell

**Files:**
- Create: `regal-phoenix/src/lib/auth/require-admin.ts`
- Create: `regal-phoenix/src/app/admin/login/page.tsx`
- Create: `regal-phoenix/src/app/admin/(protected)/layout.tsx`
- Create: `regal-phoenix/src/app/admin/(protected)/page.tsx`
- Create: `regal-phoenix/src/components/admin/AdminSidebar.tsx`

**Interfaces:**
- Consumes: `createServerSupabaseClient()`, `createBrowserSupabaseClient()`
- Produces: `requireAdmin()` server helper (verifies authenticated user exists in `admin_users`, otherwise redirects to `/admin/login` or throws Unauthorized in actions), `/admin/login` form, and `/admin` protected layout with navigation (`Entries`, `Categories`, `Profile & Contact`, `View Public Site`, `Logout`).

- [ ] **Step 1: Implement `requireAdmin()` in `src/lib/auth/require-admin.ts`**
  Checks `supabase.auth.getUser()` and queries `admin_users` for `user.id`.
- [ ] **Step 2: Build `/admin/login/page.tsx`**
  Dark-editorial login form (`email`, `password`), loading state, clear inline error state, and redirect to `/admin` on success.
- [ ] **Step 3: Build `/admin/(protected)/layout.tsx` and `AdminSidebar.tsx`**
  Server-side `requireAdmin()` gate, responsive sidebar/mobile header, logout action (`supabase.auth.signOut()` -> redirect `/admin/login`).
- [ ] **Step 4: Build `/admin/(protected)/page.tsx`**
  Overview + quick stats (Total, Published, Drafts, Featured, Categories) and direct `"Add New Entry"` CTA + `EntriesManager` entry point.
- [ ] **Step 5: Verify build & commit**
  Run `npx tsc --noEmit` and `npm run build`, then commit.

---

### Task 6: Admin Entries CMS, Media Uploads/Previews, Ordering & Revalidation

**Files:**
- Create: `regal-phoenix/src/lib/actions/entries.ts`
- Create: `regal-phoenix/src/components/admin/EntriesManager.tsx`
- Create: `regal-phoenix/src/components/admin/EntryEditor.tsx`
- Create: `regal-phoenix/src/app/admin/(protected)/entries/new/page.tsx`
- Create: `regal-phoenix/src/app/admin/(protected)/entries/[id]/page.tsx`

**Interfaces:**
- Consumes: `requireAdmin()`, `generateSlug()`, `makeUniqueSlug()`, `parseVideoUrl()`, `revalidatePath()`
- Produces: Server actions `createEntryAction`, `updateEntryAction`, `deleteEntryAction`, `togglePublishAction`, `toggleFeaturedAction`, `reorderEntryAction` — all guarded by `requireAdmin()`, updating Postgres + calling `revalidatePath('/')` and `revalidatePath('/entries/[slug]')`.

- [ ] **Step 1: Implement server actions in `src/lib/actions/entries.ts`**
  Implement full CRUD, unique slug generation, `entry_media` sync, Storage cleanup on entry/media deletion, and `revalidatePath` calls.
- [ ] **Step 2: Build `EntriesManager.tsx`**
  Filter by status (`All`, `Published`, `Draft`), section, category, and search query; inline `Publish/Unpublish` toggle, `Featured` toggle, `Move Up / Move Down` order controls, `Edit` link, and `Delete` with confirmation modal.
- [ ] **Step 3: Build `EntryEditor.tsx` + `/admin/entries/new` & `/admin/entries/[id]`**
  Clean form with Title, Section, Category (with inline quick-add), Status (`Draft` / `Published`), Project Status, Date, Summary, Description, Featured toggle; Cover Image upload to `portfolio-media` with instant preview + replace/remove; Additional Media uploader (multiple photos/videos to Storage) + external video URL adder with preview + caption + gallery toggle; Dynamic External Links (`Live Product`, `GitHub`, `Supporting Link`); loading, success, and error states.
- [ ] **Step 4: Verify TypeScript & build**
  Run `npx tsc --noEmit` and `npm run build`.
- [ ] **Step 5: Commit**
  Commit entries CMS and media upload/editor components.

---

### Task 7: Admin Categories & Profile/Contact Management

**Files:**
- Create: `regal-phoenix/src/lib/actions/categories.ts`
- Create: `regal-phoenix/src/lib/actions/profile.ts`
- Create: `regal-phoenix/src/app/admin/(protected)/categories/page.tsx`
- Create: `regal-phoenix/src/app/admin/(protected)/profile/page.tsx`
- Create: `regal-phoenix/src/components/admin/CategoriesManager.tsx`
- Create: `regal-phoenix/src/components/admin/ProfileEditor.tsx`

**Interfaces:**
- Consumes: `requireAdmin()`, `generateSlug()`, `revalidatePath()`
- Produces: Category CRUD actions + UI; `site_profile` update action + UI (brand name, tagline, hero intro, about heading/body, roles list, email, LinkedIn, GitHub, X, location).

- [ ] **Step 1: Implement `categories.ts` and `profile.ts` server actions**
  All guarded by `requireAdmin()` and calling `revalidatePath('/')`.
- [ ] **Step 2: Build `CategoriesManager.tsx` and `/admin/categories/page.tsx`**
  Add, rename, assign section group, reorder, and delete categories with clear feedback.
- [ ] **Step 3: Build `ProfileEditor.tsx` and `/admin/profile/page.tsx`**
  Editable fields for Hero, About, Roles (add/remove pills), and Contact links with save confirmation.
- [ ] **Step 4: Verify TypeScript & build**
  Run `npx tsc --noEmit` and `npm run build`.
- [ ] **Step 5: Commit**
  Commit categories and profile management.

---

### Task 8: End-to-End Verification, GitHub Push & Live Vercel Deployment

**Files:**
- Verify all routes, tests, build, live Supabase integration, and Vercel deployment.

- [ ] **Step 1: Run unit tests & production build**
  Run `npx vitest run` and `npm run build` -> Expected: All tests pass, build succeeds cleanly.
- [ ] **Step 2: Push repository to GitHub (`divinebassey180-bot/regal-phoenix`)**
  Push `main` branch (including design doc & plan) to `origin` after verifying `.env.local` is gitignored and no secrets are tracked.
- [ ] **Step 3: Deploy to Vercel & configure environment variables**
  Link/create Vercel project connected to `divinebassey180-bot/regal-phoenix`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and deploy to production.
- [ ] **Step 4: End-to-end verification in browser on live/dev server**
  Verify `/` renders Regal Phoenix aesthetic (Obsidian/Antique Gold/Ivory, Sora + Inter, mobile + desktop), `/admin` redirects to `/admin/login`, login with `divinebassey180@gmail.com` works, creating a Draft entry hides it from `/`, publishing makes it immediately visible on `/`, image upload & preview work, category filtering works, and logout works. Clean up any temporary test entry so the live portfolio starts clean without fabricated accomplishments.

---

## Self-Review

1. **Spec coverage:** Every section of the spec (Palette/Typography, Hero, About with pharmacy student + Gen-GPT, Projects/Products, Achievements, Experience, Media Gallery + Lightbox, Contact, Admin Login/Logout, Entries CRUD, Draft/Publish, Featured, Ordering, Media Upload/Preview + External Videos, Categories CRUD, Profile/Contact Editor, RLS, Storage, SEO/OpenGraph `/entries/[slug]`, Vercel Deployment) maps directly to Tasks 1–8.
2. **Step scan:** Every step specifies exact files, signatures, or commands and expected outcomes.
3. **Type consistency:** `SiteProfile`, `Category`, `Entry`, `EntryMedia`, `ExternalLink`, `is_admin()`, `requireAdmin()`, `portfolio-media` are consistent across Tasks 1–8.
4. **Review Focus:** All 5 failure modes (draft leakage, unauthorized admin access, external video URL parsing, slug collisions, media replacement/cleanup) are explicitly covered in Tasks 2, 3, 4, and 6.
5. **Proportion:** Concise, actionable, no code transcripts.
