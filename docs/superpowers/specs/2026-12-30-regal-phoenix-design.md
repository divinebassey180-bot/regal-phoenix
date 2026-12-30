# Regal Phoenix — Personal Digital Portfolio & Archive Design

**Date:** 2026-12-30  
**Approach:** Approach A — Next.js App Router + `@supabase/ssr` + Tailwind CSS + Supabase (Postgres, Auth, Storage)

---

## 1. Intent & Why

**Regal Phoenix** is a continuously updated personal digital archive and professional portfolio—not a static template. It provides two connected environments:

1. **Public Portfolio (`/`):** A dark-editorial, mobile-first showcase designed especially for visitors arriving from LinkedIn, presenting an evolving record of ideas, projects, experiences, achievements, and media.
2. **Private Admin Dashboard (`/admin`):** A secure, code-free content management system where the owner can create, edit, draft, publish, unpublish, reorder, feature, and upload/manage photos and videos, with changes immediately reflected on the public site.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Communicate sophistication, intellectual discipline, quiet ambition, and understated luxury.
- Full end-to-end CMS functionality in `/admin` (entries, categories, profile/contact, media uploads & previews, draft/publish, ordering, featured flags).
- Fast mobile performance, clean SEO, and rich OpenGraph link previews for LinkedIn visitors.
- Strict security: Supabase Auth + Postgres Row Level Security (RLS), no exposed `service_role` keys, public reads restricted to `published` content.

### Non-Goals
- Multi-user or public account registration (single-administrator system).
- Public comments, likes, or social feeds.
- Long-form blogging engine beyond structured portfolio/archive entries.
- Fabricated accomplishments, awards, clients, or qualifications.

### Anti-Goals
- Generic AI aesthetics (excessive gradients, neon glows, decorative clutter).
- Framing healthcare/pharmacy as the owner's entire professional identity (must reflect both pharmacy student and founder of Gen-GPT, plus broader pursuits).
- Pretending backend features work without real Supabase connectivity and verification.

---

## 3. Brand Identity & Constraints

### Exact Color Palette
- **Obsidian (Primary Background):** `#0B0B0C`
- **Charcoal (Elevated Surfaces / Cards):** `#242426`
- **Antique Gold (Primary Accent):** `#B08D57`
- **Deep Antique Gold (Hover / Active Accent):** `#92713D`
- **Champagne (Subtle Highlights / Badges):** `#E6D5B8`
- **Ivory (Primary Text):** `#F3EFE6`
- **Muted Ivory (Secondary Text):** `#D8D1C4`

### Typography
- **Display / Headings:** `Sora` (via `next/font/google`)
- **Body / UI:** `Inter` (via `next/font/google`)

### Infrastructure, Repo & Hosting
- Dedicated **new Supabase project** (Postgres + Auth + Storage).
- Corresponding **new GitHub repository** under `divinebassey180-bot`.
- **Hosting:** Deployed live to **Vercel**, connected to the GitHub repository and Supabase project.
- **Admin Provisioning:** Single administrator account (`divinebassey180@gmail.com`) provisioned in Supabase Auth and linked in `admin_users` (never hardcoded in source).

---

## 4. Architecture & Data Model

### Tech Stack
- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS with custom design tokens matching the Regal Phoenix palette
- **Backend / Auth / Storage:** Supabase (`@supabase/supabase-js` + `@supabase/ssr`)
- **Cache Freshness:** On-demand `revalidatePath('/')` and `revalidatePath('/entries/[slug]')` triggered after admin mutations so published changes appear immediately on the public site.

### Database Schema (`public` schema, RLS enabled on all tables)

1. **`admin_users`**
   - `user_id` (`uuid`, PK, references `auth.users(id)` ON DELETE CASCADE)
   - `created_at` (`timestamptz`)
   - Helper function `public.is_admin()` (`SECURITY INVOKER`): returns `EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid()))`.

