import { describe, expect, it } from "@/test-utils/test-runner";
import { assignmentActionSchema } from "@/lib/validation/autonomous";
import { computeReadyTaskKeys } from "@/server/autonomous/decision-engine";
import {
  mergeUniqueEvidenceSources,
  normalizeAssignmentMemory,
} from "@/server/autonomous/executor";
import {
  buildOperationalMemorySnapshot,
  computeRetryBackoffSeconds,
} from "@/server/autonomous/orchestrator";
import { evaluateSendPreconditions } from "@/server/campaigns/guardrails";
import type {
  AutonomousApprovalQueueRecord,
  AutonomousAssignmentRecord,
  AutonomousTaskCheckpointRecord,
  AutonomousTaskRecord,
  OutreachMessageRecord,
} from "@/types/platform";

describe("Phase 6 Persistent Memory and Execution Recovery", () => {
  it("normalizes structured operational memory fields and deduplicates evidence sources", () => {
    const normalized = normalizeAssignmentMemory({
      instructions: "Focus on teaching hospitals in Lagos.",
      discoveredLeadIds: ["lead-1"],
      evidenceSources: [
        {
          leadId: "lead-1",
          company: "Lagos Teaching Hospital",
          url: "https://LUTH.org.ng/contact",
        },
      ],
      decisions: [
        {
          timestamp: "2027-01-01T10:00:00Z",
          taskKey: "discover_1",
          decision: "leads_discovered",
        },
      ],
      completedActions: ["assignment:planned", "discover_1:discovered_1"],
      errors: [
        {
          timestamp: "2027-01-01T10:05:00Z",
          taskKey: "verify_1",
          attempt: 1,
          error: "Timeout fetching website",
          recoverable: true,
        },
      ],
      recoveryAttempts: [
        {
          timestamp: "2027-01-01T10:07:00Z",
          workerId: "worker-1",
          reason: "stale_worker_lease_reclaimed",
          recoveredTaskKeys: ["verify_1"],
        },
      ],
    });

    expect(normalized.instructions).toBe("Focus on teaching hospitals in Lagos.");
    expect(normalized.evidenceSources.length).toBe(1);
    expect(normalized.decisions.length).toBe(1);
    expect(normalized.completedActions.length).toBe(2);
    expect(normalized.errors.length).toBe(1);
    expect(normalized.recoveryAttempts.length).toBe(1);

    const mergedEvidence = mergeUniqueEvidenceSources(normalized.evidenceSources, [
      {
        leadId: "lead-1",
        company: "Lagos Teaching Hospital",
        url: "https://luth.org.ng/contact",
      },
      {
        leadId: "lead-2",
        company: "Reddington Hospital",
        url: "https://reddingtonhospital.com/about",
      },
    ]);
    expect(mergedEvidence.length).toBe(2);
  });

  it("computes bounded exponential retry backoff windows up to 600s", () => {
    expect(computeRetryBackoffSeconds(1)).toBe(30);
    expect(computeRetryBackoffSeconds(2)).toBe(60);
    expect(computeRetryBackoffSeconds(3)).toBe(120);
    expect(computeRetryBackoffSeconds(4)).toBe(240);
    expect(computeRetryBackoffSeconds(5)).toBe(480);
    expect(computeRetryBackoffSeconds(6)).toBe(600);
    expect(computeRetryBackoffSeconds(10)).toBe(600);
  });

  it("resumes interrupted DAG tasks cleanly without re-running completed subtasks or violating retry backoff", () => {
    const now = Date.parse("2027-01-02T00:00:00Z");
    const tasks: Array<
      Pick<
        AutonomousTaskRecord,
        "task_key" | "status" | "depends_on_keys" | "next_retry_at" | "scheduled_for"
      >
    > = [
      {
        task_key: "discover_1",
        status: "completed",
        depends_on_keys: [],
        scheduled_for: "2027-01-01T23:50:00Z",
        next_retry_at: null,
      },
      {
        task_key: "verify_1",
        status: "ready", // recovered after stale lease
        depends_on_keys: ["discover_1"],
        scheduled_for: "2027-01-01T23:50:00Z",
        next_retry_at: "2027-01-02T00:01:00Z", // in future backoff window
      },
      {
        task_key: "draft_1",
        status: "pending",
        depends_on_keys: ["verify_1"],
        scheduled_for: "2027-01-01T23:50:00Z",
        next_retry_at: null,
      },
    ];

    // Before retry window expires, verify_1 waits and discover_1 is never re-run
    expect(computeReadyTaskKeys(tasks, now)).toEqual([]);

    // Once backoff elapses, verify_1 resumes without repeating discover_1
    const afterBackoff = Date.parse("2027-01-02T00:01:30Z");
    expect(computeReadyTaskKeys(tasks, afterBackoff)).toEqual(["verify_1"]);
  });

  it("prevents duplicate external email sends on crash recovery via idempotency and sent-state guards", () => {
    const alreadySentByStatus = evaluateSendPreconditions({
      message: {
        direction: "outbound",
        status: "sent",
        approved_at: "2027-01-01T12:00:00Z",
        recipient_email: "partnerships@luth.org.ng",
        gmail_message_id: null,
      },
      confirmSend: true,
      idempotencyKey: "auto-send:assign-1:msg-1",
    });
    expect(alreadySentByStatus.ok).toBe(false);
    if (!alreadySentByStatus.ok) {
      expect(alreadySentByStatus.code).toBe("ALREADY_SENT");
    }

    const alreadySentByProviderId = evaluateSendPreconditions({
      message: {
        direction: "outbound",
        status: "sending",
        approved_at: "2027-01-01T12:00:00Z",
        recipient_email: "partnerships@luth.org.ng",
        gmail_message_id: "gmail-msg-998877",
      },
      confirmSend: true,
      idempotencyKey: "auto-send:assign-1:msg-1",
    });
    expect(alreadySentByProviderId.ok).toBe(false);
    if (!alreadySentByProviderId.ok) {
      expect(alreadySentByProviderId.code).toBe("ALREADY_SENT");
    }

    expect(
      assignmentActionSchema.safeParse({
        action: "recover_interrupted",
        maxSteps: 3,
        reason: "Resume after transient worker crash",
      }).success
    ).toBe(true);
  });

  it("builds complete persistent operational memory snapshot independent of LLM chat history", () => {
    const assignment: AutonomousAssignmentRecord = {
      id: "assign-1",
      organisation_id: "org-1",
      project_id: "proj-1",
      created_by: "user-1",
      title: "MedixDeck Nigeria Institutional Partners",
      objective: "Research 10 hospitals and partner with decision makers.",
      constraints: {
        instructions: "Prioritise tertiary healthcare institutions.",
      },
      autonomy_mode: "supervised",
      allow_auto_send: false,
      status: "awaiting_approval",
      campaign_id: "camp-1",
      playbook_id: null,
      email_account_id: "acct-1",
      execution_plan: { goal_summary: "Find 10 partners", subtasks: [] },
      memory: {
        instructions: "Prioritise tertiary healthcare institutions.",
        discoveredLeadIds: ["lead-1", "lead-2"],
        qualifiedLeadIds: ["lead-1"],
        campaignId: "camp-1",
        draftedMessageIds: ["msg-2"],
        sentMessageIds: ["msg-1"],
        approvalIds: ["app-1"],
        lastSearchProvider: "gemini_google_search",
        evidenceSources: [
          {
            leadId: "lead-1",
            company: "LUTH",
            url: "https://luth.org.ng/about",
          },
        ],
        decisions: [
          {
            timestamp: "2027-01-01T09:00:00Z",
            taskKey: "discover_1",
            decision: "leads_discovered",
          },
        ],
        completedActions: ["assignment:planned"],
        errors: [],
        recoveryAttempts: [
          {
            timestamp: "2027-01-01T09:05:00Z",
            workerId: "worker-abc",
            reason: "stale_worker_lease_reclaimed",
            recoveredTaskKeys: ["draft_1"],
          },
        ],
        notes: [],
      },
      final_report: "# Executive Report\nVerified 2 partners.",
      error_message: null,
      replan_count: 0,
      recovery_attempts: 1,
      last_recovery_at: "2027-01-01T09:05:00Z",
      progress_pct: 80,
      started_at: "2027-01-01T09:00:00Z",
      completed_at: null,
      cancelled_at: null,
      last_heartbeat_at: "2027-01-01T09:10:00Z",
      created_at: "2027-01-01T09:00:00Z",
      updated_at: "2027-01-01T09:10:00Z",
    };

    const tasks: AutonomousTaskRecord[] = [
      {
        id: "t1",
        organisation_id: "org-1",
        assignment_id: "assign-1",
        task_key: "discover_1",
        parent_task_id: null,
        sequence_order: 1,
        task_type: "discover_leads",
        title: "Discover leads",
        instructions: "Find 10 hospitals",
        depends_on_keys: [],
        required_tools: [],
        input_payload: {},
        output_payload: {},
        status: "completed",
        attempt_count: 1,
        max_attempts: 3,
        recovery_count: 0,
        scheduled_for: "2027-01-01T09:00:00Z",
        next_retry_at: null,
        worker_id: null,
        lease_expires_at: null,
        idempotency_key: "task:assign-1:discover_1",
        last_error: null,
        last_error_at: null,
        started_at: "2027-01-01T09:00:00Z",
        completed_at: "2027-01-01T09:02:00Z",
        created_at: "2027-01-01T09:00:00Z",
        updated_at: "2027-01-01T09:02:00Z",
      },
      {
        id: "t2",
        organisation_id: "org-1",
        assignment_id: "assign-1",
        task_key: "compile_report",
        parent_task_id: null,
        sequence_order: 2,
        task_type: "compile_report",
        title: "Compile final report",
        instructions: "Compile report",
        depends_on_keys: ["discover_1"],
        required_tools: [],
        input_payload: {},
        output_payload: {},
        status: "failed",
        attempt_count: 3,
        max_attempts: 3,
        recovery_count: 1,
        scheduled_for: "2027-01-01T09:02:00Z",
        next_retry_at: null,
        worker_id: null,
        lease_expires_at: null,
        idempotency_key: "task:assign-1:compile_report",
        last_error: "Transient report write timeout",
        last_error_at: "2027-01-01T09:06:00Z",
        started_at: "2027-01-01T09:05:00Z",
        completed_at: null,
        created_at: "2027-01-01T09:00:00Z",
        updated_at: "2027-01-01T09:06:00Z",
      },
    ];

    const checkpoints: AutonomousTaskCheckpointRecord[] = [
      {
        id: "cp-1",
        organisation_id: "org-1",
        assignment_id: "assign-1",
        task_id: "t1",
        checkpoint_key: "task:discover_1:completed",
        phase: "research",
        decision_type: "leads_discovered",
        state_snapshot: { leadCount: 2 },
        evidence_refs: [
          {
            lead_id: "lead-2",
            company: "Evercare",
            url: "https://evercare.ng/contact",
          },
        ],
        created_at: "2027-01-01T09:02:00Z",
      },
    ];

    const approvals: AutonomousApprovalQueueRecord[] = [
      {
        id: "app-1",
        organisation_id: "org-1",
        project_id: "proj-1",
        assignment_id: "assign-1",
        task_id: null,
        action_type: "send_outreach_email",
        risk_category: "external_outreach_send",
        title: "Send outreach to LUTH",
        summary: "Approval needed",
        payload: {},
        status: "pending",
        requested_by: "user-1",
        decided_by: null,
        decided_at: null,
        decision_note: null,
        idempotency_key: "approval:assign-1:msg-2",
        created_at: "2027-01-01T09:04:00Z",
        updated_at: "2027-01-01T09:04:00Z",
      },
    ];

    const messages: OutreachMessageRecord[] = [
      {
        id: "msg-1",
        organisation_id: "org-1",
        project_id: "proj-1",
        campaign_id: "camp-1",
        campaign_lead_id: null,
        lead_id: "lead-1",
        email_account_id: "acct-1",
        direction: "outbound",
        subject: "Partnership with MedixDeck",
        body_text: "Hello LUTH",
        sender_email: "team@medixdeck.com",
        recipient_email: "partnerships@luth.org.ng",
        gmail_draft_id: null,
        gmail_message_id: "gmail-1",
        gmail_thread_id: "thread-1",
        idempotency_key: "auto-send:assign-1:msg-1",
        status: "sent",
        approved_by: "user-1",
        approved_at: "2027-01-01T09:03:00Z",
        sent_at: "2027-01-01T09:03:30Z",
        provider_error: null,
        writing_profile_id: null,
        created_by: "user-1",
        created_at: "2027-01-01T09:03:00Z",
        updated_at: "2027-01-01T09:03:30Z",
      },
      {
        id: "msg-2",
        organisation_id: "org-1",
        project_id: "proj-1",
        campaign_id: "camp-1",
        campaign_lead_id: null,
        lead_id: "lead-2",
        email_account_id: "acct-1",
        direction: "outbound",
        subject: "Partnership with MedixDeck",
        body_text: "Hello Evercare",
        sender_email: "team@medixdeck.com",
        recipient_email: "info@evercare.ng",
        gmail_draft_id: null,
        gmail_message_id: null,
        gmail_thread_id: null,
        idempotency_key: null,
        status: "draft",
        approved_by: null,
        approved_at: null,
        sent_at: null,
        provider_error: null,
        writing_profile_id: null,
        created_by: "user-1",
        created_at: "2027-01-01T09:03:10Z",
        updated_at: "2027-01-01T09:03:10Z",
      },
    ];

    const snapshot = buildOperationalMemorySnapshot({
      assignment,
      tasks,
      checkpoints,
      approvals,
      messages,
    });

    expect(snapshot.originalInstructions).toBe(
      "Prioritise tertiary healthcare institutions."
    );
    expect(snapshot.taskObjective).toBe(assignment.objective);
    expect(snapshot.researchFindingsCount).toBe(2);
    expect(snapshot.qualifiedFindingsCount).toBe(1);
    expect(snapshot.evidenceAndSources.length).toBe(2);
    expect(snapshot.decisions.length).toBe(1);
    expect(snapshot.communicationHistory.sentCount).toBe(1);
    expect(snapshot.communicationHistory.draftedCount).toBe(1);
    expect(snapshot.completedActions.map((a) => a.taskKey)).toEqual([
      "discover_1",
    ]);
    expect(snapshot.outstandingActions.map((a) => a.taskKey)).toEqual([
      "compile_report",
    ]);
    expect(snapshot.approvalRecords.length).toBe(1);
    expect(snapshot.errors.length).toBe(1);
    expect(snapshot.errors[0]?.error).toBe("Transient report write timeout");
    expect(snapshot.recoveryAttempts.length).toBe(1);
    expect(snapshot.finalResults.hasFinalReport).toBe(true);
  });
});
