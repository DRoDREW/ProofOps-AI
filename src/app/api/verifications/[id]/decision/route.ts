import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const decisionSchema = z.object({
  status: z.enum(["verified", "needs_rework"]),
  note: z.string().max(3000).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const parsed = decisionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid supervisor decision" }, { status: 400 });
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id, role")
    .eq("id", user.id)
    .single();

  if (!profile || !["supervisor", "manager"].includes(profile.role)) {
    return NextResponse.json({ error: "Supervisor role required" }, { status: 403 });
  }

  const { data: workOrder } = await supabase
    .from("work_orders")
    .select("id, organization_id, incident_id")
    .eq("id", id)
    .single();

  if (!workOrder) {
    return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  }

  await supabase
    .from("verifications")
    .update({
      verification_status: parsed.data.status,
      supervisor_id: user.id,
      supervisor_note: parsed.data.note ?? null,
    })
    .eq("work_order_id", id);

  await supabase
    .from("work_orders")
    .update({ status: parsed.data.status })
    .eq("id", id);

  await supabase
    .from("incidents")
    .update({ status: parsed.data.status })
    .eq("id", workOrder.incident_id);

  await supabase.from("activity_logs").insert({
    organization_id: profile.organization_id,
    actor_id: user.id,
    entity_type: "work_order",
    entity_id: id,
    action: parsed.data.status,
    metadata: { note: parsed.data.note ?? null },
  });

  return NextResponse.json({ status: parsed.data.status });
}