2. **`site_profile`** (Single-row configuration, `id = 1`)
   - `id` (`int`, PK, default `1`, check `id = 1`)
   - `brand_name` (`text`, default `'REGAL PHOENIX'`)
   - `tagline` (`text`, default `'An evolving record of ideas, projects, experiences and milestones.'`)
   - `hero_intro` (`text`)
   - `about_heading` (`text`)
   - `about_body` (`text`)
   - `roles` (`jsonb`, seeded with `["Pharmacy Student", "Founder, Gen-GPT"]`)
   - `email` (`text`, seeded with `'divinebassey180@gmail.com'`)
   - `linkedin_url` (`text`)
   - `github_url` (`text`)
   - `x_url` (`text`)
   - `location` (`text`)
   - `updated_at` (`timestamptz`)

3. **`categories`**
   - `id` (`uuid`, PK, default `gen_random_uuid()`)
   - `name` (`text`, unique, not null)
   - `slug` (`text`, unique, not null)
   - `section_group` (`text`, not null: `'projects' | 'achievements' | 'experience' | 'general'`)
   - `sort_order` (`int`, default `0`)
   - `created_at` (`timestamptz`)
   - Seeded with: `Projects`, `Products`, `Professional achievements`, `Academic achievements`, `Certifications`, `Experiences`, `Leadership`, `Events`, `Publications`, `Personal milestones`.

4. **`entries`**
   - `id` (`uuid`, PK, default `gen_random_uuid()`)
   - `title` (`text`, not null)
   - `slug` (`text`, unique, not null)
   - `summary` (`text`, not null default `''`)
   - `description` (`text`, not null default `''`)
   - `category_id` (`uuid`, FK -> `categories(id)` ON DELETE SET NULL)
   - `section` (`text`, not null: `'projects' | 'achievements' | 'experience'`)
   - `status` (`text`, not null default `'draft'`: `'draft' | 'published'`)
   - `project_status` (`text`, nullable: e.g. `'Completed' | 'In Progress' | 'Active' | 'Archived'`)
   - `entry_date` (`date`, nullable)
   - `cover_image_url` (`text`, nullable)
   - `cover_storage_path` (`text`, nullable)
   - `external_links` (`jsonb`, not null default `'[]'`: array of `{ label: string, url: string, kind: 'live' | 'github' | 'external' }`)
   - `is_featured` (`boolean`, not null default `false`)
   - `sort_order` (`int`, not null default `0`)
   - `created_at` (`timestamptz`)
   - `updated_at` (`timestamptz`)

5. **`entry_media`**
   - `id` (`uuid`, PK, default `gen_random_uuid()`)
   - `entry_id` (`uuid`, FK -> `entries(id)` ON DELETE CASCADE)
   - `media_type` (`text`, not null: `'image' | 'video'`)
   - `source_type` (`text`, not null: `'upload' | 'external'`)
   - `url` (`text`, not null)
   - `storage_path` (`text`, nullable)
   - `caption` (`text`, nullable)
   - `show_in_gallery` (`boolean`, not null default `true`)
   - `sort_order` (`int`, not null default `0`)
   - `created_at` (`timestamptz`)

### Row Level Security (RLS) & Storage
- **Public (`anon`, `authenticated`):** `SELECT` allowed on `site_profile`, `categories`, `entries` (`status = 'published'`), and `entry_media` (where parent entry has `status = 'published'`).
- **Admin (`authenticated` where `public.is_admin()` is true):** Full `SELECT, INSERT, UPDATE, DELETE` on `site_profile`, `categories`, `entries`, `entry_media`.
- **Storage Bucket (`portfolio-media`):** Public bucket using unguessable UUID object paths (`<entry_id>/<uuid>.<ext>`) so `next/image`, video streaming, and OpenGraph previews work at CDN speed; draft media URLs are never exposed in public queries. `INSERT`, `UPDATE`, `DELETE` on `storage.objects` restricted to `public.is_admin()`.

---

## 5. Public Portfolio (`/` & `/entries/[slug]`)

