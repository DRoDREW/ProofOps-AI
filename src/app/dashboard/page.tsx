import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardList, Flame, RefreshCw } from "lucide-react";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { analyzeRecurringIncidents, type RecurringSourceIncident } from "@/lib/ai/recurring";
import { StatusBadge } from "@/components/status-badge";

export const instant = false;

export default async function DashboardPage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();

  let totalIncidents = 3;
  let openWorkOrders = 2;
  let pendingVerification = 1;
  let verifiedWorkOrders = 0;
  let recurringCount = 1;

  let recentIncidents: Array<{
    id: string;
    title: string;
    category: string | null;
    status: string;
    asset_code?: string | null;
  }> = [
    { id: "demo-3", title: "AC-003 leaks during operation", category: "HVAC", status: "pending_verification", asset_code: "AC-003" },
    { id: "demo-2", title: "AC-003 condensate overflow", category: "HVAC", status: "assigned", asset_code: "AC-003" },
    { id: "demo-1", title: "Water leaking below AC-003", category: "HVAC", status: "reported", asset_code: "AC-003" },
  ];

  let recurringAlerts: Array<{
    asset_code: string;
    category: string;
    count: number;
    explanation: string;
  }> = [
    {
      asset_code: "AC-003",
      category: "HVAC",
      count: 3,
      explanation: "AC-003 has 3 HVAC incidents within 30 days at Office Level 2.",
    },
  ];

  let recentLogs: Array<{
    id: string;
    entity_type: string;
    action: string;
    created_at: string;
    actor_name?: string;
  }> = [];

  let live = false;

  if (admin) {
    try {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);

      const [incidentsRes, workOrdersRes, logsRes] = await Promise.all([
        admin
          .from("incidents")
          .select("id, title, category, urgency, status, asset_id, created_at, blind_spots, assets(asset_code, name, location)")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false }),
        admin
          .from("work_orders")
          .select("id, status")
          .eq("organization_id", session.organizationId),
        admin
          .from("activity_logs")
          .select("id, entity_type, action, metadata, created_at")
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .limit(6),
      ]);

      if (!incidentsRes.error && incidentsRes.data && workOrdersRes.data) {
        const allIncidents = incidentsRes.data;
        const allOrders = workOrdersRes.data;

        totalIncidents = allIncidents.length;
        openWorkOrders = allOrders.filter((w) => w.status !== "verified").length;
        pendingVerification = allOrders.filter((w) => w.status === "pending_verification").length;
        verifiedWorkOrders = allOrders.filter((w) => w.status === "verified").length;

        recentIncidents = allIncidents.slice(0, 5).map((row) => {
          const asset = Array.isArray(row.assets) ? row.assets[0] : row.assets;
          return {
            id: row.id,
            title: row.title,
            category: row.category,
            status: row.status,
            asset_code: asset?.asset_code ?? null,
          };
        });

        const windowRecords: RecurringSourceIncident[] = allIncidents
          .filter((r) => new Date(r.created_at) >= cutoff)
          .map((row) => {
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

        const recurring = await analyzeRecurringIncidents(windowRecords, { withAi: false });
        recurringCount = recurring.insights.length;
        recurringAlerts = recurring.insights.map((i) => ({
          asset_code: i.asset_code,
          category: i.category,
          count: i.count,
          explanation: i.explanation,
        }));

        recentLogs = (logsRes.data ?? []).map((log) => ({
          id: log.id,
          entity_type: log.entity_type,
          action: log.action,
          created_at: log.created_at,
          actor_name: (log.metadata as { actor_name?: string } | null)?.actor_name,
        }));

        live = true;
      }
    } catch (error) {
      console.error("Dashboard query failed", error);
    }
  }

  const kpis = [
    { label: "Total incidents", value: String(totalIncidents), icon: ClipboardList, accent: "text-[#16A6A0]" },
    { label: "Open work orders", value: String(openWorkOrders), icon: AlertTriangle, accent: "text-[#142B45]" },
    { label: "Pending verification", value: String(pendingVerification), icon: RefreshCw, accent: "text-[#E9A23B]" },
    { label: "Verified work orders", value: String(verifiedWorkOrders), icon: CheckCircle2, accent: "text-emerald-600" },
    { label: "Recurring candidates", value: String(recurringCount), icon: Flame, accent: "text-amber-600" },
  ];

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">
            {live ? "Connected facility" : "Demo facility"} • {session.fullName}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Operations dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
            {live ? "Supabase live data" : "Seeded demo data"}
          </span>
          <Link
            href="/incidents/new"
            className="inline-flex h-10 items-center rounded-xl bg-[#142B45] px-4 text-sm font-semibold text-white hover:bg-[#1b3a5c]"
          >
            Report incident
          </Link>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <article key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
              <kpi.icon className={`h-4 w-4 ${kpi.accent}`} />
            </div>
            <p className="mt-3 text-3xl font-semibold text-[#142B45]">{kpi.value}</p>
          </article>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-[#142B45]">Recent incidents</p>
              <p className="mt-0.5 text-xs text-slate-500">Latest reported maintenance activity</p>
            </div>
            <Link href="/incidents" className="text-xs font-semibold text-[#16A6A0] hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {recentIncidents.map((incident) => (
              <Link
                key={incident.id}
                href={`/incidents/${incident.id}?demo=${live ? "false" : "true"}`}
                className="flex items-center justify-between gap-3 py-3.5 text-sm hover:bg-slate-50/70"
              >
                <div>
                  <p className="font-medium text-[#142B45]">{incident.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {incident.asset_code ?? "Unconfirmed asset"} • {incident.category ?? "General"}
                  </p>
                </div>
                <StatusBadge value={incident.status} />
              </Link>
            ))}
          </div>
        </section>

        <div className="grid gap-6">
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#142B45]">Recurring alerts</p>
              <Link href="/intelligence" className="text-xs font-semibold text-[#142B45] hover:underline">
                Analyze
              </Link>
            </div>
            {recurringAlerts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-600">
                No asset meets the 3-incidents-in-30-days threshold.
              </p>
            ) : (
              <div className="mt-3 grid gap-3">
                {recurringAlerts.map((alert) => (
                  <div
                    key={`${alert.asset_code}-${alert.category}`}
                    className="rounded-lg border border-amber-200 bg-white p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[#142B45]">
                      {alert.asset_code} — {alert.category} ({alert.count}x)
                    </p>
                    <p className="mt-1 text-slate-600">{alert.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-semibold text-[#142B45]">Recent audit trail</p>
            {recentLogs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Actions such as incident reports, work-order creation, and supervisor approvals appear here.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {recentLogs.map((log) => (
                  <li key={log.id} className="py-2.5">
                    <span className="font-semibold capitalize text-[#142B45]">
                      {log.entity_type.replace("_", " ")} {log.action.replaceAll("_", " ")}
                    </span>
                    <span className="mt-0.5 block text-slate-400">
                      {log.actor_name ? `${log.actor_name} • ` : ""}
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
