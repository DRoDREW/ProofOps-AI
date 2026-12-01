import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import {
  loadIntegrationConfigs,
  loadTechniciansAndGps,
  recordIntegrationEvent,
} from "@/lib/database/ops-store";
import { ingestExternalIncident } from "@/lib/integrations/ingest";
import { autoScheduleTechnician } from "@/lib/scheduling/auto-scheduler";
import { iotTelemetrySchema } from "@/lib/validations/ops";

export async function GET() {
  const session = await getAppSession();
  const { events, live } = await loadIntegrationConfigs(session.organizationId);
  return NextResponse.json({
    events: events.filter((e) => e.provider === "iot"),
    live,
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const parsed = iotTelemetrySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid IoT telemetry payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { sensor_id, asset_code, metric, value, unit, threshold, location, auto_schedule } =
      parsed.data;
    const breached = value > threshold;

    if (!breached) {
      const event = await recordIntegrationEvent({
        organizationId: session.organizationId,
        provider: "iot",
        direction: "inbound",
        eventType: "telemetry_heartbeat",
        status: "processed",
        externalRef: sensor_id,
        payload: { sensor_id, asset_code, metric, value, unit, threshold, breached: false },
      });

      return NextResponse.json({
        breached: false,
        message: `Telemetry within threshold (${value} ${unit} <= ${threshold} ${unit}).`,
        event,
      });
    }

    const ingested = await ingestExternalIncident({
      organizationId: session.organizationId,
      actorId: session.userId,
      actorName: `IoT Sensor ${sensor_id}`,
      actorRole: "iot_gateway",
      source: "iot",
      title: `IoT Alert on ${asset_code}: ${metric} (${value} ${unit})`,
      description: `Automated sensor ${sensor_id} on ${asset_code} exceeded threshold (${value} ${unit} > ${threshold} ${unit}). Field photo and physical inspection required.`,
      location,
      assetCode: asset_code,
      hasPhoto: false,
    });

    let autoAssignedTechnician: { id: string; name: string; score: number } | null = null;
    let linkedWorkOrderId: string | null = null;

    if (auto_schedule && ingested.persisted) {
      const admin = createAdminClient();
      const { technicians } = await loadTechniciansAndGps(session.organizationId);
      const priority =
        ingested.analysis.urgency === "critical" || ingested.analysis.urgency === "high"
          ? ingested.analysis.urgency
          : "high";

      const plan = autoScheduleTechnician({
        technicians,
        category: ingested.analysis.category,
        priority,
        location: ingested.location,
      });

      if (admin && plan.recommended) {
        const { data: wo } = await admin
          .from("work_orders")
          .insert({
            organization_id: session.organizationId,
            incident_id: ingested.incidentId,
            assigned_technician_id: plan.recommended.technician_id,
            assignment_mode: "auto_iot",
            title: `IoT Dispatch: Inspect ${asset_code} (${metric})`,
            instructions: `Sensor ${sensor_id} recorded ${value} ${unit} (threshold ${threshold} ${unit}). Inspect equipment, take before/after photos, and complete checklist.`,
            priority,
            status: "assigned",
            scheduled_start: plan.scheduled_start,
            due_at: plan.due_at,
          })
          .select("id")
          .single();

        if (wo) {
          linkedWorkOrderId = wo.id;
          await admin.from("checklist_items").insert(
            ingested.analysis.recommended_checks.map((description) => ({
              organization_id: session.organizationId,
              work_order_id: wo.id,
              description,
              evidence_required: true,
            })),
          );
          await admin
            .from("incidents")
            .update({ status: "assigned" })
            .eq("id", ingested.incidentId);
          autoAssignedTechnician = {
            id: plan.recommended.technician_id,
            name: plan.recommended.full_name,
            score: plan.recommended.total_score,
          };
        }
      }
    }

    const event = await recordIntegrationEvent({
      organizationId: session.organizationId,
      provider: "iot",
      direction: "inbound",
      eventType: "sensor_threshold_alert",
      status: "processed",
      externalRef: sensor_id,
      payload: {
        sensor_id,
        asset_code,
        metric,
        value,
        unit,
        threshold,
        breached: true,
        auto_assigned: autoAssignedTechnician,
      },
      linkedIncidentId: ingested.persisted ? ingested.incidentId : null,
      linkedWorkOrderId,
    });

    return NextResponse.json(
      {
        breached: true,
        incident_id: ingested.incidentId,
        work_order_id: linkedWorkOrderId,
        auto_assigned: autoAssignedTechnician,
        analysis: ingested.analysis,
        blind_spots: ingested.blindSpots,
        event,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/integrations/iot failed", error);
    return NextResponse.json({ error: "Unable to ingest IoT telemetry" }, { status: 500 });
  }
}
