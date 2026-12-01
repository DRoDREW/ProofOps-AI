import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { IncidentsList, type IncidentRow } from "@/components/incidents-list";

export const instant = false;

const demoIncidents: IncidentRow[] = [
  {
    id: "demo-3",
    title: "AC-003 leaks during operation",
    category: "HVAC",
    urgency: "high",
    status: "pending_verification",
    asset_code: "AC-003",
    location: "Office Level 2",
  },
  {
    id: "demo-2",
    title: "AC-003 condensate overflow",
    category: "HVAC",
    urgency: "high",
    status: "assigned",
    asset_code: "AC-003",
    location: "Office Level 2",
  },
  {
    id: "demo-1",
    title: "Water leaking below AC-003",
    category: "HVAC",
    urgency: "medium",
    status: "reported",
    asset_code: "AC-003",
    location: "Office Level 2",
  },
];

export default async function IncidentsPage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();
  let incidents: IncidentRow[] = demoIncidents;
  let live = false;

  if (admin) {
    try {
      const { data, error } = await admin
        .from("incidents")
        .select("id, title, category, urgency, status, created_at, blind_spots, assets(asset_code, location)")
        .eq("organization_id", session.organizationId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        incidents = data.map((row) => {
          const asset = Array.isArray(row.assets) ? row.assets[0] : row.assets;
          const blindSpots = row.blind_spots as { known?: { location?: string } } | null;
          return {
            id: row.id,
            title: row.title,
            category: row.category,
            urgency: row.urgency,
            status: row.status,
            created_at: row.created_at,
            asset_code: asset?.asset_code ?? null,
            location: asset?.location ?? blindSpots?.known?.location ?? null,
          };
        });
        live = true;
      }
    } catch (error) {
      console.error("Incidents database query failed", error);
    }
  }

  return <IncidentsList initialIncidents={incidents} live={live} />;
}
