import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";

const payloadSchema = z.object({
  incident_id: z.string().uuid(),
  title: z.string().trim().min(3).max(120),
  instructions: z.string().trim().min(10).max(3000),
  priority: z.enum(["low", "medium", "high", "critical"]),
  assigned_to: z.string().uuid().nullable().optional(),
  due_at: z.string().nullable().optional(),
  checklist: z
    .array(
      z.object({
        description: z.string().trim().min(3),
        evidence_required: z.boolean(),
      }),
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = payloadSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid work-order data", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const session = await getAppSession();
    if (!canApproveWorkOrder(session.role)) {
      return NextResponse.json(
        { error: "Supervisor or manager role required to create work orders" },
        { status: 403 },
      );
    }

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Database not configured" }, { status: 503 });
    }

    const { data: incident } = await admin
      .from("incidents")
      .select("id")
      .eq("id", parsed.data.incident_id)
      .eq("organization_id", session.organizationId)
      .single();

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    const { data: workOrder, error } = await admin
      .from("work_orders")
      .insert({
        organization_id: session.organizationId,
        incident_id: parsed.data.incident_id,
        assigned_to: parsed.data.assigned_to ?? null,
        title: parsed.data.title,
        instructions: parsed.data.instructions,
        priority: parsed.data.priority,
        status: "assigned",
        due_at: parsed.data.due_at ?? null,
      })
      .select("id")
      .single();

    if (error || !workOrder) {
      console.error("Could not create work order", error);
      return NextResponse.json(
        { error: "Could not create work order (an order may already exist for this incident)" },
        { status: 409 },
      );
    }

    const { error: checklistError } = await admin.from("checklist_items").insert(
      parsed.data.checklist.map((item) => ({
        organization_id: session.organizationId,
        work_order_id: workOrder.id,
        description: item.description,
        evidence_required: item.evidence_required,
      })),
    );

    if (checklistError) {
      console.error("Failed to insert checklist items", checklistError);
    }

    await admin
      .from("incidents")
      .update({ status: "assigned" })
      .eq("id", parsed.data.incident_id);

    await admin.from("activity_logs").insert({
      organization_id: session.organizationId,
      actor_id: session.userId,
      entity_type: "work_order",
      entity_id: workOrder.id,
      action: "created",
      metadata: {
        actor_name: session.fullName,
        actor_role: session.role,
        incident_id: parsed.data.incident_id,
        checklist_count: parsed.data.checklist.length,
      },
    });

    return NextResponse.json({ id: workOrder.id, demo: false }, { status: 201 });
  } catch (error) {
    console.error("POST /api/generate-work-order failed", error);
    return NextResponse.json({ error: "Unable to create work order" }, { status: 500 });
  }
}
