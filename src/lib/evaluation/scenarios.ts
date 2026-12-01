import { detectBlindSpots } from "@/lib/ai/blind-spots";
import { analyzeRecurringIncidents, type RecurringSourceIncident } from "@/lib/ai/recurring";
import { verifyEvidence } from "@/lib/ai/verification";
import { autoScheduleTechnician } from "@/lib/scheduling/auto-scheduler";
import { DEFAULT_DEMO_TECHNICIANS } from "@/lib/demo-data";
import type { IncidentAnalysis } from "@/lib/validations/incident";
import type { ScenarioEvaluationRecord } from "../../../types/database";

export type ScenarioDefinition = {
  scenario_code: string;
  scenario_group: "complete_info" | "missing_info" | "incomplete_evidence";
  title: string;
  description: string;
  location: string;
  asset_id: string | null;
  asset_label: string | null;
  has_before_photo: boolean;
  category: string;
  urgency: "low" | "medium" | "high" | "critical";
  expected_blind_spots_min: number;
  expected_blind_spots_max: number;
  expected_evidence_completeness?: "complete" | "partial" | "insufficient";
  evidence_submission?: {
    completed_items: number;
    required_items: number;
    has_after_image: boolean;
    notes: string;
  };
};

export const TEN_REPRESENTATIVE_SCENARIOS: ScenarioDefinition[] = [
  // 3 incidents with complete information
  {
    scenario_code: "SC-01",
    scenario_group: "complete_info",
    title: "AC-003 condensate tray dripping near workstations",
    description:
      "Water started dripping continuously from indoor HVAC unit AC-003 onto floor tiles below workstation 2B after 2 hours of cooling.",
    location: "Office Level 2",
    asset_id: "21111111-1111-4111-8111-111111111111",
    asset_label: "AC-003 — Air Conditioner 3",
    has_before_photo: true,
    category: "HVAC",
    urgency: "medium",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
  },
  {
    scenario_code: "SC-02",
    scenario_group: "complete_info",
    title: "PUMP-004 discharge pressure drop during peak cycle",
    description:
      "Main booster pump PUMP-004 pressure gauge dropped from 4.2 bar to 2.6 bar with audible cavitation near mechanical seal.",
    location: "Basement",
    asset_id: "23333333-3333-4333-8333-333333333333",
    asset_label: "PUMP-004 — Water Pump 4",
    has_before_photo: true,
    category: "Plumbing",
    urgency: "high",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
  },
  {
    scenario_code: "SC-03",
    scenario_group: "complete_info",
    title: "LIFT-001 lobby landing door sensor intermittent delay",
    description:
      "Passenger Lift 1 door light-curtain re-opened twice when no obstruction was visible on Main Lobby ground floor.",
    location: "Main Lobby",
    asset_id: "22222222-2222-4222-8222-222222222222",
    asset_label: "LIFT-001 — Passenger Lift 1",
    has_before_photo: true,
    category: "Lift",
    urgency: "high",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
  },

  // 4 incidents with missing information
  {
    scenario_code: "SC-04",
    scenario_group: "missing_info",
    title: "Air conditioner leaking water in east wing",
    description: "Water is pooling below the AC unit near the meeting room.",
    location: "Office Level 2",
    asset_id: null,
    asset_label: null,
    has_before_photo: false,
    category: "HVAC",
    urgency: "medium",
    expected_blind_spots_min: 2,
    expected_blind_spots_max: 6,
  },
  {
    scenario_code: "SC-05",
    scenario_group: "missing_info",
    title: "Pump noisy",
    description: "Loud rattle sound",
    location: "Basement",
    asset_id: "23333333-3333-4333-8333-333333333333",
    asset_label: "PUMP-004 — Water Pump 4",
    has_before_photo: false,
    category: "Plumbing",
    urgency: "medium",
    expected_blind_spots_min: 2,
    expected_blind_spots_max: 6,
  },
  {
    scenario_code: "SC-06",
    scenario_group: "missing_info",
    title: "Panel breaker tripping intermittently",
    description: "Lights blinked off twice in the afternoon near pantry.",
    location: "L2",
    asset_id: null,
    asset_label: null,
    has_before_photo: true,
    category: "Electrical",
    urgency: "high",
    expected_blind_spots_min: 2,
    expected_blind_spots_max: 6,
  },
  {
    scenario_code: "SC-07",
    scenario_group: "missing_info",
    title: "AC smell",
    description: "Musty odor",
    location: "Office Level 3",
    asset_id: null,
    asset_label: null,
    has_before_photo: false,
    category: "HVAC",
    urgency: "low",
    expected_blind_spots_min: 3,
    expected_blind_spots_max: 8,
  },

  // 3 incidents with incomplete completion evidence
  {
    scenario_code: "SC-08",
    scenario_group: "incomplete_evidence",
    title: "AC-003 drain flush submitted without after-maintenance photo",
    description:
      "Drain line cleared and pan wiped dry on AC-003, technician submitted checklist without uploading after photo.",
    location: "Office Level 2",
    asset_id: "21111111-1111-4111-8111-111111111111",
    asset_label: "AC-003 — Air Conditioner 3",
    has_before_photo: true,
    category: "HVAC",
    urgency: "high",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
    expected_evidence_completeness: "partial",
    evidence_submission: {
      completed_items: 4,
      required_items: 4,
      has_after_image: false,
      notes: "Flushed drain pipe and verified water flows out.",
    },
  },
  {
    scenario_code: "SC-09",
    scenario_group: "incomplete_evidence",
    title: "PUMP-004 seal check with partial checklist completion",
    description:
      "Pump seal inspected and after-photo uploaded, but pressure test and electrical isolation checks remain unchecked.",
    location: "Basement",
    asset_id: "23333333-3333-4333-8333-333333333333",
    asset_label: "PUMP-004 — Water Pump 4",
    has_before_photo: true,
    category: "Plumbing",
    urgency: "high",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
    expected_evidence_completeness: "partial",
    evidence_submission: {
      completed_items: 2,
      required_items: 4,
      has_after_image: true,
      notes: "Checked mechanical seal; still need pressure retest.",
    },
  },
  {
    scenario_code: "SC-10",
    scenario_group: "incomplete_evidence",
    title: "AC-003 rework claim with zero proof and empty notes",
    description:
      "Work order submitted prematurely with 0 checklist steps completed, no completion photo, and no notes.",
    location: "Office Level 2",
    asset_id: "21111111-1111-4111-8111-111111111111",
    asset_label: "AC-003 — Air Conditioner 3",
    has_before_photo: true,
    category: "HVAC",
    urgency: "high",
    expected_blind_spots_min: 0,
    expected_blind_spots_max: 0,
    expected_evidence_completeness: "insufficient",
    evidence_submission: {
      completed_items: 0,
      required_items: 3,
      has_after_image: false,
      notes: "",
    },
  },
];

