import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { EVIDENCE_BUCKET, downloadEvidenceAsBase64 } from "@/lib/supabase/storage";
import { verifyEvidence } from "@/lib/ai/verification";

const checklistPatchSchema = z.array(
  z.object({
    id: z.string().uuid(),
    is_completed: z.boolean(),
  }),
);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await getAppSession();
    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Database not configured" }, { status: 503 });
    }

    const { data: workOrder } = await admin
      .from("work_orders")
      .select("id, organization_id, incident_id, status")
      .eq("id", id)
      .eq("organization_id", session.organizationId)
      .single();

    if (!workOrder) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    if (workOrder.status === "verified") {
      return NextResponse.json(
        { error: "Verified work orders are locked and cannot be modified" },
        { status: 409 },
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    let checklistUpdates: Array<{ id: string; is_completed: boolean }> = [];
    let notes = "";
    let submitForVerification = false;
    let statusOverride: string | undefined;
    let afterFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const rawChecklist = form.get("checklist");
      if (typeof rawChecklist === "string" && rawChecklist.trim()) {
        const parsedChecklist = checklistPatchSchema.safeParse(JSON.parse(rawChecklist));
        if (!parsedChecklist.success) {
          return NextResponse.json({ error: "Invalid checklist update" }, { status: 400 });
        }
        checklistUpdates = parsedChecklist.data;
      }
      notes = String(form.get("notes") ?? "").trim();
      submitForVerification = form.get("submit_for_verification") === "true";

      const file = form.get("after_image");
      if (file instanceof File && file.size > 0) {
        if (file.size > 10 * 1024 * 1024) {
          return NextResponse.json({ error: "Image exceeds 10 MB" }, { status: 413 });
        }
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          return NextResponse.json(
            { error: "Unsupported image type (use JPEG, PNG, or WebP)" },
            { status: 415 },
          );
        }
        afterFile = file;
      }
    } else {
      const body = await request.json();
      if (Array.isArray(body.checklist)) {
        const parsedChecklist = checklistPatchSchema.safeParse(body.checklist);
        if (!parsedChecklist.success) {
          return NextResponse.json({ error: "Invalid checklist update" }, { status: 400 });
        }
        checklistUpdates = parsedChecklist.data;
      }
      if (typeof body.notes === "string") notes = body.notes.trim();
      submitForVerification = Boolean(body.submit_for_verification);
      if (typeof body.status === "string") statusOverride = body.status;
    }

    // Apply checklist updates
    for (const item of checklistUpdates) {
      await admin
        .from("checklist_items")
        .update({ is_completed: item.is_completed })
        .eq("id", item.id)
        .eq("work_order_id", id);
    }

    let uploadedAfterPath: string | null = null;
    if (afterFile) {
      const ext = afterFile.name.split(".").pop() || "jpg";
      const path = `${session.organizationId}/${workOrder.incident_id}/after-${Date.now()}.${ext}`;
      const upload = await admin.storage
        .from(EVIDENCE_BUCKET)
        .upload(path, afterFile, { contentType: afterFile.type, upsert: false });

      if (upload.error) {
        return NextResponse.json({ error: "Could not upload completion photo" }, { status: 500 });
      }

      uploadedAfterPath = path;
      await admin.from("incident_evidence").insert({
        organization_id: session.organizationId,
        incident_id: workOrder.incident_id,
        file_url: path,
        evidence_type: "after",
        description: notes || "After-maintenance completion photo",
      });
    } else if (submitForVerification && notes) {
      await admin.from("activity_logs").insert({
        organization_id: session.organizationId,
        actor_id: session.userId,
        entity_type: "work_order",
        entity_id: id,
        action: "technician_notes_recorded",
        metadata: { actor_name: session.fullName, notes },
      });
    }

    let nextStatus = workOrder.status;
    if (submitForVerification) {
      nextStatus = "pending_verification";
    } else if (statusOverride && ["assigned", "in_progress"].includes(statusOverride)) {
      nextStatus = statusOverride;
    } else if (
      checklistUpdates.some((c) => c.is_completed) &&
      (workOrder.status === "assigned" || workOrder.status === "needs_rework")
    ) {
      nextStatus = "in_progress";
    }

    if (nextStatus !== workOrder.status) {
      await admin.from("work_orders").update({ status: nextStatus }).eq("id", id);
      await admin
        .from("incidents")
        .update({ status: nextStatus })
        .eq("id", workOrder.incident_id);
    }

    let aiResult = null;
    if (submitForVerification) {
      const [{ data: allChecklist }, { data: allEvidence }] = await Promise.all([
        admin
          .from("checklist_items")
          .select("description, is_completed, evidence_required")
          .eq("work_order_id", id),
        admin
          .from("incident_evidence")
          .select("file_url, evidence_type, description")
          .eq("incident_id", workOrder.incident_id)
          .order("created_at", { ascending: false }),
      ]);

      const items = allChecklist ?? [];
      const completedCount = items.filter((i) => i.is_completed).length;
      const beforeRow = (allEvidence ?? []).find((e) => e.evidence_type === "before");
      const afterRow = (allEvidence ?? []).find((e) => e.evidence_type === "after");

      const [beforeImage, afterImage] = await Promise.all([
        beforeRow ? downloadEvidenceAsBase64(beforeRow.file_url) : Promise.resolve(null),
        afterRow ? downloadEvidenceAsBase64(afterRow.file_url) : Promise.resolve(null),
      ]);

      aiResult = await verifyEvidence({
        completedItems: completedCount,
        requiredItems: Math.max(1, items.length),
        hasAfterImage: Boolean(afterRow),
        notes: notes || afterRow?.description || "No technician notes provided.",
        checklistDescriptions: items.map((i) => ({
          description: i.description,
          is_completed: i.is_completed,
        })),
        beforeImage,
        afterImage,
      });

      await admin.from("verifications").upsert(
        {
          organization_id: session.organizationId,
          work_order_id: id,
          ai_result: aiResult,
          verification_status: "pending_review",
        },
        { onConflict: "work_order_id" },
      );

      await admin.from("activity_logs").insert({
        organization_id: session.organizationId,
        actor_id: session.userId,
        entity_type: "work_order",
        entity_id: id,
        action: "submitted_for_verification",
        metadata: {
          actor_name: session.fullName,
          actor_role: session.role,
          completed_items: completedCount,
          required_items: items.length,
          has_after_image: Boolean(afterRow || uploadedAfterPath),
          notes,
        },
      });
    }

    return NextResponse.json({
      status: nextStatus,
      uploaded_after_path: uploadedAfterPath,
      ai_result: aiResult,
    });
  } catch (error) {
    console.error("PATCH /api/work-orders/[id] failed", error);
    return NextResponse.json({ error: "Unable to update work order" }, { status: 500 });
  }
}
