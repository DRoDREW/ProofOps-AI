import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { AssetsClient, type AssetWithHistory } from "@/components/assets-client";

export const instant = false;

const demoAssets: AssetWithHistory[] = [
  {
    id: "21111111-1111-4111-8111-111111111111",
    asset_code: "AC-003",
    name: "Air Conditioner 3",
    category: "HVAC",
    location: "Office Level 2",
    incident_count: 3,
    recent_incidents: [
      { id: "demo-3", title: "AC-003 leaks during operation", status: "pending_verification", created_at: new Date().toISOString() },
      { id: "demo-2", title: "AC-003 condensate overflow", status: "assigned", created_at: new Date().toISOString() },
      { id: "demo-1", title: "Water leaking below AC-003", status: "reported", created_at: new Date().toISOString() },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    asset_code: "LIFT-001",
    name: "Passenger Lift 1",
    category: "Lift",
    location: "Main Lobby",
    incident_count: 0,
    recent_incidents: [],
  },
  {
    id: "23333333-3333-4333-8333-333333333333",
    asset_code: "PUMP-004",
    name: "Water Pump 4",
    category: "Plumbing",
    location: "Basement",
    incident_count: 0,
    recent_incidents: [],
  },
];

export default async function AssetsPage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();
  let assets = demoAssets;
  let live = false;

  if (admin) {
    try {
      const [{ data: assetRows }, { data: incidentRows }] = await Promise.all([
        admin
          .from("assets")
          .select("id, asset_code, name, category, location")
          .eq("organization_id", session.organizationId)
          .order("asset_code", { ascending: true }),
        admin
          .from("incidents")
          .select("id, asset_id, title, status, created_at")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false }),
      ]);

      if (assetRows) {
        const incByAsset = new Map<string, Array<{ id: string; title: string; status: string; created_at: string }>>();
        for (const inc of incidentRows ?? []) {
          if (!inc.asset_id) continue;
          const list = incByAsset.get(inc.asset_id) ?? [];
          list.push({ id: inc.id, title: inc.title, status: inc.status, created_at: inc.created_at });
          incByAsset.set(inc.asset_id, list);
        }

        assets = assetRows.map((a) => {
          const hist = incByAsset.get(a.id) ?? [];
          return {
            ...a,
            incident_count: hist.length,
            recent_incidents: hist.slice(0, 6),
          };
        });
        live = true;
      }
    } catch (error) {
      console.error("Assets query failed", error);
    }
  }

  return (
    <AssetsClient
      initialAssets={assets}
      canCreate={canApproveWorkOrder(session.role)}
      live={live}
    />
  );
}
