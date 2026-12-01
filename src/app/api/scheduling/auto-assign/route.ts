import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { getDemoRuntimeStore } from "@/lib/demo-data";
import { loadTechniciansAndGps } from "@/lib/database/ops-store";
import { autoScheduleTechnician } from "@/lib/scheduling/auto-scheduler";
import { autoScheduleSchema } from "@/lib/validations/ops";

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const parsed = autoScheduleSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid auto-schedule payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    if (!parsed.data.preview && !canApproveWorkOrder(session.role)) {
      return NextResponse.json(
        { error: "Supervisor or manager role required to assign technicians" },
        { status: 403 },
      );
    }

    const { technicians } = await loadTechniciansAndGps(session.organizationId);
    const plan = autoScheduleTechnician({
      technicians,
      category: parsed.data.category,
      priority: parsed.data.priority,
      targetLat: parsed.data.target_lat,
      targetLng: parsed.data.target_lng,
      location: parsed.data.location,
    });

    const chosen = parsed.data.preferred_technician_id
      ? plan.candidates.find((c) => c.technician_id === parsed.data.preferred_technician_id) ??
        plan.recommended
      : plan.recommended;

    if (parsed.data.preview || !parsed.data.work_order_id || !chosen) {
      return NextResponse.json({
        preview: true,
        selected: chosen,
        ...plan,
      });
    }

    const admin = createAdminClient();
    const demo = getDemoRuntimeStore();
    let persisted = false;

    if (admin && !parsed.data.work_order_id.startsWith("demo-")) {
      try {
        const { error: woErr } = await admin
          .from("work_orders")
          .update({
            assigned_technician_id: chosen.technician_id,
            assignment_mode: "auto",
            scheduled_start: plan.scheduled_start,
            due_at: plan.due_at,
          })
          .eq("id", parsed.data.work_order_id)
          .eq("organization_id", session.organizationId);

        if (!woErr) {
          await admin
            .from("technicians")
            .update({
              active_work_orders: chosen.active_work_orders + 1,
            })
            .eq("id", chosen.technician_id);

          await admin.from("activity_logs").insert({
            organization_id: session.organizationId,
            actor_id: session.userId,
            entity_type: "work_order",
            entity_id: parsed.data.work_order_id,
            action: "auto_scheduled_technician",
            metadata: {
              actor_name: session.fullName,
              technician_id: chosen.technician_id,
              technician_name: chosen.full_name,
              total_score: chosen.total_score,
              reason: chosen.reason,
            },
          });
          persisted = true;
        }
      } catch {
        // Fallback cleanly to runtime store
      }
    }

    if (!persisted) {
      const targetTech = demo.technicians.find((t) => t.id === chosen.technician_id);
      if (targetTech) {
        targetTech.active_work_orders += 1;
      }
    }

    return NextResponse.json({
      preview: false,
      persisted,
      selected: chosen,
      ...plan,
    });
  } catch (error) {
    console.error("POST /api/scheduling/auto-assign failed", error);
    return NextResponse.json({ error: "Unable to run automatic scheduling" }, { status: 500 });
  }
}
