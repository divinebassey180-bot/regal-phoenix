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

export type EmailProvider = "gmail";
export type EmailAccountStatus = "disconnected" | "connected" | "error";

export interface EmailAccountRecord {
  id: string;
  organisation_id: string;
  user_id: string;
  provider: EmailProvider;
  email_address: string;
  scopes: string[];
  status: EmailAccountStatus;
  token_expires_at: string | null;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export type CampaignStatus =
  | "draft"
  | "active"
  | "paused"
  | "completed"
  | "archived";

export interface CampaignRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  playbook_id: string | null;
  name: string;
  description: string;
  goal: string;
  status: CampaignStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OutreachStageRecord {
  id: string;
  organisation_id: string;
  campaign_id: string;
  stage_order: number;
  stage_key: string;
  name: string;
  instructions: string;
  requires_approval: boolean;
  created_at: string;
}

export type CampaignLeadStatus =
  | "assigned"
  | "drafted"
  | "approved"
  | "sent"
  | "replied"
  | "qualified"
  | "declined"
  | "completed";

export interface CampaignLeadRecord {
  id: string;
  organisation_id: string;
  campaign_id: string;
  lead_id: string;
  current_stage_key: string;
  status: CampaignLeadStatus;
  last_contacted_at: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  updated_at: string;
}

export type OutreachMessageDirection = "outbound" | "inbound";
export type OutreachMessageStatus =
  | "draft"
  | "gmail_draft_created"
  | "approved"
  | "sending"
  | "sent"
  | "failed"
  | "received";

export interface OutreachMessageRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  campaign_id: string | null;
  campaign_lead_id: string | null;
  lead_id: string | null;
  email_account_id: string | null;
  direction: OutreachMessageDirection;
  sender_email: string | null;
  recipient_email: string | null;
  subject: string;
  body_text: string;
  status: OutreachMessageStatus;
  idempotency_key: string | null;
  gmail_draft_id: string | null;
  gmail_message_id: string | null;
  gmail_thread_id: string | null;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  provider_error: string | null;
  writing_profile_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type EmailEventType =
  | "draft_created"
  | "approved"
  | "sent"
  | "send_failed"
  | "inbound_reply"
  | "classified"
  | "auto_reply_sent"
  | "escalated"
  | "follow_up_cancelled";

export type InboundSentiment =
  | "positive"
  | "neutral"
  | "negative"
  | "objection"
  | "info_request";

export interface EmailEventRecord {
  id: string;
  organisation_id: string;
  campaign_id: string | null;
  assignment_id?: string | null;
  lead_id: string | null;
  outreach_message_id: string | null;
  email_account_id: string | null;
  event_type: EmailEventType;
  gmail_message_id: string | null;
  gmail_thread_id: string | null;
  sentiment: InboundSentiment | null;
  intent: string | null;
  recommended_action: string | null;
  recommended_draft_subject: string | null;
  recommended_draft_body: string | null;
  raw_metadata: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
}

export type FollowUpTaskStatus = "pending" | "completed" | "cancelled";

export interface FollowUpTaskRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  campaign_id: string | null;
  lead_id: string | null;
  assigned_to: string | null;
  title: string;
  due_at: string;
  status: FollowUpTaskStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface GoogleOAuthConfigSummary {
  configured: boolean;
  source: "organisation" | "environment" | "none";
  clientIdPreview: string | null;
  redirectUri: string;
  redirectUriOverride: string | null;
  missing: string[];
  requiredScopes: string[];
}

export interface SpreadsheetRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  email_account_id: string | null;
  google_spreadsheet_id: string;
  title: string;
  spreadsheet_url: string;
  sheet_names: string[];
  selected_sheet: string | null;
  last_synced_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SheetImportStatus =
  | "previewed"
  | "importing"
  | "completed"
  | "failed"
  | "cancelled";

export interface LeadColumnMapping {
  company_name: string;
  website?: string;
  description?: string;
  industry?: string;
  location?: string;
  public_email?: string;
  opportunity?: string;
}

export interface StagedLeadImportRow {
  rowNumber: number;
  action: "new" | "merge" | "duplicate_in_sheet" | "invalid";
  existingLeadId: string | null;
  dedupKey: string | null;
  error: string | null;
  mapped: {
    company_name: string;
    website: string | null;
    description: string;
    industry: string;
    location: string;
    public_email: string | null;
    opportunity: string;
  };
}

export interface ImportJobRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  spreadsheet_id: string | null;
  sheet_name: string;
  target_entity: "leads";
  column_mapping: LeadColumnMapping;
  preview_summary: {
    totalRows: number;
    newCount: number;
    mergeCount: number;
    duplicateInSheetCount: number;
    invalidCount: number;
  };
  staged_rows: StagedLeadImportRow[];
  status: SheetImportStatus;
  total_rows: number;
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  error_count: number;
  error_details: Array<{ rowNumber: number; reason: string }>;
  created_by: string | null;
  approved_by: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ExportJobRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  spreadsheet_id: string | null;
  sheet_name: string | null;
  export_type: "leads" | "campaigns" | "followups" | "reports" | "csv";
  format: "google_sheets" | "csv";
  status: "pending" | "completed" | "failed";
  row_count: number;
  target_url: string | null;
  error_message: string | null;
  created_by: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface OperationalReportData {
  filters: {
    dateFrom: string | null;
    dateTo: string | null;
    projectId: string | null;
    campaignId: string | null;
  };
  leads: {
    total: number;
    qualified: number;
    rejected: number;
    unverified: number;
  };
  outreach: {
    emailsDrafted: number;
    emailsSent: number;
    replies: number;
    positiveResponses: number;
    negativeResponses: number;
    objectionResponses: number;
    infoRequestResponses: number;
    pendingResponses: number;
  };
  followUps: {
    due: number;
    pendingTotal: number;
    completed: number;
  };
  campaignOutcomes: Array<{
    campaignId: string;
    campaignName: string;
    status: string;
    assignedLeads: number;
    sentCount: number;
    repliedCount: number;
    qualifiedCount: number;
    declinedCount: number;
  }>;
  applications: {
    inProgress: number;
    submitted: number;
    successful: number;
    unsuccessful: number;
    missingInfoOpen: number;
  };
  aiUsage: {
    totalRequests: number;
    totalTokens: number;
    totalCostUsd: number;
    monthlyTokenLimit: number;
    monthlyBudgetUsd: number;
    byTaskType: Array<{
      taskType: string;
      requests: number;
      tokens: number;
      costUsd: number;
    }>;
  };
}

export type ApplicationProgrammeType =
  | "grant"
  | "accelerator"
  | "incubator"
  | "funding"
  | "competition"
  | "sponsorship"
  | "institutional";

export type ApplicationStatus =
  | "researching"
  | "screenshots_uploaded"
  | "questions_extracted"
  | "drafting"
  | "awaiting_information"
  | "under_review"
  | "ready_for_submission"
  | "submitted"
  | "successful"
  | "unsuccessful"
  | "withdrawn";

export type ApplicationIdentificationSource =
  | "screenshot"
  | "prompt"
  | "manual"
  | "url";

export interface ConsistencyConflictItem {
  category:
    | "financial_figures"
    | "dates"
    | "company_description"
    | "team_size"
    | "product_status"
    | "unsupported_traction"
    | "unsupported_claims"
    | "milestones";
  severity: "high" | "medium" | "low";
  summary: string;
  affectedQuestionIds: string[];
  recommendedResolution: string;
}

export interface ApplicationConsistencyReport {
  checkedAt: string | null;
  hasConflicts: boolean;
  overallStatus: "consistent" | "conflicts_detected" | "unchecked";
  conflicts: ConsistencyConflictItem[];
  notes: string;
}

export interface ApplicationProgrammeRecord {
  id: string;
  organisation_id: string;
  name: string;
  programme_type: ApplicationProgrammeType;
  official_url: string | null;
  description: string;
  eligibility_notes: string;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  programme_id: string | null;
  programme_name: string;
  programme_type: ApplicationProgrammeType;
  identification_confidence: number | null;
  identification_source: ApplicationIdentificationSource;
  identification_notes: string;
  application_url: string | null;
  status: ApplicationStatus;
  consistency_report: ApplicationConsistencyReport | Record<string, unknown>;
  working_facts: Record<string, string>;
  version_number: number;
  submitted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationScreenshotRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  application_id: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  mime_type: "image/png" | "image/jpeg" | "image/webp";
  byte_size: number;
  sha256: string;
  display_order: number;
  is_duplicate: boolean;
  duplicate_of_id: string | null;
  ocr_status: "pending" | "processing" | "completed" | "failed";
  raw_ocr_text: string;
  corrected_ocr_text: string | null;
  detected_programme_name: string | null;
  extracted_metadata: Record<string, unknown>;
  ocr_error: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationQuestionRecord {
  id: string;
  organisation_id: string;
  application_id: string;
  screenshot_id: string | null;
  page_number: number | null;
  section_name: string;
  question_order: number;
  question_text: string;
  instructions: string;
  word_limit: number | null;
  character_limit: number | null;
  is_required: boolean;
  multiple_choice_options: string[];
  created_at: string;
  updated_at: string;
}

export interface ApplicationAnswerRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  application_id: string;
  question_id: string;
  proposed_answer: string;
  final_answer: string;
  word_count: number;
  character_count: number;
  within_limits: boolean;
  confidence: number | null;
  evidence_sufficiency: "sufficient" | "partial" | "insufficient";
  unsupported_flags: string[];
  missing_info_summary: string;
  status: "draft" | "needs_info" | "edited" | "approved";
  model: string | null;
  writing_profile_id: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationEvidenceRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  application_id: string;
  answer_id: string;
  document_id: string | null;
  document_version_id: string | null;
  chunk_id: string | null;
  document_title: string;
  page_number: number | null;
  section_title: string | null;
  excerpt: string;
  similarity: number | null;
  created_at: string;
}

export interface ApplicationMissingInfoRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  application_id: string;
  question_id: string | null;
  missing_fact_key: string;
  targeted_question: string;
  explanation: string;
  resolution_type: "answered" | "no" | "not_applicable" | null;
  user_response: string | null;
  reusable_within_app: boolean;
  status: "open" | "resolved";
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationReviewRecord {
  id: string;
  organisation_id: string;
  application_id: string;
  reviewer_id: string | null;
  review_type: "answer_review" | "batch_approval" | "consistency_check";
  decision: "approved" | "changes_requested" | "flagged";
  notes: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ApplicationHistoryRecord {
  id: string;
  organisation_id: string;
  application_id: string;
  actor_user_id: string | null;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  summary: string;
  snapshot: Record<string, unknown>;
  created_at: string;
}

export type WritingProfileScopeType =
  | "personal"
  | "organisation"
  | "project"
  | "campaign"
  | "correspondence_type";

export type CorrespondenceType =
  | "email"
  | "follow_up"
  | "partnership_proposal"
  | "grant_application"
  | "accelerator_application"
  | "customer_correspondence"
  | "positive_response"
  | "negative_response"
  | "objection_handling"
  | "letter"
  | "report"
  | "internal";

export type WritingSampleType =
  | "approved_email"
  | "proposal"
  | "grant_answer"
  | "letter"
  | "report"
  | "general";

export type WritingRuleCategory =
  | "prefer"
  | "avoid"
  | "formatting"
  | "terminology"
  | "greeting"
  | "closing";

export interface WritingProfileRecord {
  id: string;
  organisation_id: string;
  owner_user_id: string | null;
  scope_type: WritingProfileScopeType;
  scope_entity_id: string | null;
  correspondence_type: CorrespondenceType | null;
  name: string;
  description: string;
  plain_text_instructions: string;
  is_active: boolean;
  current_version: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WritingProfileDocumentRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  file_name: string;
  mime_type: string;
  file_format: "pdf" | "docx" | "markdown" | "text";
  storage_bucket: string;
  storage_path: string;
  byte_size: number;
  sha256: string;
  extracted_text: string;
  extraction_status: "pending" | "completed" | "failed";
  extraction_error: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface WritingProfileSampleRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  source_document_id: string | null;
  title: string;
  sample_text: string;
  sample_type: WritingSampleType;
  word_count: number;
  created_by: string | null;
  created_at: string;
}

export interface WritingProfileRuleRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  rule_category: WritingRuleCategory;
  rule_text: string;
  is_enabled: boolean;
  created_by: string | null;
  created_at: string;
}

export interface WritingProfileAnalysisRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  version_number: number;
  vocabulary: string[];
  sentence_length: string;
  sentence_complexity: string;
  formality: string;
  tone: string;
  directness: string;
  paragraph_structure: string;
  terminology: string[];
  greetings: string[];
  closings: string[];
  examples_usage: string;
  case_scenarios: string;
  spelling_conventions: string;
  preferred_formatting: string[];
  expressions_to_avoid: string[];
  summary: string;
  raw_analysis: Record<string, unknown>;
  is_manually_edited: boolean;
  model: string | null;
  analyzed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WritingProfileAssignmentRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  scope_type: WritingProfileScopeType;
  target_project_id: string | null;
  target_campaign_id: string | null;
  target_user_id: string | null;
  correspondence_type: string | null;
  is_default: boolean;
  assigned_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WritingProfileVersionRecord {
  id: string;
  organisation_id: string;
  writing_profile_id: string;
  version_number: number;
  snapshot: Record<string, unknown>;
  change_summary: string;
  created_by: string | null;
  created_at: string;
}

export interface ResolvedWritingStyle {
  tier:
    | "manual_override"
    | "task_instructions"
    | "correspondence_type"
    | "campaign"
    | "project"
    | "organisation"
    | "personal"
    | "general_guidelines";
  profile: WritingProfileRecord | null;
  analysis: WritingProfileAnalysisRecord | null;
  rules: WritingProfileRuleRecord[];
  promptInstructionBlock: string;
}

export type AutonomyPolicyMode = "manual_only" | "supervised" | "policy_autonomous";
export type AssignmentAutonomyMode = "supervised" | "policy_autonomous";

export type AutonomousAssignmentStatus =
  | "planning"
  | "queued"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export type AutonomousTaskType =
  | "plan_objective"
  | "discover_leads"
  | "verify_and_score_leads"
  | "prepare_campaign"
  | "draft_outreach"
  | "execute_outreach"
  | "sync_inbox"
  | "evaluate_followups"
  | "reassess_plan"
  | "compile_report";

export type AutonomousTaskStatus =
  | "pending"
  | "ready"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled"
  | "skipped";

export type ApprovalActionType =
  | "send_outreach_email"
  | "send_routine_reply"
  | "send_followup_email"
  | "escalation_decision"
  | "replan_scope"
  | "partnership_confirmation";

export type ApprovalQueueStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executed"
  | "cancelled";

export interface AutonomyPolicyRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  mode: AutonomyPolicyMode;
  allow_autonomous_research: boolean;
  allow_autonomous_drafting: boolean;
  allow_autonomous_outreach_send: boolean;
  allow_autonomous_routine_reply: boolean;
  allow_autonomous_followup: boolean;
  max_emails_per_assignment: number;
  max_emails_per_day: number;
  max_followups_per_lead: number;
  min_compatibility_score: number;
  min_email_confidence: number;
  require_verified_email_source: boolean;
  require_human_approval_for: string[];
  blocked_domains: string[];
  allowed_recipient_domains: string[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlannedSubtaskSpec {
  task_key: string;
  task_type: AutonomousTaskType;
  title: string;
  instructions: string;
  depends_on_keys: string[];
  required_tools: string[];
  input_payload?: Record<string, unknown>;
}

export interface AssignmentExecutionPlan {
  goal_summary: string;
  target_lead_count: number;
  search_queries: string[];
  target_geography: string | null;
  target_industry: string | null;
  requires_outreach: boolean;
  requires_inbox_monitoring: boolean;
  requires_report: boolean;
  constraints: string[];
  planner_model?: string;
  planned_at?: string;
  subtasks: PlannedSubtaskSpec[];
}

export interface AutonomousMemoryEvidenceSource {
  leadId?: string;
  company: string;
  url: string;
  capturedAt?: string;
}

export interface AutonomousMemoryDecision {
  timestamp: string;
  taskKey: string;
  decision: string;
  detail?: string;
}

export interface AutonomousMemoryErrorEntry {
  timestamp: string;
  taskKey: string;
  attempt: number;
  error: string;
  recoverable: boolean;
  nextRetryAt?: string | null;
}

export interface AutonomousMemoryRecoveryAttempt {
  timestamp: string;
  workerId: string;
  reason: string;
  recoveredTaskKeys: string[];
}

export interface AutonomousAssignmentMemory {
  instructions: string | null;
  discoveredLeadIds: string[];
  qualifiedLeadIds: string[];
  campaignId: string | null;
  draftedMessageIds: string[];
  sentMessageIds: string[];
  approvalIds: string[];
  lastSearchProvider: string | null;
  evidenceSources: AutonomousMemoryEvidenceSource[];
  decisions: AutonomousMemoryDecision[];
  completedActions: string[];
  errors: AutonomousMemoryErrorEntry[];
  recoveryAttempts: AutonomousMemoryRecoveryAttempt[];
  notes: string[];
  [key: string]: unknown;
}

export interface OperationalMemorySnapshot {
  originalInstructions: string | null;
  taskObjective: string;
  executionPlan: AssignmentExecutionPlan | Record<string, unknown>;
  researchFindingsCount: number;
  qualifiedFindingsCount: number;
  evidenceAndSources: AutonomousMemoryEvidenceSource[];
  decisions: AutonomousMemoryDecision[];
  communicationHistory: {
    draftedCount: number;
    sentCount: number;
    inboundRepliesCount: number;
    messages: Array<{
      id: string;
      direction: string;
      status: string;
      recipient_email: string | null;
      subject: string;
      sent_at: string | null;
      gmail_message_id: string | null;
      gmail_thread_id: string | null;
      idempotency_key: string | null;
    }>;
  };
  completedActions: Array<{ taskKey: string; title: string; completedAt: string | null }>;
  outstandingActions: Array<{
    taskKey: string;
    title: string;
    status: string;
    attemptCount: number;
    maxAttempts: number;
    nextRetryAt: string | null;
  }>;
  approvalRecords: Array<{
    id: string;
    actionType: string;
    riskCategory: string;
    status: string;
    title: string;
    decidedAt: string | null;
  }>;
  errors: AutonomousMemoryErrorEntry[];
  recoveryAttempts: AutonomousMemoryRecoveryAttempt[];
  finalResults: {
    hasFinalReport: boolean;
    reportLength: number;
    completedAt: string | null;
  };
}

export interface AutonomousAssignmentRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  created_by: string;
  title: string;
  objective: string;
  constraints: Record<string, unknown>;
  autonomy_mode: AssignmentAutonomyMode;
  allow_auto_send: boolean;
  status: AutonomousAssignmentStatus;
  campaign_id: string | null;
  playbook_id: string | null;
  email_account_id: string | null;
  execution_plan: AssignmentExecutionPlan | Record<string, unknown>;
  memory: AutonomousAssignmentMemory | Record<string, unknown>;
  final_report: string | null;
  error_message: string | null;
  replan_count: number;
  recovery_attempts?: number;
  last_recovery_at?: string | null;
  progress_pct: number;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  last_heartbeat_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutonomousTaskRecord {
  id: string;
  organisation_id: string;
  assignment_id: string;
  task_key: string;
  parent_task_id: string | null;
  sequence_order: number;
  task_type: AutonomousTaskType;
  title: string;
  instructions: string;
  depends_on_keys: string[];
  required_tools: string[];
  input_payload: Record<string, unknown>;
  output_payload: Record<string, unknown>;
  status: AutonomousTaskStatus;
  attempt_count: number;
  max_attempts: number;
  recovery_count?: number;
  scheduled_for: string;
  next_retry_at: string | null;
  worker_id: string | null;
  lease_expires_at: string | null;
  idempotency_key: string | null;
  last_error: string | null;
  last_error_at?: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutonomousTaskCheckpointRecord {
  id: string;
  organisation_id: string;
  assignment_id: string;
  task_id: string | null;
  checkpoint_key: string;
  phase: string;
  decision_type: string;
  state_snapshot: Record<string, unknown>;
  evidence_refs: Array<Record<string, unknown>>;
  created_at: string;
}

export interface AutonomousApprovalQueueRecord {
  id: string;
  organisation_id: string;
  project_id: string | null;
  assignment_id: string | null;
  task_id: string | null;
  action_type: ApprovalActionType;
  risk_category: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  status: ApprovalQueueStatus;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export type GmailWatchMode = "pubsub_push" | "polling";
export type GmailWatchStatus =
  | "inactive"
  | "active"
  | "expiring_soon"
  | "expired"
  | "error";

export interface GmailWatchSubscriptionRecord {
  id: string;
  organisation_id: string;
  email_account_id: string;
  pubsub_topic: string | null;
  watch_mode: GmailWatchMode;
  status: GmailWatchStatus;
  last_history_id: string | null;
  watch_expires_at: string | null;
  last_notification_at: string | null;
  last_polled_at: string | null;
  last_renewed_at: string | null;
  consecutive_failures: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface GmailPushEventRecord {
  id: string;
  organisation_id: string | null;
  email_account_id: string | null;
  pubsub_message_id: string;
  email_address: string;
  history_id: string | null;
  status: "received" | "processing" | "processed" | "failed" | "ignored";
  messages_processed: number;
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
}


