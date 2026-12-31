export const ALL_PERMISSIONS = [
  "org.manage",
  "members.manage",
  "roles.manage",
  "theme.manage",
  "projects.create",
  "projects.manage",
  "documents.manage",
  "leads.manage",
  "campaigns.manage",
  "campaigns.send",
  "grants.manage",
  "grants.approve",
  "writing.manage",
  "reports.view",
  "audit.view",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number] | "*";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  default_organisation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  status: "active" | "archived";
  monthly_ai_token_limit: number;
  monthly_ai_budget_usd: number;
  settings: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  organisation_id: string;
  key: string;
  name: string;
  description: string;
  permissions: Permission[];
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganisationMember {
  id: string;
  organisation_id: string;
  user_id: string;
  role_id: string;
  status: "active" | "invited" | "suspended";
  invited_by: string | null;
  joined_at: string;
  created_at: string;
  updated_at: string;
  role?: Role;
  profile?: Pick<Profile, "id" | "email" | "full_name" | "avatar_url">;
}

export interface OrganisationInvitation {
  id: string;
  organisation_id: string;
  email: string;
  role_id: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  invited_by: string | null;
  expires_at: string;
  accepted_by: string | null;
  accepted_at: string | null;
  created_at: string;
  role?: Pick<Role, "id" | "key" | "name">;
}

export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type ProjectVisibility = "organisation" | "restricted";
export type ProjectMemberRole = "lead" | "contributor" | "viewer";

