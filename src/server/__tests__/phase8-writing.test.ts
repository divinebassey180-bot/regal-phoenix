import { describe, expect, it } from "@/test-utils/test-runner";
import JSZip from "jszip";
import { extractDocumentContent } from "@/server/documents/extractor";
import {
  buildWritingStylePromptBlock,
  GENERAL_WRITING_GUIDELINES,
  selectWritingProfileByPriority,
  type ProfileBundleForResolution,
} from "@/server/writing/resolver";
import type {
  WritingProfileAnalysisRecord,
  WritingProfileAssignmentRecord,
  WritingProfileRecord,
  WritingProfileRuleRecord,
} from "@/types/platform";

function makeProfile(
  overrides: Partial<WritingProfileRecord> & { id: string; name: string }
): WritingProfileRecord {
  const now = new Date().toISOString();
  return {
    organisation_id: "org-1",
    owner_user_id: null,
    scope_type: "organisation",
    scope_entity_id: null,
    correspondence_type: null,
    description: "",
    plain_text_instructions: "",
    is_active: true,
    current_version: 1,
    created_by: "user-1",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeAnalysis(
  profileId: string,
  overrides: Partial<WritingProfileAnalysisRecord> = {}
): WritingProfileAnalysisRecord {
  return {
    id: `ana-${profileId}`,
    organisation_id: "org-1",
    writing_profile_id: profileId,
    version_number: 1,
    vocabulary: ["clear", "clinical"],
    sentence_length: "Short (12-16 words average)",
    sentence_complexity: "Simple declarative clauses",
    formality: "Executive professional",
    tone: "Direct, respectful, and purposeful",
    directness: "High",
    paragraph_structure: "2-3 sentences per paragraph",
    terminology: ["clinical pilot", "patient triage"],
    greetings: ["Dear Dr."],
    closings: ["Best regards,"],
    examples_usage: "Use concrete hospital deployment examples",
    case_scenarios: "Include 1 short diagnostic triage scenario where relevant",
    spelling_conventions: "British English",
    preferred_formatting: ["Short paragraphs", "Bulleted outcomes"],
    expressions_to_avoid: ["synergize", "disruptive paradigm"],
    summary: "Direct British English clinical voice without filler jargon.",
    raw_analysis: {},
    is_manually_edited: false,
    model: "gemini-2.5-flash",
    analyzed_by: "user-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeAssignment(
  profileId: string,
  overrides: Partial<WritingProfileAssignmentRecord>
): WritingProfileAssignmentRecord {
  return {
    id: `assign-${profileId}`,
    organisation_id: "org-1",
    writing_profile_id: profileId,
    scope_type: "organisation",
    target_project_id: null,
    target_campaign_id: null,
    target_user_id: null,
    correspondence_type: null,
    is_default: true,
    assigned_by: "user-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeRule(
  profileId: string,
  overrides: Partial<WritingProfileRuleRecord>
): WritingProfileRuleRecord {
  return {
    id: `rule-${profileId}-${Math.random().toString(36).slice(2, 6)}`,
    organisation_id: "org-1",
    writing_profile_id: profileId,
    rule_category: "prefer",
    rule_text: "Use simple English",
    is_enabled: true,
    created_by: "user-1",
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

function buildMinimalPdfBuffer(text: string): Buffer {
  const escaped = text.replace(/[()\\]/g, (m) => `\\${m}`);
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function buildMinimalDocxBuffer(text: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${text}</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("Phase 8 — Writing Style & Communication Intelligence", () => {
  const personalBundle: ProfileBundleForResolution = {
    profile: makeProfile({
      id: "prof-personal-u1",
      name: "User 1 Personal Style",
      scope_type: "personal",
      owner_user_id: "user-1",
      plain_text_instructions: "Short sentences only.",
    }),
    analysis: makeAnalysis("prof-personal-u1"),
    rules: [],
    assignments: [
      makeAssignment("prof-personal-u1", {
        scope_type: "personal",
        target_user_id: "user-1",
      }),
    ],
  };

  const orgBundle: ProfileBundleForResolution = {
    profile: makeProfile({
      id: "prof-org",
      name: "MedixDeck Organisational Voice",
      scope_type: "organisation",
      plain_text_instructions: "Use British English clinical precision.",
    }),
    analysis: makeAnalysis("prof-org"),
    rules: [
      makeRule("prof-org", {
        rule_category: "avoid",
        rule_text: "Do not use hyped marketing adjectives",
      }),
    ],
    assignments: [
      makeAssignment("prof-org", { scope_type: "organisation" }),
    ],
  };

  const projectBundle: ProfileBundleForResolution = {
    profile: makeProfile({
      id: "prof-proj",
      name: "MedixDeck Core Platform Project Voice",
      scope_type: "project",
      scope_entity_id: "proj-1",
    }),
    analysis: makeAnalysis("prof-proj"),
    rules: [],
    assignments: [
      makeAssignment("prof-proj", {
        scope_type: "project",
        target_project_id: "proj-1",
      }),
    ],
  };

  const corrBundle: ProfileBundleForResolution = {
    profile: makeProfile({
      id: "prof-grant-type",
      name: "Accelerator Evidence Voice",
      scope_type: "correspondence_type",
      correspondence_type: "grant_application",
    }),
    analysis: makeAnalysis("prof-grant-type"),
    rules: [],
    assignments: [
      makeAssignment("prof-grant-type", {
        scope_type: "correspondence_type",
        correspondence_type: "grant_application",
      }),
    ],
  };

  const campaignBundle: ProfileBundleForResolution = {
    profile: makeProfile({
      id: "prof-camp",
      name: "Q1 Clinical Pilot Campaign Voice",
      scope_type: "campaign",
      scope_entity_id: "camp-1",
    }),
    analysis: makeAnalysis("prof-camp"),
    rules: [],
    assignments: [
      makeAssignment("prof-camp", {
        scope_type: "campaign",
        target_campaign_id: "camp-1",
      }),
    ],
  };

  const allBundles = [
    personalBundle,
    orgBundle,
    projectBundle,
    corrBundle,
    campaignBundle,
  ];

  it("enforces deterministic 6-tier priority resolution", () => {
    // 0. Manual override wins over everything
    const manual = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      campaignId: "camp-1",
      projectId: "proj-1",
      correspondenceType: "grant_application",
      manualOverrideProfileId: "prof-personal-u1",
      taskInstructions: "Keep under 50 words.",
    });
    expect(manual.tier).toBe("manual_override");
    expect(manual.profile?.id).toBe("prof-personal-u1");

    // 1. Task instructions tier overrides label while applying best profile
    const taskSpecific = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      campaignId: "camp-1",
      projectId: "proj-1",
      taskInstructions: "Emphasise diagnostic turnaround time.",
    });
    expect(taskSpecific.tier).toBe("task_instructions");
    expect(taskSpecific.profile?.id).toBe("prof-camp");
    expect(taskSpecific.promptInstructionBlock).toContain(
      "Emphasise diagnostic turnaround time."
    );

    // 2. Campaign beats correspondence_type, project, org, personal
    const camp = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      campaignId: "camp-1",
      projectId: "proj-1",
      correspondenceType: "grant_application",
    });
    expect(camp.tier).toBe("campaign");
    expect(camp.profile?.id).toBe("prof-camp");

    // 3. Correspondence type beats project when no campaign
    const corr = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      projectId: "proj-1",
      correspondenceType: "grant_application",
    });
    expect(corr.tier).toBe("correspondence_type");
    expect(corr.profile?.id).toBe("prof-grant-type");

    // 4. Project beats org & personal
    const proj = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      projectId: "proj-1",
    });
    expect(proj.tier).toBe("project");
    expect(proj.profile?.id).toBe("prof-proj");

    // 5. Organisation beats personal when project/campaign don't match
    const org = selectWritingProfileByPriority({
      bundles: allBundles,
      userId: "user-1",
      projectId: "other-project",
    });
    expect(org.tier).toBe("organisation");
    expect(org.profile?.id).toBe("prof-org");

    // 6. Personal applies when only personal exists for user-1
    const personal = selectWritingProfileByPriority({
      bundles: [personalBundle],
      userId: "user-1",
    });
    expect(personal.tier).toBe("personal");
    expect(personal.profile?.id).toBe("prof-personal-u1");

    // 7. Falls back to general guidelines when nothing matches (e.g. user-2 with no org profile)
    const general = selectWritingProfileByPriority({
      bundles: [personalBundle],
      userId: "user-2",
    });
    expect(general.tier).toBe("general_guidelines");
    expect(general.profile).toBeNull();
    expect(general.promptInstructionBlock).toContain(GENERAL_WRITING_GUIDELINES);
  });

  it("skips disabled (is_active: false) writing profiles cleanly", () => {
    const disabledCampaign: ProfileBundleForResolution = {
      ...campaignBundle,
      profile: { ...campaignBundle.profile, is_active: false },
    };
    const resolved = selectWritingProfileByPriority({
      bundles: [disabledCampaign, projectBundle, orgBundle],
      userId: "user-1",
      campaignId: "camp-1",
      projectId: "proj-1",
    });
    expect(resolved.tier).toBe("project");
    expect(resolved.profile?.id).toBe("prof-proj");
  });

  it("embeds anti-fabrication factual integrity guardrails and full parameters in prompts", () => {
    const block = buildWritingStylePromptBlock({
      tier: "organisation",
      profile: orgBundle.profile,
      analysis: orgBundle.analysis,
      rules: orgBundle.rules,
      taskInstructions: "Avoid jargon",
    });
    expect(block).toContain("FACTUAL INTEGRITY GUARDRAIL");
    expect(block).toContain("MedixDeck Organisational Voice");
    expect(block).toContain("Expressions to AVOID: synergize, disruptive paradigm");
    expect(block).toContain("[AVOID] Do not use hyped marketing adjectives");
    expect(block).toContain("Avoid jargon");
  });

  it("actually extracts text from uploaded PDF and DOCX writing sample buffers", async () => {
    const pdfBuf = buildMinimalPdfBuffer(
      "MedixDeck concise clinical communication standard."
    );
    const pdfExtracted = await extractDocumentContent({
      format: "pdf",
      mimeType: "application/pdf",
      fileName: "medixdeck-voice.pdf",
      buffer: pdfBuf,
    });
    expect(pdfExtracted.fullText).toContain("MedixDeck concise clinical");

    const docxBuf = await buildMinimalDocxBuffer(
      "Dovoix Foundation impact reporting sample in plain English."
    );
    const docxExtracted = await extractDocumentContent({
      format: "docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileName: "dovoix-style.docx",
      buffer: docxBuf,
    });
    expect(docxExtracted.fullText).toContain(
      "Dovoix Foundation impact reporting sample in plain English."
    );
  });
});
