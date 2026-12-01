import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import {
  calculateTimeSavedPercent,
  runTenScenarioEvaluation,
} from "@/lib/evaluation/scenarios";
import { updateScenarioMeasurementSchema } from "@/lib/validations/ops";
import type { ScenarioEvaluationRecord } from "../../../../types/database";

const globalEvalStore = globalThis as typeof globalThis & {
  __proofopsEvalRecords?: Map<string, ScenarioEvaluationRecord>;
};

function getLocalEvalMap(): Map<string, ScenarioEvaluationRecord> {
  if (!globalEvalStore.__proofopsEvalRecords) {
    globalEvalStore.__proofopsEvalRecords = new Map();
  }
  return globalEvalStore.__proofopsEvalRecords;
}

async function loadExistingMap(organizationId: string): Promise<Map<string, ScenarioEvaluationRecord>> {
  const admin = createAdminClient();
  const map = new Map<string, ScenarioEvaluationRecord>(getLocalEvalMap());

  if (admin) {
    try {
      const { data, error } = await admin
        .from("scenario_evaluations")
        .select("*")
        .eq("organization_id", organizationId);

      if (!error && data) {
        for (const row of data as ScenarioEvaluationRecord[]) {
          map.set(row.scenario_code, row);
        }
      }
    } catch {
      // Ignore if Phase 2 migration not yet pushed
    }
  }
  return map;
}

export async function GET() {
  const session = await getAppSession();
  const existing = await loadExistingMap(session.organizationId);
  const result = await runTenScenarioEvaluation({
    organizationId: session.organizationId,
    existingMeasurements: existing,
  });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const existing = await loadExistingMap(session.organizationId);
    const result = await runTenScenarioEvaluation({
      organizationId: session.organizationId,
      existingMeasurements: existing,
    });

    const localMap = getLocalEvalMap();
    for (const rec of result.records) {
      localMap.set(rec.scenario_code, rec);
    }

    const admin = createAdminClient();
    let persisted = false;
    if (admin) {
      try {
        const { error } = await admin
          .from("scenario_evaluations")
          .upsert(result.records, { onConflict: "organization_id,scenario_code" });
        if (!error) persisted = true;
      } catch {
        // Fallback to local map
      }
    }

    // Optional body ignored cleanly if running default suite
    await request.text().catch(() => "");

    return NextResponse.json({
      ...result,
      persisted,
    });
  } catch (error) {
    console.error("POST /api/evaluation failed", error);
    return NextResponse.json({ error: "Unable to run 10-scenario evaluation" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAppSession();
    const parsed = updateScenarioMeasurementSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid measurement payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const existing = await loadExistingMap(session.organizationId);
    const current = existing.get(parsed.data.scenario_code);
    if (!current) {
      return NextResponse.json({ error: "Scenario code not found; run suite first" }, { status: 404 });
    }

    const updated: ScenarioEvaluationRecord = {
      ...current,
      manual_time_seconds:
        parsed.data.manual_time_seconds !== undefined
          ? parsed.data.manual_time_seconds
          : current.manual_time_seconds,
      ai_assisted_time_seconds:
        parsed.data.ai_assisted_time_seconds !== undefined
          ? parsed.data.ai_assisted_time_seconds
          : current.ai_assisted_time_seconds,
      verification_turnaround_seconds:
        parsed.data.verification_turnaround_seconds !== undefined
          ? parsed.data.verification_turnaround_seconds
          : current.verification_turnaround_seconds,
      notes: parsed.data.notes !== undefined ? parsed.data.notes : current.notes,
      updated_at: new Date().toISOString(),
    };

    getLocalEvalMap().set(updated.scenario_code, updated);

    const admin = createAdminClient();
    let persisted = false;
    if (admin) {
      try {
        const { error } = await admin
          .from("scenario_evaluations")
          .upsert(updated, { onConflict: "organization_id,scenario_code" });
        if (!error) persisted = true;
      } catch {
        // Fallback cleanly
      }
    }

    return NextResponse.json({
      record: updated,
      time_saved_percent: calculateTimeSavedPercent(
        updated.manual_time_seconds,
        updated.ai_assisted_time_seconds,
      ),
      persisted,
    });
  } catch (error) {
    console.error("PATCH /api/evaluation failed", error);
    return NextResponse.json({ error: "Unable to save measurement" }, { status: 500 });
  }
}
