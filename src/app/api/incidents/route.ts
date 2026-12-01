import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { analyzeIncident } from "@/lib/ai/incident";
import { detectBlindSpots } from "@/lib/ai/blind-spots";
import { EVIDENCE_BUCKET } from "@/lib/supabase/storage";
import { createIncidentSchema } from "@/lib/validations/incident";

export async function GET(request: NextRequest) {
  try {
    const session = await getAppSession();
    const admin = createAdminClient();

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";
    const q = searchParams.get("q")?.trim().toLowerCase() || "";

    if (!admin) {
      return NextResponse.json({ incidents: [], demo: true });
    }

    let query = admin
      .from("incidents")
      .select("id, title, description, category, urgency, status, created_at, asset_id, assets(id, asset_code, name, location)")
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false });

    if (status && status !== "all") {
      query = query.eq("status", status);
    }
    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: "Could not load incidents" }, { status: 500 });
    }

    const filtered = (data ?? []).filter((row) => {
      if (!q) return true;
      const asset = Array.isArray(row.assets) ? row.assets[0] : row.assets;
      const hay = `${row.title} ${row.description ?? ""} ${row.category ?? ""} ${asset?.asset_code ?? ""} ${asset?.location ?? ""}`.toLowerCase();
      return hay.includes(q);
    });

    return NextResponse.json({ incidents: filtered, demo: false });
  } catch (error) {
    console.error("GET /api/incidents failed", error);
    return NextResponse.json({ error: "Unable to load incidents" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const form = await request.formData();

    const parsed = createIncidentSchema.safeParse({
      title: form.get("title"),
      description: form.get("description"),
      location: form.get("location"),
      asset_id: (form.get("asset_id") as string) || null,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid incident data", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const image = form.get("image");
    let imageFile: File | null = null;
    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;

    if (image instanceof File && image.size > 0) {
      if (image.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Image exceeds 10 MB" }, { status: 413 });
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
        return NextResponse.json({ error: "Unsupported image type (use JPEG, PNG, or WebP)" }, { status: 415 });
      }
      imageFile = image;
      imageMimeType = image.type;
      imageBase64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    }

    const admin = createAdminClient();
    let assetLabel: string | null = null;
    if (admin && parsed.data.asset_id) {
      const { data: asset } = await admin
        .from("assets")
        .select("asset_code, name")
        .eq("id", parsed.data.asset_id)
        .eq("organization_id", session.organizationId)
        .single();
      if (asset) {
        assetLabel = `${asset.asset_code} — ${asset.name}`;
      }
    }

    const analysis = await analyzeIncident({
      ...parsed.data,
      assetCode: assetLabel ?? undefined,
      imageBase64,
      imageMimeType,
    });

    const blindSpots = detectBlindSpots({
      title: parsed.data.title,
      description: parsed.data.description,
      location: parsed.data.location,
      assetId: parsed.data.asset_id ?? null,
      assetLabel,
      hasPhoto: Boolean(imageFile),
      analysis,
    });

    const initialStatus =
      !parsed.data.asset_id || !imageFile ? "needs_information" : "analyzing";

    if (!admin) {
      return NextResponse.json(
        {
          id: `demo-${crypto.randomUUID()}`,
          status: initialStatus,
          analysis,
          blind_spots: blindSpots,
          demo: true,
        },
        { status: 201 },
      );
    }

    const { data: incident, error } = await admin
      .from("incidents")
      .insert({
        organization_id: session.organizationId,
        asset_id: parsed.data.asset_id || null,
        reported_by: session.userId,
        title: parsed.data.title,
        description: parsed.data.description,
        category: analysis.category,
        urgency: analysis.urgency,
        status: initialStatus,
        ai_analysis: analysis,
        blind_spots: blindSpots,
      })
      .select("id, status")
      .single();

    if (error || !incident) {
      console.error("Failed to insert incident", error);
      return NextResponse.json({ error: "Could not save incident" }, { status: 500 });
    }

    let uploadedPath: string | null = null;
    if (imageFile) {
      const ext = imageFile.name.split(".").pop() || "jpg";
      const path = `${session.organizationId}/${incident.id}/before-${Date.now()}.${ext}`;
      const upload = await admin.storage
        .from(EVIDENCE_BUCKET)
        .upload(path, imageFile, { contentType: imageFile.type, upsert: false });

      if (!upload.error) {
        uploadedPath = path;
        await admin.from("incident_evidence").insert({
          organization_id: session.organizationId,
          incident_id: incident.id,
          file_url: path,
          evidence_type: "before",
          description: "Reported issue photo",
        });
      } else {
        console.warn("Storage upload warning", upload.error);
      }
    }

    await admin.from("activity_logs").insert({
      organization_id: session.organizationId,
      actor_id: session.userId,
      entity_type: "incident",
      entity_id: incident.id,
      action: "reported",
      metadata: {
        actor_name: session.fullName,
        actor_role: session.role,
        status: incident.status,
        has_photo: Boolean(uploadedPath),
      },
    });

    return NextResponse.json(
      {
        id: incident.id,
        status: incident.status,
        analysis,
        blind_spots: blindSpots,
        demo: false,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Incident submission failed", error);
    return NextResponse.json(
      { error: "Unable to process incident" },
      { status: 500 },
    );
  }
}