export interface Project {
  id: string;
  organisation_id: string;
  name: string;
  slug: string;
  description: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectMember {
  id: string;
  organisation_id: string;
  project_id: string;
  user_id: string;
  project_role: ProjectMemberRole;
  created_at: string;
  profile?: Pick<Profile, "id" | "email" | "full_name">;
}

export interface ThemeSettings {
  id?: string;
  organisation_id?: string;
  obsidian: string;
  charcoal: string;
  antique_gold: string;
  deep_antique_gold: string;
  champagne: string;
  ivory: string;
  muted_ivory: string;
  updated_by?: string | null;
  updated_at?: string;
}

export type IntegrationProvider =
  | "gmail"
  | "google_sheets"
  | "tavily"
  | "gemini"
  | "lark";

export interface OrganisationIntegration {
  id: string;
  organisation_id: string;
  provider: IntegrationProvider;
  status: "disconnected" | "connected" | "error" | "pending_config";
  config: Record<string, unknown>;
  last_verified_at: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  organisation_id: string;
  project_id: string | null;
  actor_user_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditLog {
  id: string;
  organisation_id: string | null;
  actor_user_id: string | null;
  event_type: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface UserOrganisationSummary {
  organisation: Organisation;
  role: Role;
  theme: ThemeSettings;
}

export type DocumentFormat =
  | "pdf"
  | "docx"
  | "pptx"
  | "xlsx"
  | "csv"
  | "google_sheet"
  | "png"
  | "jpeg"
  | "webp"
  | "json"
  | "markdown"
  | "text";

export type DocumentProcessingStatus =
  | "pending"
  | "extracting"
  | "ocr"
  | "normalising"
  | "chunking"
  | "embedding"
  | "ready"
  | "failed";

export interface DocumentRecord {
  id: string;
  organisation_id: string;
  project_id: string;
  title: string;
  file_name: string;
  mime_type: string;
  file_format: DocumentFormat;
  source_type: "upload" | "google_sheet" | "web" | "note";
  processing_status: DocumentProcessingStatus;
  processing_error: string | null;
  current_version_id: string | null;
  version_count: number;
  chunk_count: number;
  is_archived: boolean;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentVersionRecord {
  id: string;
  organisation_id: string;
  project_id: string;
  document_id: string;
  version_number: number;
  storage_bucket: string;
  storage_path: string;
  sha256_hash: string;
  byte_size: number;
  extracted_text: string;
  page_count: number | null;
  extraction_method: string;
  ocr_applied: boolean;
  extraction_metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
}

export interface DocumentChunkRecord {
  id: string;
  organisation_id: string;
  project_id: string;
  document_id: string;
  version_id: string;
  chunk_index: number;
  content: string;
  token_estimate: number;
  page_number: number | null;
  section_heading: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DocumentRetrievalMatch {
  chunk_id: string;
  document_id: string;
  version_id: string;
  document_title: string;
  file_name: string;
  file_format: DocumentFormat;
  page_number: number | null;
  section_heading: string | null;
  content: string;
  similarity: number;
}

export type ModelTier = "routine" | "reasoning" | "frontier";

export interface ConversationCitation {
  chunk_id: string;
  document_id: string;
  document_title: string;
  file_name: string;
  page_number: number | null;
  section_heading: string | null;
  similarity: number;
}

export interface ConversationRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  user_id: string;
  title: string;
  model_tier: ModelTier;
  last_interaction_id: string | null;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

export interface ConversationMessageRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  model: string | null;
  interaction_id: string | null;
  citations: ConversationCitation[];
  input_tokens: number;
  output_tokens: number;
  created_by: string | null;
  created_at: string;
}

export type PlaybookCategory =
  | "outreach"
  | "partnership"
  | "grant"
  | "research"
  | "operations";

export type PlaybookScenario =
  | "positive"
  | "negative"
  | "objection"
  | "no_response"
  | "request_for_information"
  | "follow_up";

export interface PlaybookBranchRule {
  next_stage: string;
  guidance: string;
}

export interface PlaybookStageRecord {
  id: string;
  organisation_id: string;
  playbook_version_id: string;
  stage_order: number;
  stage_key: string;
  name: string;
  instructions: string;
  required_inputs: string[];
  allowed_actions: string[];
  prohibited_actions: string[];
  requires_approval: boolean;
  completion_conditions: string[];
  branch_rules: Partial<Record<PlaybookScenario, PlaybookBranchRule>>;
  created_at: string;
  updated_at: string;
}

export interface PlaybookVersionRecord {
  id: string;
  organisation_id: string;
  playbook_id: string;
  version_number: number;
  summary: string;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  stages?: PlaybookStageRecord[];
}

export interface PlaybookRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  name: string;
  slug: string;
  description: string;
  category: PlaybookCategory;
  status: "draft" | "active" | "archived";
  current_version_id: string | null;
  version_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaybookRunHistoryItem {
  timestamp: string;
  actor_user_id: string;
  from_stage_key: string | null;
  to_stage_key: string;
  scenario?: PlaybookScenario;
  approved_by?: string | null;
  note?: string;
}

export interface PlaybookRunRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  playbook_id: string;
  playbook_version_id: string;
  current_stage_id: string | null;
  target_label: string;
  status: "in_progress" | "awaiting_approval" | "completed" | "halted";
  stage_data: Record<string, unknown>;
  history: PlaybookRunHistoryItem[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type LeadVerificationStatus =
  | "unverified"
  | "researched"
  | "verified"
  | "qualified"
  | "rejected";

export interface DecisionMakerInfo {
  name: string;
  role: string;
  source_url: string;
}

export interface LeadRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  company_name: string;
  normalized_domain: string | null;
  website: string | null;
  description: string;
  industry: string;
  location: string;
  public_email: string | null;
  email_source: string | null;
  opportunity: string;
  decision_maker_info: DecisionMakerInfo[];
  research_date: string | null;
  confidence: number;
  verification_status: LeadVerificationStatus;
  dedup_key: string;
  compatibility_score: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadSourceRecord {
  id: string;
  organisation_id: string;
  lead_id: string;
  provider: string;
  query: string;
  source_url: string;
  title: string;
  snippet: string;
  raw_metadata: Record<string, unknown>;
  researched_at: string;
  created_at: string;
}

export interface CompatibilityWeights {
  problem_fit: number;
  market_alignment: number;
  operational_readiness: number;
  impact_potential: number;
  compliance_risk: number;
}

export interface ScoreBreakdownItem {
  criterion: keyof CompatibilityWeights;
  label: string;
  score: number;
  weight: number;
  rationale: string;
}

export interface LeadAssessmentRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  lead_id: string;
  overall_score: number;
  weights: CompatibilityWeights;
  score_breakdown: ScoreBreakdownItem[];
  supporting_evidence: string[];
  opportunities: string[];
  risks: string[];
  missing_information: string[];
  next_actions: string[];
  model: string;
  assessed_by: string | null;
  created_at: string;
}



