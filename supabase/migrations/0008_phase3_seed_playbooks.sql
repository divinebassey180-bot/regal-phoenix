-- Seed default operational playbooks for MedixDeck, Dovoix Foundation, and Gen-GPT.
-- For MedixDeck, explicitly enforces separate stages & gates for:
--   connection_accepted -> expressed_interest -> confirmed_partnership

DO $$
DECLARE
  v_admin_id uuid;
  v_medix_id uuid;
  v_dovoix_id uuid;
  v_gengpt_id uuid;
  v_pb_id uuid;
  v_ver_id uuid;
BEGIN
  SELECT user_id INTO v_admin_id FROM public.admin_users ORDER BY created_at ASC LIMIT 1;
  SELECT id INTO v_medix_id FROM public.organisations WHERE slug = 'medixdeck';
  SELECT id INTO v_dovoix_id FROM public.organisations WHERE slug = 'dovoix-foundation';
  SELECT id INTO v_gengpt_id FROM public.organisations WHERE slug = 'gen-gpt';

  -- 1. MedixDeck Clinical Partnership Playbook
  IF v_medix_id IS NOT NULL THEN
    INSERT INTO public.playbooks (organisation_id, name, slug, description, category, status, created_by)
    VALUES (
      v_medix_id,
      'MedixDeck Clinical Partnership Playbook',
      'medixdeck-clinical-partnership',
      'Structured B2B healthcare outreach preserving strict boundaries between connection acceptance, expressed interest, and confirmed partnership.',
      'partnership',
      'active',
      v_admin_id
    )
    ON CONFLICT (organisation_id, slug) DO NOTHING
    RETURNING id INTO v_pb_id;

    IF v_pb_id IS NOT NULL THEN
      INSERT INTO public.playbook_versions (organisation_id, playbook_id, version_number, summary, is_published, created_by)
      VALUES (v_medix_id, v_pb_id, 1, 'Initial MedixDeck partnership governance playbook', true, v_admin_id)
      RETURNING id INTO v_ver_id;

      UPDATE public.playbooks SET current_version_id = v_ver_id WHERE id = v_pb_id;

      INSERT INTO public.playbook_stages (
        organisation_id, playbook_version_id, stage_order, stage_key, name, instructions,
        required_inputs, allowed_actions, prohibited_actions, requires_approval, completion_conditions, branch_rules
      ) VALUES
      (
        v_medix_id, v_ver_id, 1, 'research_qualification', 'Research & Qualification',
        'Verify the clinic, pharmacy network, or health system profile using grounded public sources. Never fabricate contacts or clinical claims.',
        '["company_name","website","compatibility_score"]'::jsonb,
        '["research_company","score_compatibility","draft_intro"]'::jsonb,
        '["send_email","claim_partnership"]'::jsonb,
        false,
        '["Verified company profile and compatibility assessment attached"]'::jsonb,
        '{"positive":{"next_stage":"connection_accepted","guidance":"Proceed to introductory outreach draft."},"negative":{"next_stage":"halted","guidance":"Archive lead with clear rejection rationale."}}'::jsonb
      ),
      (
        v_medix_id, v_ver_id, 2, 'connection_accepted', 'Connection Accepted',
        'Contact accepted connection or acknowledged initial outreach. Keep messaging educational and exploratory—do NOT represent this stage as commercial interest or confirmed partnership.',
        '["contact_acknowledged"]'::jsonb,
        '["send_intro_context","share_overview","schedule_discovery"]'::jsonb,
        '["claim_confirmed_partnership","send_contract","announce_partner_logo"]'::jsonb,
        false,
        '["Introductory note sent and logged"]'::jsonb,
        '{"positive":{"next_stage":"expressed_interest","guidance":"Advance only when prospect explicitly asks for demo, pilot details, or next meeting."},"no_response":{"next_stage":"connection_accepted","guidance":"Schedule respectful single follow-up after 5 business days."},"negative":{"next_stage":"halted","guidance":"Mark declined and cease outreach."}}'::jsonb
      ),
      (
        v_medix_id, v_ver_id, 3, 'expressed_interest', 'Expressed Interest',
        'Prospect explicitly expressed interest in evaluating MedixDeck (demo, pilot scoping, or information request). Prepare grounded technical/clinical materials.',
        '["interest_evidence","discovery_notes"]'::jsonb,
        '["draft_discovery_reply","prepare_pilot_scope","request_human_approval"]'::jsonb,
        '["claim_confirmed_partnership","auto_sign_agreement"]'::jsonb,
        true,
        '["Discovery scope documented and human reviewer approved advancement"]'::jsonb,
        '{"positive":{"next_stage":"confirmed_partnership","guidance":"Requires explicit human approval and signed agreement evidence."},"request_for_information":{"next_stage":"expressed_interest","guidance":"Answer using verified MedixDeck project knowledge only."},"objection":{"next_stage":"expressed_interest","guidance":"Address clinical workflow or compliance concern with factual evidence."},"negative":{"next_stage":"halted","guidance":"Record loss reason cleanly."}}'::jsonb
      ),
      (
        v_medix_id, v_ver_id, 4, 'confirmed_partnership', 'Confirmed Partnership',
        'Formal partnership confirmed with signed agreement or documented executive commitment. AI cannot enter or claim this stage without verified human approval.',
        '["signed_agreement_ref","approval_record"]'::jsonb,
        '["onboarding_kickoff","log_partnership_milestone"]'::jsonb,
        '["unapproved_public_announcement"]'::jsonb,
        true,
        '["Signed agreement reference recorded and approved by owner/reviewer"]'::jsonb,
        '{"follow_up":{"next_stage":"confirmed_partnership","guidance":"Coordinate clinical onboarding checklist."}}'::jsonb
      );
    END IF;
  END IF;

  -- 2. Dovoix Foundation Institutional Grant Playbook
  IF v_dovoix_id IS NOT NULL THEN
    INSERT INTO public.playbooks (organisation_id, name, slug, description, category, status, created_by)
    VALUES (
      v_dovoix_id,
      'Dovoix Institutional Grant & Sponsorship Playbook',
      'dovoix-grant-sponsorship',
      'End-to-end preparation, factual verification, and human-reviewed submission workflow for institutional grants.',
      'grant',
      'active',
      v_admin_id
    )
    ON CONFLICT (organisation_id, slug) DO NOTHING
    RETURNING id INTO v_pb_id;

    IF v_pb_id IS NOT NULL THEN
      INSERT INTO public.playbook_versions (organisation_id, playbook_id, version_number, summary, is_published, created_by)
      VALUES (v_dovoix_id, v_pb_id, 1, 'Initial Dovoix Foundation grant governance playbook', true, v_admin_id)
      RETURNING id INTO v_ver_id;

      UPDATE public.playbooks SET current_version_id = v_ver_id WHERE id = v_pb_id;

      INSERT INTO public.playbook_stages (
        organisation_id, playbook_version_id, stage_order, stage_key, name, instructions,
        required_inputs, allowed_actions, prohibited_actions, requires_approval, completion_conditions, branch_rules
      ) VALUES
      (
        v_dovoix_id, v_ver_id, 1, 'eligibility_screening', 'Eligibility & Alignment Screening',
        'Verify programme mission fit, geography, funding caps, and deadlines before drafting.',
        '["programme_url","deadline"]'::jsonb,
        '["extract_requirements","check_evidence"]'::jsonb,
        '["fabricate_metrics","submit_application"]'::jsonb,
        false,
        '["Eligibility confirmed"]'::jsonb,
        '{"positive":{"next_stage":"evidence_drafting","guidance":"Begin grounded answer drafting."},"negative":{"next_stage":"halted","guidance":"Skip misaligned grant."}}'::jsonb
      ),
      (
        v_dovoix_id, v_ver_id, 2, 'evidence_drafting', 'Evidence & Consistency Review',
        'Draft answers strictly from Dovoix project documents, resolve missing facts, and run cross-question consistency checks.',
        '["consistency_check_passed"]'::jsonb,
        '["generate_answers","flag_missing_info","export_pack"]'::jsonb,
        '["auto_submit"]'::jsonb,
        true,
        '["Human reviewer signed off final answer pack"]'::jsonb,
        '{"request_for_information":{"next_stage":"evidence_drafting","guidance":"Collect missing beneficiary or budget facts from human operator."}}'::jsonb
      );
    END IF;
  END IF;

  -- 3. Gen-GPT Pilot & Accelerator Playbook
  IF v_gengpt_id IS NOT NULL THEN
    INSERT INTO public.playbooks (organisation_id, name, slug, description, category, status, created_by)
    VALUES (
      v_gengpt_id,
      'Gen-GPT AI Pilot & Enterprise Discovery Playbook',
      'gen-gpt-pilot-discovery',
      'Qualification, technical scoping, and pilot approval workflow for Gen-GPT AI solutions.',
      'outreach',
      'active',
      v_admin_id
    )
    ON CONFLICT (organisation_id, slug) DO NOTHING
    RETURNING id INTO v_pb_id;

    IF v_pb_id IS NOT NULL THEN
      INSERT INTO public.playbook_versions (organisation_id, playbook_id, version_number, summary, is_published, created_by)
      VALUES (v_gengpt_id, v_pb_id, 1, 'Initial Gen-GPT pilot discovery playbook', true, v_admin_id)
      RETURNING id INTO v_ver_id;

      UPDATE public.playbooks SET current_version_id = v_ver_id WHERE id = v_pb_id;

      INSERT INTO public.playbook_stages (
        organisation_id, playbook_version_id, stage_order, stage_key, name, instructions,
        required_inputs, allowed_actions, prohibited_actions, requires_approval, completion_conditions, branch_rules
      ) VALUES
      (
        v_gengpt_id, v_ver_id, 1, 'lead_discovery', 'Lead Discovery & Fit',
        'Research prospect AI readiness and operational bottlenecks.',
        '["company_name","compatibility_score"]'::jsonb,
        '["research_company","draft_outreach"]'::jsonb,
        '["send_without_approval"]'::jsonb,
        false,
        '["Fit score documented"]'::jsonb,
        '{"positive":{"next_stage":"pilot_scoping","guidance":"Draft tailored pilot proposal."}}'::jsonb
      ),
      (
        v_gengpt_id, v_ver_id, 2, 'pilot_scoping', 'Pilot Scoping & Approval',
        'Confirm technical scope, success criteria, and obtain human approval before external commitment.',
        '["pilot_scope","approval_record"]'::jsonb,
        '["prepare_proposal","request_human_approval"]'::jsonb,
        '["make_unverified_sla_claims"]'::jsonb,
        true,
        '["Approved pilot scope ready"]'::jsonb,
        '{"objection":{"next_stage":"pilot_scoping","guidance":"Clarify security & deployment boundaries."}}'::jsonb
      );
    END IF;
  END IF;
END;
$$;
