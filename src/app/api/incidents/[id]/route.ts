import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { detectBlindSpots } from "@/lib/ai/blind-spots";
import { createEvidenceSignedUrl, EVIDENCE_BUCKET } from "@/lib/supabase/storage";
import { incidentAnalysisSchema } from "@/lib/validations/incident";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (id.startsWith("demo-")) {
    return NextResponse.json({ error: "Demo record stored client-side" }, { status: 404 });
  }

  const session = await getAppSession();
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { data: incident, error } = await admin
    .from("incidents")
    .select("*, assets(id, asset_code, name, category, location)")
    .eq("id", id)
    .eq("organization_id", session.organizationId)
    .single();

  if (error || !incident) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }

  const [evidenceRes, workOrderRes, logsRes, assetsRes] = await Promise.all([
    admin
      .from("incident_evidence")
      .select("id, file_url, evidence_type, description, created_at")
      .eq("incident_id", id)
      .order("created_at", { ascending: true }),
    admin
      .from("work_orders")
      .select("id, title, instructions, priority, status, due_at, created_at, checklist_items(id, description, is_completed, evidence_required, evidence_url)")
      .eq("incident_id", id)
      .maybeSingle(),
    admin
      .from("activity_logs")
      .select("id, entity_type, action, metadata, created_at")
      .eq("organization_id", session.organizationId)
      .in("entity_id", [id])
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("assets")
      .select("id, asset_code, name, category, location")
      .eq("organization_id", session.organizationId)
      .order("asset_code", { ascending: true }),
  ]);

  const evidence = await Promise.all(
    (evidenceRes.data ?? []).map(async (item) => ({
      ...item,
      signed_url: await createEvidenceSignedUrl(item.file_url),
    })),
  );

  return NextResponse.json({
    incident,
    evidence,
    work_order: workOrderRes.data ?? null,
    activity_logs: logsRes.data ?? [],
    assets: assetsRes.data ?? [],
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const session = await getAppSession();
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { data: incident } = await admin
    .from("incidents")
    .select("*")
    .eq("id", id)
    .eq("organization_id", session.organizationId)
    .single();

  if (!incident) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  let assetId: string | null = incident.asset_id;
  let description: string = incident.description ?? "";
  let location =
    (incident.blind_spots as { known?: { location?: string } } | null)?.known?.location ??
    "Facility";
  let uploadedFile: File | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const rawAsset = form.get("asset_id");
    if (typeof rawAsset === "string") {
      assetId = rawAsset || null;
    }
    const rawLocation = form.get("location");
    if (typeof rawLocation === "string" && rawLocation.trim()) {
      location = rawLocation.trim();
    }
    const rawDesc = form.get("description");
    if (typeof rawDesc === "string" && rawDesc.trim()) {
      description = rawDesc.trim();
    }
    const file = form.get("image");
    if (file instanceof File && file.size > 0) {
      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Image exceeds 10 MB" }, { status: 413 });
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        return NextResponse.json({ error: "Unsupported image type" }, { status: 415 });
      }
      uploadedFile = file;
    }
  } else {
    const body = await request.json();
    if ("asset_id" in body) assetId = body.asset_id || null;
    if (typeof body.location === "string" && body.location.trim()) location = body.location.trim();
    if (typeof body.description === "string" && body.description.trim()) description = body.description.trim();
  }

  if (uploadedFile) {
    const ext = uploadedFile.name.split(".").pop() || "jpg";
    const path = `${session.organizationId}/${id}/before-${Date.now()}.${ext}`;
    const upload = await admin.storage
      .from(EVIDENCE_BUCKET)
      .upload(path, uploadedFile, { contentType: uploadedFile.type, upsert: false });

    if (!upload.error) {
      await admin.from("incident_evidence").insert({
        organization_id: session.organizationId,
        incident_id: id,
        file_url: path,
        evidence_type: "before",
        description: "Supplemental before-maintenance photo",
      });
    }
  }

  const [{ count: beforeCount }, assetRes] = await Promise.all([
    admin
      .from("incident_evidence")
      .select("*", { count: "exact", head: true })
      .eq("incident_id", id)
      .eq("evidence_type", "before"),
    assetId
      ? admin
          .from("assets")
          .select("asset_code, name, location")
          .eq("id", assetId)
          .single()
      : Promise.resolve({ data: null }),
  ]);

  const parsedAnalysis = incidentAnalysisSchema.safeParse(incident.ai_analysis);
  const fallbackAnalysis = {
    category: incident.category ?? "General",
    issue: incident.title,
    urgency: (incident.urgency as "low" | "medium" | "high" | "critical") ?? "medium",
    asset_type: assetRes.data?.name ?? "Equipment",
    missing_information: [],
    recommended_checks: ["Inspect affected area"],
    uncertainties: ["Requires human inspection."],
  };

  const blindSpots = detectBlindSpots({
    title: incident.title,
    description,
    location: assetRes.data?.location ?? location,
    assetId,
    assetLabel: assetRes.data ? `${assetRes.data.asset_code} — ${assetRes.data.name}` : null,
    hasPhoto: (beforeCount ?? 0) > 0,
    analysis: parsedAnalysis.success ? parsedAnalysis.data : fallbackAnalysis,
  });

  const nextStatus =
    incident.status === "needs_information" && assetId && (beforeCount ?? 0) > 0
      ? "reported"
      : incident.status;

  await admin
    .from("incidents")
    .update({
      asset_id: assetId,
      description,
      blind_spots: blindSpots,
      status: nextStatus,
    })
    .eq("id", id);

  await admin.from("activity_logs").insert({
    organization_id: session.organizationId,
    actor_id: session.userId,
    entity_type: "incident",
    entity_id: id,
    action: "blind_spots_updated",
    metadata: {
      actor_name: session.fullName,
      asset_id: assetId,
      before_evidence_count: beforeCount ?? 0,
    },
  });

  return NextResponse.json({ status: nextStatus, blind_spots: blindSpots });
}
