import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";

const decisionSchema = z.object({
  status: z.enum(["verified", "needs_rework"]),
  note: z.string().max(3000).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const parsed = decisionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid supervisor decision" }, { status: 400 });
    }

    const { id } = await context.params;
    const session = await getAppSession();

    if (!canApproveWorkOrder(session.role)) {
      return NextResponse.json(
        { error: "Supervisor or manager role required to approve or reject verification" },
        { status: 403 },
      );
    }

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Database not configured" }, { status: 503 });
    }

    const { data: workOrder } = await admin
      .from("work_orders")
      .select("id, organization_id, incident_id")
      .eq("id", id)
      .eq("organization_id", session.organizationId)
      .single();

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    await admin.from("verifications").upsert(
      {
        organization_id: session.organizationId,
        work_order_id: id,
        verification_status: parsed.data.status,
        supervisor_id: session.userId,
        supervisor_note: parsed.data.note ?? null,
      },
      { onConflict: "work_order_id" },
    );

    await admin
      .from("work_orders")
      .update({ status: parsed.data.status })
      .eq("id", id);

    await admin
      .from("incidents")
      .update({ status: parsed.data.status })
      .eq("id", workOrder.incident_id);

    await admin.from("activity_logs").insert({
      organization_id: session.organizationId,
      actor_id: session.userId,
      entity_type: "work_order",
      entity_id: id,
      action: parsed.data.status,
      metadata: {
        actor_name: session.fullName,
        actor_role: session.role,
        note: parsed.data.note ?? null,
      },
    });

    return NextResponse.json({
      status: parsed.data.status,
      decided_by: session.fullName,
    });
  } catch (error) {
    console.error("POST /api/verifications/[id]/decision failed", error);
    return NextResponse.json({ error: "Unable to record supervisor decision" }, { status: 500 });
  }
}
