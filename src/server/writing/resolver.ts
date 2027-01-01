import type {
  CorrespondenceType,
  ResolvedWritingStyle,
  WritingProfileAnalysisRecord,
  WritingProfileAssignmentRecord,
  WritingProfileRecord,
  WritingProfileRuleRecord,
} from "@/types/platform";

export const GENERAL_WRITING_GUIDELINES =
  "Write in clear, concise, professional, and respectful English. Avoid unsupported claims, jargon, and filler. Ground every factual statement in verified project or organisational evidence.";

export interface ProfileBundleForResolution {
  profile: WritingProfileRecord;
  analysis: WritingProfileAnalysisRecord | null;
  rules: WritingProfileRuleRecord[];
  assignments: WritingProfileAssignmentRecord[];
}

export function buildWritingStylePromptBlock(params: {
  tier: ResolvedWritingStyle["tier"];
  profile: WritingProfileRecord | null;
  analysis: WritingProfileAnalysisRecord | null;
  rules: WritingProfileRuleRecord[];
  taskInstructions?: string | null;
}): string {
  const sections: string[] = [
    `WRITING STYLE GOVERNANCE (Active source tier: ${params.tier}):`,
    `FACTUAL INTEGRITY GUARDRAIL: Never mechanically copy irrelevant facts or wording from reference samples, and never let stylistic guidance introduce unsupported organisational claims, traction, or metrics.`,
  ];

  if (params.taskInstructions && params.taskInstructions.trim()) {
    sections.push(
      `Task-Specific Instructions (Highest Priority):\n${params.taskInstructions.trim()}`
    );
  }

  if (params.profile) {
    sections.push(`Selected Writing Profile: "${params.profile.name}" (${params.profile.scope_type})`);
    if (params.profile.plain_text_instructions.trim()) {
      sections.push(
        `User/Organisational Instructions:\n${params.profile.plain_text_instructions.trim()}`
      );
    }
  } else if (!params.taskInstructions?.trim()) {
    sections.push(`General Writing Guidelines:\n${GENERAL_WRITING_GUIDELINES}`);
  }

  if (params.analysis) {
    const a = params.analysis;
    sections.push(
      [
        `Structured Style Parameters:`,
        a.summary ? `- Summary: ${a.summary}` : "",
        a.tone ? `- Tone: ${a.tone}` : "",
        a.formality ? `- Formality: ${a.formality}` : "",
        a.directness ? `- Directness: ${a.directness}` : "",
        a.sentence_length ? `- Sentence length: ${a.sentence_length}` : "",
        a.sentence_complexity
          ? `- Sentence complexity: ${a.sentence_complexity}`
          : "",
        a.paragraph_structure
          ? `- Paragraph structure: ${a.paragraph_structure}`
          : "",
        a.spelling_conventions
          ? `- Spelling conventions: ${a.spelling_conventions}`
          : "",
        a.examples_usage ? `- Examples usage: ${a.examples_usage}` : "",
        a.case_scenarios ? `- Case scenarios: ${a.case_scenarios}` : "",
        a.vocabulary?.length
          ? `- Preferred vocabulary: ${a.vocabulary.join(", ")}`
          : "",
        a.terminology?.length
          ? `- Preferred terminology: ${a.terminology.join(", ")}`
          : "",
        a.greetings?.length
          ? `- Typical greetings: ${a.greetings.join(" | ")}`
          : "",
        a.closings?.length
          ? `- Typical closings: ${a.closings.join(" | ")}`
          : "",
        a.preferred_formatting?.length
          ? `- Formatting: ${a.preferred_formatting.join("; ")}`
          : "",
        a.expressions_to_avoid?.length
          ? `- Expressions to AVOID: ${a.expressions_to_avoid.join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  const enabledRules = params.rules.filter((r) => r.is_enabled);
  if (enabledRules.length > 0) {
    sections.push(
      `Explicit Profile Rules:\n${enabledRules
        .map((r) => `- [${r.rule_category.toUpperCase()}] ${r.rule_text}`)
        .join("\n")}`
    );
  }

  return sections.join("\n\n");
}

/**
 * Deterministic 6-tier priority resolver (Section 14.4):
 * 0. Manual override (explicit writingProfileId selected by user)
 * 1. Task-specific instructions (+ correspondence_type assignment if matched)
 * 2. Campaign-specific profile
 * 3. Project-specific profile
 * 4. Organisation profile
 * 5. Personal profile (scoped to current userId)
 * 6. General writing guidelines
 */
export function selectWritingProfileByPriority(params: {
  bundles: ProfileBundleForResolution[];
  userId: string;
  campaignId?: string | null;
  projectId?: string | null;
  correspondenceType?: CorrespondenceType | null;
  manualOverrideProfileId?: string | null;
  taskInstructions?: string | null;
}): ResolvedWritingStyle {
  const active = params.bundles.filter((b) => b.profile.is_active);

  const pickFrom = (bundle: ProfileBundleForResolution | undefined, tier: ResolvedWritingStyle["tier"]): ResolvedWritingStyle => ({
    tier,
    profile: bundle?.profile ?? null,
    analysis: bundle?.analysis ?? null,
    rules: bundle?.rules ?? [],
    promptInstructionBlock: buildWritingStylePromptBlock({
      tier,
      profile: bundle?.profile ?? null,
      analysis: bundle?.analysis ?? null,
      rules: bundle?.rules ?? [],
      taskInstructions: params.taskInstructions,
    }),
  });

  // 0. Manual override
  if (params.manualOverrideProfileId) {
    const override = active.find(
      (b) => b.profile.id === params.manualOverrideProfileId
    );
    if (override) {
      return pickFrom(override, "manual_override");
    }
  }

  // Helper matching either explicit assignments OR intrinsic profile scope
  const findCampaignMatch = () =>
    params.campaignId
      ? active.find(
          (b) =>
            b.assignments.some(
              (a) =>
                a.scope_type === "campaign" &&
                a.target_campaign_id === params.campaignId
            ) ||
            (b.profile.scope_type === "campaign" &&
              b.profile.scope_entity_id === params.campaignId)
        )
      : undefined;

  const findCorrespondenceMatch = () =>
    params.correspondenceType
      ? active.find(
          (b) =>
            b.assignments.some(
              (a) =>
                a.scope_type === "correspondence_type" &&
                a.correspondence_type === params.correspondenceType
            ) ||
            (b.profile.scope_type === "correspondence_type" &&
              b.profile.correspondence_type === params.correspondenceType)
        )
      : undefined;

  const findProjectMatch = () =>
    params.projectId
      ? active.find(
          (b) =>
            b.assignments.some(
              (a) =>
                a.scope_type === "project" &&
                a.target_project_id === params.projectId
            ) ||
            (b.profile.scope_type === "project" &&
              b.profile.scope_entity_id === params.projectId)
        )
      : undefined;

  const findOrgMatch = () =>
    active.find(
      (b) =>
        b.assignments.some((a) => a.scope_type === "organisation") ||
        b.profile.scope_type === "organisation"
    );

  const findPersonalMatch = () =>
    active.find(
      (b) =>
        (b.assignments.some(
          (a) =>
            a.scope_type === "personal" &&
            (a.target_user_id === params.userId || a.target_user_id === null)
        ) ||
          b.profile.scope_type === "personal") &&
        (b.profile.owner_user_id === params.userId ||
          b.profile.owner_user_id === null)
    );

  // Order: Task-specific instructions -> Campaign -> Correspondence -> Project -> Org -> Personal -> General
  const campaignMatch = findCampaignMatch();
  const corrMatch = findCorrespondenceMatch();
  const projectMatch = findProjectMatch();
  const orgMatch = findOrgMatch();
  const personalMatch = findPersonalMatch();

  const chosen =
    campaignMatch ?? corrMatch ?? projectMatch ?? orgMatch ?? personalMatch;
  const chosenTier: ResolvedWritingStyle["tier"] = params.taskInstructions?.trim()
    ? "task_instructions"
    : campaignMatch
      ? "campaign"
      : corrMatch
        ? "correspondence_type"
        : projectMatch
          ? "project"
          : orgMatch
            ? "organisation"
            : personalMatch
              ? "personal"
              : "general_guidelines";

  return pickFrom(chosen, chosenTier);
}