- **Navigation:** Minimalist top bar with `REGAL PHOENIX`, smooth-scroll section links (`About`, `Projects`, `Achievements`, `Experience`, `Gallery`, `Contact`), and a clean mobile menu.
- **Hero Section:** `REGAL PHOENIX` display heading, positioning statement (*"An evolving record of ideas, projects, experiences and milestones."*), subtle antique-gold hairline accent, and primary navigation cues.
- **About Section:** Driven by `site_profile`, highlighting your identity as a pharmacy student, founder of Gen-GPT, and broader intellectual/building pursuits.
- **Projects & Products:** Category filter pills, chronological / curated sort toggle, featured highlights, cover image, project status, summary, external/live/GitHub links, quick-view modal on `/`, and dedicated `/entries/[slug]` pages with dynamic OpenGraph metadata for LinkedIn sharing.
- **Achievements & Milestones:** Chronological archive with category filtering, dates, descriptions, supporting links, and attached media previews.
- **Experience & Activities:** Clean editorial layout for appointments, leadership roles, collaborations, and events.
- **Media Gallery:** Responsive visual grid of photos and videos (`show_in_gallery = true` from published entries) with a lightbox viewer for enlarged inspection and video playback.
- **Contact Section:** LinkedIn, Email, and optional links managed from the dashboard.
- **Empty States:** Graceful, understated editorial empty states when sections have no published entries yet—no fabricated accomplishments.

---

## 6. Private Admin Dashboard (`/admin`)

- **Authentication (`/admin/login`):** Email/password login via Supabase Auth. Unauthenticated requests to `/admin/*` redirect to `/admin/login`. Non-admin authenticated users are denied access.
- **Dashboard Shell:** Clean navigation for `Entries`, `Categories`, `Profile & Contact`, `Public Site ↗`, and `Logout`.
- **Entries Management:**
  - Filter by status (`All`, `Published`, `Draft`), section, or category; search by title.
  - Quick actions: `Add New Entry`, `Edit`, `Delete` (with confirmation), `Publish / Unpublish` toggle, `Featured` toggle, and order controls (`Move Up / Move Down` or numeric order).
- **Entry Editor (Create & Edit):**
  - Fields: Title, Section (`Projects`, `Achievements`, `Experience`), Category (with inline quick-create), Status (`Draft` / `Published`), Project Status, Date, Summary, Description, Featured checkbox.
  - **Cover Image:** File upload to Supabase Storage with instant local/remote preview, replace, and remove actions.
  - **Additional Media:** Upload multiple photos/videos OR add external video links (YouTube, Vimeo, direct MP4), with preview thumbnails, captions, gallery visibility toggle, and remove/replace.
  - **Links:** Dynamic list of external links (`Live Product`, `GitHub`, `Supporting Link`).
- **Categories Manager:** Create, rename, assign section group, reorder, and delete categories.
- **Profile & Contact Editor:** Edit brand tagline, hero intro, about heading/bio, roles, email, LinkedIn, GitHub, X, and location.

---

## 7. Builder Decisions & Left to Implementation

### Decisions Made
- **Public Storage Bucket (`portfolio-media`) with UUID paths:** Ensures fast `next/image` optimization, native HTML5 video streaming, and OpenGraph previews while keeping draft URLs unexposed.
- **Dedicated `/entries/[slug]` pages alongside homepage quick-view:** Enables shareable LinkedIn deep-links with dynamic OpenGraph metadata.
- **Clean initial `site_profile`:** Seeded with `REGAL PHOENIX`, `Pharmacy Student` & `Founder, Gen-GPT` roles, and `divinebassey180@gmail.com`—no fabricated accomplishments.

### Left to Implementation
- Exact Tailwind spacing scale, subtle motion transitions, and responsive breakpoints.
- Safe URL parsing/embedding for external video links (YouTube/Vimeo/MP4) and `next/image` `remotePatterns`.
- End-to-end verification of auth, RLS, CRUD, storage uploads, draft/publish visibility, and Vercel deployment.
