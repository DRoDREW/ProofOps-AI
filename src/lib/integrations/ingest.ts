import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeIncident } from "@/lib/ai/incident";
import { detectBlindSpots } from "@/lib/ai/blind-spots";
import { DEFAULT_DEMO_ASSETS } from "@/lib/demo-data";

export async function ingestExternalIncident(params: {
  organizationId: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  source: "whatsapp" | "iot";
  title: string;
  description: string;
  location?: string;
  assetCode?: string;
  hasPhoto?: boolean;
}) {
  const admin = createAdminClient();
  let assetId: string | null = null;
  let assetLabel: string | null = null;
  let resolvedLocation = params.location?.trim() || "Facility";

  if (params.assetCode) {
    const code = params.assetCode.trim().toUpperCase();
    if (admin) {
      try {
        const { data: asset } = await admin
          .from("assets")
          .select("id, asset_code, name, location")
          .eq("organization_id", params.organizationId)
          .ilike("asset_code", code)
          .maybeSingle();

        if (asset) {
          assetId = asset.id;
          assetLabel = `${asset.asset_code} — ${asset.name}`;
          if (!params.location) resolvedLocation = asset.location;
        }
      } catch {
        // Fallback below
      }
    }

    if (!assetId) {
      const demoAsset = DEFAULT_DEMO_ASSETS.find((a) => a.asset_code.toUpperCase() === code);
      if (demoAsset) {
        assetId = demoAsset.id;
        assetLabel = `${demoAsset.asset_code} — ${demoAsset.name}`;
        if (!params.location) resolvedLocation = demoAsset.location;
      }
    }
  }

  const analysis = await analyzeIncident({
    title: params.title,
    description: params.description,
    location: resolvedLocation,
    assetCode: assetLabel ?? params.assetCode,
  });

  const blindSpots = detectBlindSpots({
    title: params.title,
    description: params.description,
    location: resolvedLocation,
    assetId,
    assetLabel,
    hasPhoto: Boolean(params.hasPhoto),
    analysis,
  });

  const status = !assetId || !params.hasPhoto ? "needs_information" : "analyzing";

  if (admin) {
    try {
      const { data: incident, error } = await admin
        .from("incidents")
        .insert({
          organization_id: params.organizationId,
          asset_id: assetId,
          reported_by: params.actorId,
          title: params.title,
          description: params.description,
          category: analysis.category,
          urgency: analysis.urgency,
          status,
          ai_analysis: analysis,
          blind_spots: blindSpots,
        })
        .select("id, status")
        .single();

      if (!error && incident) {
        await admin.from("activity_logs").insert({
          organization_id: params.organizationId,
          actor_id: params.actorId,
          entity_type: "incident",
          entity_id: incident.id,
          action: `reported_via_${params.source}`,
          metadata: {
            actor_name: params.actorName,
            actor_role: params.actorRole,
            source: params.source,
            status: incident.status,
          },
        });

        return {
          incidentId: incident.id,
          status: incident.status,
          assetId,
          assetLabel,
          location: resolvedLocation,
          analysis,
          blindSpots,
          persisted: true,
        };
      }
    } catch {
      // Fallback cleanly to demo payload
    }
  }

  return {
    incidentId: `demo-${params.source}-${crypto.randomUUID().slice(0, 8)}`,
    status,
    assetId,
    assetLabel,
    location: resolvedLocation,
    analysis,
    blindSpots,
    persisted: false,
  };
}