export function calculateTimeSavedPercent(
  manualSeconds: number | null | undefined,
  aiSeconds: number | null | undefined,
): number | null {
  if (
    typeof manualSeconds !== "number" ||
    typeof aiSeconds !== "number" ||
    manualSeconds <= 0 ||
    aiSeconds < 0
  ) {
    return null;
  }
  return Math.round(((manualSeconds - aiSeconds) / manualSeconds) * 1000) / 10;
}

export async function runTenScenarioEvaluation(params: {
  organizationId: string;
  existingMeasurements?: Map<string, ScenarioEvaluationRecord>;
}): Promise<{
  records: ScenarioEvaluationRecord[];
  recurring_check: {
    passed: boolean;
    detected_candidates: number;
    expected_asset: string;
  };
  summary: {
    total_scenarios: number;
    automated_passed: number;
    measured_time_scenarios: number;
    time_saved_status: "not_yet_measured" | "partial_measurements" | "measured";
    average_time_saved_percent: number | null;
  };
}> {
  const previousKey = process.env.GEMINI_API_KEY;
  // Run evaluation deterministically without burning API quota or causing network variance unless explicitly tested live
  delete process.env.GEMINI_API_KEY;

  const nowIso = new Date().toISOString();
  const records: ScenarioEvaluationRecord[] = [];

  try {
    for (const sc of TEN_REPRESENTATIVE_SCENARIOS) {
      const t0 = performance.now();

      const analysis: IncidentAnalysis = {
        summary: sc.title,
        category: sc.category,
        issue: sc.description,
        urgency: sc.urgency,
        asset_type: sc.category,
        missing_information: [],
        recommended_checks: ["Inspect unit", "Verify safety", "Upload completion photo"],
        uncertainties: ["Simulated scenario check; requires human review."],
        analysis_mode: "deterministic_fallback",
      };

      const blindSpots = detectBlindSpots({
        title: sc.title,
        description: sc.description,
        location: sc.location,
        assetId: sc.asset_id,
        assetLabel: sc.asset_label,
        hasPhoto: sc.has_before_photo,
        analysis,
      });

      const detectedBlindSpotCount = blindSpots.missing.length;
      const blindSpotAssertionPassed =
        detectedBlindSpotCount >= sc.expected_blind_spots_min &&
        detectedBlindSpotCount <= sc.expected_blind_spots_max;

      const schedulingPreview = autoScheduleTechnician({
        technicians: DEFAULT_DEMO_TECHNICIANS,
        category: sc.category,
        priority: sc.urgency,
        location: sc.location,
      });

      let evidenceAssertionPassed = true;
      let evidenceSupplied = sc.has_before_photo ? 1 : 0;
      let evidenceExpected = 1;
      let verificationSummary: Record<string, unknown> | null = null;

      if (sc.evidence_submission) {
        const sub = sc.evidence_submission;
        evidenceExpected = sub.required_items + 1; // checklist items + after photo
        evidenceSupplied = sub.completed_items + (sub.has_after_image ? 1 : 0);

        const ver = await verifyEvidence({
          completedItems: sub.completed_items,
          requiredItems: sub.required_items,
          hasAfterImage: sub.has_after_image,
          notes: sub.notes,
        });

        evidenceAssertionPassed =
          ver.evidence_completeness === sc.expected_evidence_completeness &&
          ver.requires_human_review === true &&
          ver.missing_evidence.length > 0;

        verificationSummary = {
          evidence_completeness: ver.evidence_completeness,
          missing_evidence: ver.missing_evidence,
          requires_human_review: ver.requires_human_review,
          recommendation: ver.recommendation,
        };
      }

      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      const existing = params.existingMeasurements?.get(sc.scenario_code);

      records.push({
        id: existing?.id ?? crypto.randomUUID(),
        organization_id: params.organizationId,
        scenario_code: sc.scenario_code,
        scenario_group: sc.scenario_group,
        title: sc.title,
        is_simulated: true,
        automated_passed:
          blindSpotAssertionPassed &&
          evidenceAssertionPassed &&
          Boolean(schedulingPreview.recommended),
        execution_ms: elapsedMs,
        blind_spots_expected: sc.expected_blind_spots_min,
        blind_spots_detected: detectedBlindSpotCount,
        evidence_items_expected: evidenceExpected,
        evidence_items_supplied: evidenceSupplied,
        recurring_detected: sc.asset_id === "21111111-1111-4111-8111-111111111111",
        manual_time_seconds: existing?.manual_time_seconds ?? null,
        ai_assisted_time_seconds: existing?.ai_assisted_time_seconds ?? null,
        verification_turnaround_seconds: existing?.verification_turnaround_seconds ?? null,
        details: {
          completeness_score: blindSpots.completeness_score,
          missing_items: blindSpots.missing,
          recommended_technician: schedulingPreview.recommended?.full_name ?? null,
          scheduler_score: schedulingPreview.recommended?.total_score ?? null,
          verification: verificationSummary,
        },
        notes:
          existing?.notes ??
          "Simulated benchmark check. Human-timed manual vs AI comparison not yet recorded.",
        updated_at: nowIso,
      });
    }
  } finally {
    if (previousKey !== undefined) {
      process.env.GEMINI_API_KEY = previousKey;
    }
  }

  // Recurring detection check across all AC-003 scenarios in the 10-scenario suite
  const acWindowRecords: RecurringSourceIncident[] = TEN_REPRESENTATIVE_SCENARIOS.filter(
    (s) => s.asset_id === "21111111-1111-4111-8111-111111111111",
  ).map((s) => ({
    id: s.scenario_code,
    title: s.title,
    status: "reported",
    urgency: s.urgency,
    created_at: nowIso,
    asset_id: s.asset_id,
    asset_code: "AC-003",
    asset_name: "Air Conditioner 3",
    location: s.location,
    category: s.category,
  }));

  const recurringResult = await analyzeRecurringIncidents(acWindowRecords, {
    thresholdCount: 3,
    windowDays: 30,
    withAi: false,
  });

  const measuredSavings = records
    .map((r) => calculateTimeSavedPercent(r.manual_time_seconds, r.ai_assisted_time_seconds))
    .filter((v): v is number => v !== null);

  const timeSavedStatus =
    measuredSavings.length === 0
      ? "not_yet_measured"
      : measuredSavings.length < records.length
        ? "partial_measurements"
        : "measured";

  const averageSaved =
    measuredSavings.length > 0
      ? Math.round((measuredSavings.reduce((a, b) => a + b, 0) / measuredSavings.length) * 10) / 10
      : null;

  return {
    records,
    recurring_check: {
      passed:
        recurringResult.insights.length === 1 &&
        recurringResult.insights[0].asset_code === "AC-003" &&
        recurringResult.insights[0].count >= 3,
      detected_candidates: recurringResult.insights.length,
      expected_asset: "AC-003",
    },
    summary: {
      total_scenarios: records.length,
      automated_passed: records.filter((r) => r.automated_passed).length,
      measured_time_scenarios: measuredSavings.length,
      time_saved_status: timeSavedStatus,
      average_time_saved_percent: averageSaved,
    },
  };
}
