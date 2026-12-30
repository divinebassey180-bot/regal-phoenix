export type EntrySection = "projects" | "achievements" | "experience";
export type EntryStatus = "draft" | "published";
export type SectionGroup = EntrySection | "general";

export interface ExternalLink {
  label: string;
  url: string;
  kind: "live" | "github" | "external";
}

export interface SiteProfile {
  id: number;
  brand_name: string;
  tagline: string;
  hero_intro: string;
  about_heading: string;
  about_body: string;
  roles: string[];
  email: string;
  linkedin_url: string;
  github_url: string;
  x_url: string;
  location: string;
  profile_photo_url: string | null;
  profile_photo_storage_path: string | null;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  section_group: SectionGroup;
  sort_order: number;
  created_at: string;
}

export interface EntryMedia {
  id: string;
  entry_id: string;
  media_type: "image" | "video";
  source_type: "upload" | "external";
  url: string;
  storage_path: string | null;
  caption: string | null;
  show_in_gallery: boolean;
  sort_order: number;
  created_at: string;
}

export interface Entry {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  category_id: string | null;
  section: EntrySection;
  status: EntryStatus;
  project_status: string | null;
  entry_date: string | null;
  cover_image_url: string | null;
  cover_storage_path: string | null;
  external_links: ExternalLink[];
  is_featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EntryWithRelations extends Entry {
  category: Category | null;
  media: EntryMedia[];
}
