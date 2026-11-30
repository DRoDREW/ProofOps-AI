import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      demo: true,
      threshold: { count: 3, days: 30 },
      insights: [{
        asset_id: "21111111-1111-4111-8111-111111111111",
        asset_code: "AC-003",
        category: "HVAC",
        count: 3,
        explanation: "Three demo incidents for AC-003 are within the 30-day candidate rule.",
      }],
    });
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const { data: incidents, error } = await supabase
    .from("incidents")
    .select("id, asset_id, category, created_at, assets(asset_code, name, location)")
    .gte("created_at", cutoff.toISOString());

  if (error) {
    return NextResponse.json({ error: "Could not analyze incident history" }, { status: 500 });
  }

  const grouped = new Map<string, typeof incidents>();
  for (const incident of incidents ?? []) {
    if (!incident.asset_id) continue;
    const key = `${incident.asset_id}:${incident.category ?? "Unknown"}`;
    grouped.set(key, [...(grouped.get(key) ?? []), incident]);
  }

  const insights = [...grouped.entries()]
    .filter(([, records]) => records.length >= 3)
    .map(([, records]) => {
      const first = records[0];
      const asset = Array.isArray(first.assets) ? first.assets[0] : first.assets;
      return {
        asset_id: first.asset_id,
        asset_code: asset?.asset_code ?? "Unknown asset",
        category: first.category ?? "Unknown",
        count: records.length,
        incident_ids: records.map((record) => record.id),
        explanation: `${records.length} incidents were recorded for this asset and category within 30 days.`,
      };
    });

  return NextResponse.json({
    demo: false,
    threshold: { count: 3, days: 30 },
    insights,
  });
}
