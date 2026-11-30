import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { analyzeIncident } from "@/lib/ai/incident";
import { createIncidentSchema } from "@/lib/validations/incident";

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const parsed = createIncidentSchema.safeParse({
      title: form.get("title"),
      description: form.get("description"),
      location: form.get("location"),
      asset_id: form.get("asset_id") || null,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid incident data", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const image = form.get("image");
    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;

    if (image instanceof File) {
      if (image.size > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Image exceeds 10 MB" }, { status: 413 });
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
        return NextResponse.json({ error: "Unsupported image type" }, { status: 415 });
      }
      imageMimeType = image.type;
      imageBase64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    }

    const analysis = await analyzeIncident({
      ...parsed.data,
      assetCode: parsed.data.asset_id ?? undefined,
      imageBase64,
      imageMimeType,
    });

    const blindSpots = {
      known: {
        title: parsed.data.title,
        description: parsed.data.description,
        location: parsed.data.location,
      },
      missing: analysis.missing_information,
      why_it_matters:
        "Missing context may prevent a technician from identifying and documenting the cause.",
      next_action:
        "Add the exact asset identifier and a clear photo of the affected area.",
    };

    const hasSupabaseConfig =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

    if (hasSupabaseConfig) {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          {
            id: `demo-${crypto.randomUUID()}`,
            analysis,
            blind_spots: blindSpots,
            demo: true,
          },
          { status: 201 },
        );
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (!profile?.organization_id) {
        return NextResponse.json({ error: "Organization profile missing" }, { status: 403 });
      }

      const { data: incident, error } = await supabase
        .from("incidents")
        .insert({
          organization_id: profile.organization_id,
          asset_id: parsed.data.asset_id || null,
          reported_by: user.id,
          title: parsed.data.title,
          description: parsed.data.description,
          category: analysis.category,
          urgency: analysis.urgency,
          status: "analyzing",
          ai_analysis: analysis,
          blind_spots: blindSpots,
        })
        .select("id")
        .single();

      if (error || !incident) {
        return NextResponse.json({ error: "Could not save incident" }, { status: 500 });
      }

      if (image instanceof File) {
        const path = `${profile.organization_id}/${incident.id}/before-${Date.now()}.${image.name.split(".").pop() || "jpg"}`;
        const upload = await supabase.storage
          .from("proofops-evidence")
          .upload(path, image, { contentType: image.type, upsert: false });

        if (!upload.error) {
          await supabase.from("incident_evidence").insert({
            organization_id: profile.organization_id,
            incident_id: incident.id,
            file_url: path,
            evidence_type: "before",
            description: "Reported issue photo",
          });
        }
      }

      return NextResponse.json(
        { id: incident.id, analysis, blind_spots: blindSpots, demo: false },
        { status: 201 },
      );
    }

    return NextResponse.json(
      {
        id: `demo-${crypto.randomUUID()}`,
        analysis,
        blind_spots: blindSpots,
        demo: true,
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
