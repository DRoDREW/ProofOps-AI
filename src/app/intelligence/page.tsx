import Link from "next/link";
import { connection } from "next/server";
import { AlertTriangle } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import {
  analyzeRecurringIncidents,
  type RecurringAnalysisResult,
  type RecurringSourceIncident,
} from "@/lib/ai/recurring";
import { StatusBadge } from "@/components/status-badge";
import { IntelligenceChart } from "@/components/intelligence-chart";

export const instant = false;

const demoResult: RecurringAnalysisResult = {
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
      explanation:
        "3 incidents were recorded for AC-003 (HVAC) within 30 days at Office Level 2.",
      suggested_next_step:
        "Schedule a qualified, human-reviewed root-cause inspection rather than repeating temporary maintenance.",
    },
  ],
  by_category: [{ name: "HVAC", count: 3 }],
  by_location: [{ name: "Office Level 2", count: 3 }],
};

export default async function IntelligencePage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();
  let analysis = demoResult;
  let live = false;

  if (admin) {
    try {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);

      const { data: incidents, error } = await admin
        .from("incidents")
        .select(
          "id, title, status, urgency, asset_id, category, created_at, blind_spots, assets(asset_code, name, location)",
        )
        .eq("organization_id", session.organizationId)
        .gte("created_at", cutoff.toISOString())
        .order("created_at", { ascending: false });

      if (!error && incidents) {
        const normalized: RecurringSourceIncident[] = incidents.map((row) => {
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
        analysis = await analyzeRecurringIncidents(normalized, { withAi: true });
        live = true;
      }
    } catch (error) {
      console.error("Recurring intelligence query failed", error);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold text-[#16A6A0]">Module 5 — Historical pattern analysis</p>
      <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Recurring Intelligence</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>
          Rule: ≥{analysis.threshold.count} incidents per asset & category in {analysis.threshold.days} days
        </span>
        <span>•</span>
        <span>{analysis.total_incidents_in_window} incidents in rolling window</span>
        <span>•</span>
        <span>{live ? "Calculated from Supabase live data" : "Seeded demo fallback"}</span>
      </div>

      {analysis.insights.length === 0 ? (
        <section className="mt-7 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="font-semibold text-[#142B45]">Not enough data</p>
          <p className="mt-2 text-sm text-slate-500">
            No asset and category pair currently meets the recurring-issue threshold (3 incidents in 30 days).
          </p>
        </section>
      ) : (
        <div className="mt-7 grid gap-4">
          {analysis.insights.map((insight) => (
            <section
              key={`${insight.asset_id}-${insight.category}`}
              className="rounded-xl border border-amber-200 bg-amber-50 p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                  <AlertTriangle className="h-4 w-4 text-[#E9A23B]" />
                  Recurring-issue candidate • {insight.count} incidents in 30 days
                </p>
                <span className="rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-[#142B45]">
                  {insight.location}
                </span>
              </div>

              <h2 className="mt-2 text-xl font-semibold text-[#142B45]">
                {insight.asset_code} ({insight.asset_name}) — {insight.category}
              </h2>

              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-700">
                {insight.explanation}
              </p>
              <p className="mt-2 max-w-3xl text-sm font-medium text-[#142B45]">
                Suggested next step: {insight.suggested_next_step}
              </p>

              {insight.incidents.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200/80 bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Supporting incident records ({insight.incidents.length})
                  </p>
                  <div className="mt-2 divide-y divide-slate-100">
                    {insight.incidents.map((inc) => (
                      <Link
                        key={inc.id}
                        href={`/incidents/${inc.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:text-[#16A6A0]"
                      >
                        <span className="font-medium text-[#142B45]">{inc.title}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-400">
                            {new Date(inc.created_at).toLocaleDateString()}
                          </span>
                          <StatusBadge value={inc.status} />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-3 text-xs text-slate-500">
                Grounded solely in stored incident records. AI does not determine technical root cause or safety status.
              </p>
            </section>
          ))}
        </div>
      )}

      <div className="mt-7 grid gap-6 lg:grid-cols-2">
        <IntelligenceChart
          title="30-day incidents by category"
          data={analysis.by_category}
          color="#16A6A0"
        />
        <IntelligenceChart
          title="30-day incidents by location"
          data={analysis.by_location}
          color="#142B45"
        />
      </div>
    </div>
  );
}
