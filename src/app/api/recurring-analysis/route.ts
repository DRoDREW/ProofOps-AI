import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { analyzeRecurringIncidents, type RecurringSourceIncident } from "@/lib/ai/recurring";

export async function GET() {
  const session = await getAppSession();
  const admin = createAdminClient();

  if (!admin) {
    return NextResponse.json({
      demo: true,
      threshold: { count: 3, days: 30 },
      total_incidents_in_window: 3,
      insights: [
        {
          asset_id: "21111111-1111-4111-8111-111111111111",
          asset_code: "AC-003",
          asset_name: "Air Conditioner 3",
          location: "Office Level 2",
          category: "HVAC",
          count: 3,
          incidents: [],
          explanation: "Three demo incidents for AC-003 are within the 30-day candidate rule.",
          suggested_next_step:
            "Schedule a qualified root-cause inspection rather than repeating temporary maintenance.",
        },
      ],
      by_category: [{ name: "HVAC", count: 3 }],
      by_location: [{ name: "Office Level 2", count: 3 }],
    });
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const { data: incidents, error } = await admin
    .from("incidents")
    .select("id, title, status, urgency, asset_id, category, created_at, blind_spots, assets(asset_code, name, location)")
    .eq("organization_id", session.organizationId)
    .gte("created_at", cutoff.toISOString())
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not analyze incident history" }, { status: 500 });
  }

  const normalized: RecurringSourceIncident[] = (incidents ?? []).map((row) => {
    const asset = Array.isArray(row.assets) ? row.assets[0] : row.assets;
    const bs = row.blind_spots as { known?: { location?: string } } | null;
    return {
      id: row.id,
      title: row.title,
      status: row.status,
      urgency: row.urgency,
      created_at: row.created_at,
      asset_id: row.asset_id,
      asset_code: asset?.asset_code ?? null,
      asset_name: asset?.name ?? null,
      location: asset?.location ?? bs?.known?.location ?? null,
      category: row.category,
    };
  });

  const result = await analyzeRecurringIncidents(normalized, { withAi: true });

  return NextResponse.json({
    demo: false,
    ...result,
  });
}
