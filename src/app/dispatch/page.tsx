import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { DEFAULT_DEMO_ASSETS } from "@/lib/demo-data";
import { loadOrganizationSettings, loadTechniciansAndGps } from "@/lib/database/ops-store";
import { DispatchClient } from "@/components/dispatch-client";

export const instant = false;

export default async function DispatchPage() {
  await connection();
  const session = await getAppSession();
  const [{ technicians, gpsLogs, live }, { settings }, admin] = await Promise.all([
    loadTechniciansAndGps(session.organizationId),
    loadOrganizationSettings(session.organizationId),
    Promise.resolve(createAdminClient()),
  ]);

  let assets = DEFAULT_DEMO_ASSETS.map((a) => ({
    id: a.id,
    asset_code: a.asset_code,
    name: a.name,
    location: a.location,
    latitude: a.latitude ?? null,
    longitude: a.longitude ?? null,
  }));

  let workOrders: Array<{
    id: string;
    title: string;
    priority: string | null;
    status: string;
    assigned_technician_id?: string | null;
    assignment_mode?: string | null;
    category: string;
    location: string;
  }> = [
    {
      id: "demo-wo-1",
      title: "Investigate AC-003 condensate leak",
      priority: "high",
      status: "assigned",
      category: "HVAC",
      location: "Office Level 2",
    },
  ];

  if (admin) {
    try {
      const [assetRes, woRes] = await Promise.all([
        admin
          .from("assets")
          .select("id, asset_code, name, location")
          .eq("organization_id", session.organizationId)
          .order("asset_code", { ascending: true }),
        admin
          .from("work_orders")
          .select("id, title, priority, status, incidents(category, assets(location))")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (!assetRes.error && assetRes.data && assetRes.data.length > 0) {
        assets = assetRes.data.map((a, idx) => {
          const demoMatch = DEFAULT_DEMO_ASSETS.find((d) => d.asset_code === a.asset_code);
          return {
            ...a,
            latitude: demoMatch?.latitude ?? -6.2088 - idx * 0.0002,
            longitude: demoMatch?.longitude ?? 106.8215 + idx * 0.0002,
          };
        });
      }

      if (!woRes.error && woRes.data && woRes.data.length > 0) {
        workOrders = woRes.data.map((w) => {
          const inc = Array.isArray(w.incidents) ? w.incidents[0] : w.incidents;
          const asset = inc?.assets
            ? Array.isArray(inc.assets)
              ? inc.assets[0]
              : inc.assets
            : null;
          return {
            id: w.id,
            title: w.title,
            priority: w.priority,
            status: w.status,
            category: inc?.category ?? "General",
            location: asset?.location ?? "Facility",
          };
        });
      }
    } catch {
      // Keep demo fallback cleanly
    }
  }

  return (
    <DispatchClient
      initialTechnicians={technicians}
      initialGpsLogs={gpsLogs}
      assets={assets}
      workOrders={workOrders}
      geofenceRadiusMeters={settings.geofence_radius_meters}
      canManage={canApproveWorkOrder(session.role)}
      live={live}
    />
  );
}
