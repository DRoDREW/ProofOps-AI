import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { downloadEvidenceAsBase64 } from "@/lib/supabase/storage";
import { verifyEvidence } from "@/lib/ai/verification";

const byWorkOrderSchema = z.object({
  work_order_id: z.string().uuid(),
  notes: z.string().max(3000).optional(),
});

const legacyPayloadSchema = z.object({
  completed_items: z.number().int().nonnegative(),
  required_items: z.number().int().positive(),
  has_after_image: z.boolean(),
  notes: z.string().max(3000),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const byWorkOrder = byWorkOrderSchema.safeParse(body);
    if (byWorkOrder.success) {
      const session = await getAppSession();
      const admin = createAdminClient();
      if (!admin) {
        return NextResponse.json({ error: "Database not configured" }, { status: 503 });
      }

      const { data: workOrder } = await admin
        .from("work_orders")
        .select("id, incident_id, organization_id")
        .eq("id", byWorkOrder.data.work_order_id)
        .eq("organization_id", session.organizationId)
        .single();

      if (!workOrder) {
        return NextResponse.json({ error: "Work order not found" }, { status: 404 });
      }

      const [{ data: checklist }, { data: evidence }, { data: logs }] = await Promise.all([
        admin
          .from("checklist_items")
          .select("description, is_completed")
          .eq("work_order_id", workOrder.id),
        admin
          .from("incident_evidence")
          .select("file_url, evidence_type, description")
          .eq("incident_id", workOrder.incident_id)
          .order("created_at", { ascending: false }),
        admin
          .from("activity_logs")
          .select("metadata")
          .eq("entity_id", workOrder.id)
          .in("action", ["submitted_for_verification", "technician_notes_recorded"])
          .order("created_at", { ascending: false })
          .limit(1),
      ]);

      const items = checklist ?? [];
      const completedCount = items.filter((i) => i.is_completed).length;
      const beforeRow = (evidence ?? []).find((e) => e.evidence_type === "before");
      const afterRow = (evidence ?? []).find((e) => e.evidence_type === "after");
      const logNotes = (logs?.[0]?.metadata as { notes?: string } | null)?.notes ?? "";

      const [beforeImage, afterImage] = await Promise.all([
        beforeRow ? downloadEvidenceAsBase64(beforeRow.file_url) : Promise.resolve(null),
        afterRow ? downloadEvidenceAsBase64(afterRow.file_url) : Promise.resolve(null),
      ]);

      const result = await verifyEvidence({
        completedItems: completedCount,
        requiredItems: Math.max(1, items.length),
        hasAfterImage: Boolean(afterRow),
        notes: byWorkOrder.data.notes || logNotes || afterRow?.description || "",
        checklistDescriptions: items,
        beforeImage,
        afterImage,
      });

      await admin.from("verifications").upsert(
        {
          organization_id: session.organizationId,
          work_order_id: workOrder.id,
          ai_result: result,
          verification_status: "pending_review",
        },
        { onConflict: "work_order_id" },
      );

      await admin.from("activity_logs").insert({
        organization_id: session.organizationId,
        actor_id: session.userId,
        entity_type: "verification",
        entity_id: workOrder.id,
        action: "ai_evidence_reviewed",
        metadata: {
          actor_name: session.fullName,
          completeness: result.evidence_completeness,
          recommendation: result.recommendation,
        },
      });

      return NextResponse.json({ result, demo: result.analysis_mode !== "ai" });
    }

    const legacy = legacyPayloadSchema.safeParse(body);
    if (!legacy.success) {
      return NextResponse.json({ error: "Invalid verification data" }, { status: 400 });
    }

    const result = await verifyEvidence(
      legacy.data.completed_items,
      legacy.data.required_items,
      legacy.data.has_after_image,
      legacy.data.notes,
    );

    return NextResponse.json({ result, demo: result.analysis_mode !== "ai" });
  } catch (error) {
    console.error("POST /api/verify-evidence failed", error);
    return NextResponse.json({ error: "Unable to verify evidence" }, { status: 500 });
  }
}
