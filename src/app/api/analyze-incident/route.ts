import { NextRequest, NextResponse } from "next/server";
import { analyzeIncident } from "@/lib/ai/incident";
import { detectBlindSpots } from "@/lib/ai/blind-spots";
import { createIncidentSchema } from "@/lib/validations/incident";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let title = "";
    let description = "";
    let location = "";
    let assetId: string | null = null;
    let assetLabel: string | null = null;
    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      title = String(form.get("title") ?? "");
      description = String(form.get("description") ?? "");
      location = String(form.get("location") ?? "");
      assetId = (form.get("asset_id") as string) || null;
      assetLabel = (form.get("asset_label") as string) || null;

      const image = form.get("image");
      if (image instanceof File && image.size > 0) {
        if (image.size > 10 * 1024 * 1024) {
          return NextResponse.json({ error: "Image exceeds 10 MB" }, { status: 413 });
        }
        if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
          return NextResponse.json({ error: "Unsupported image type" }, { status: 415 });
        }
        imageMimeType = image.type;
        imageBase64 = Buffer.from(await image.arrayBuffer()).toString("base64");
      }
    } else {
      const body = await request.json();
      title = String(body.title ?? "");
      description = String(body.description ?? "");
      location = String(body.location ?? "");
      assetId = body.asset_id || null;
      assetLabel = body.asset_label || null;
    }

    const parsed = createIncidentSchema.safeParse({
      title,
      description,
      location,
      asset_id: assetId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid incident input", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const analysis = await analyzeIncident({
      ...parsed.data,
      assetCode: assetLabel ?? parsed.data.asset_id ?? undefined,
      imageBase64,
      imageMimeType,
    });

    const blindSpots = detectBlindSpots({
      title: parsed.data.title,
      description: parsed.data.description,
      location: parsed.data.location,
      assetId: parsed.data.asset_id ?? null,
      assetLabel,
      hasPhoto: Boolean(imageBase64),
      analysis,
    });

    return NextResponse.json({ analysis, blind_spots: blindSpots });
  } catch (error) {
    console.error("Analyze incident failed", error);
    return NextResponse.json({ error: "Unable to analyze incident" }, { status: 500 });
  }
}
