import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const payloadSchema = z.object({
  incident_id: z.string().min(1),
  title: z.string().min(3).max(120),
  instructions: z.string().min(10).max(3000),
  priority: z.enum(["low", "medium", "high", "critical"]),
  assigned_to: z.string().nullable().optional(),
  due_at: z.string().nullable().optional(),
  checklist: z.array(z.object({
    description: z.string().min(3),
    evidence_required: z.boolean(),
  })).min(1),
});

export async function POST(request: NextRequest) {
  const parsed = payloadSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid work-order data" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .single();

  if (!profile?.organization_id) {
    return NextResponse.json({ error: "Organization profile missing" }, { status: 403 });
  }

  const { data: workOrder, error } = await supabase
    .from("work_orders")
    .insert({
      organization_id: profile.organization_id,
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
    return NextResponse.json({ error: "Could not create work order" }, { status: 500 });
  }

  await supabase.from("checklist_items").insert(
    parsed.data.checklist.map((item) => ({
      organization_id: profile.organization_id,
      work_order_id: workOrder.id,
      description: item.description,
      evidence_required: item.evidence_required,
    })),
  );

  await supabase
    .from("incidents")
    .update({ status: "assigned" })
    .eq("id", parsed.data.incident_id);

  await supabase.from("activity_logs").insert({
    organization_id: profile.organization_id,
    actor_id: user.id,
    entity_type: "work_order",
    entity_id: workOrder.id,
    action: "created",
  });

  return NextResponse.json({ id: workOrder.id, demo: false }, { status: 201 });
}
