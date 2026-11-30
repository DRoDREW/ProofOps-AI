import { AlertTriangle, CheckCircle2, ClipboardList, RefreshCw } from "lucide-react";

const kpis = [
  { label: "Total incidents", value: "3", icon: ClipboardList },
  { label: "Open work orders", value: "1", icon: AlertTriangle },
  { label: "Pending verification", value: "1", icon: RefreshCw },
  { label: "Verified work orders", value: "0", icon: CheckCircle2 },
];

export default function DashboardPage() {
  return (
    <div>
      <div className="mb-7 flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Demo facility</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Operations dashboard</h1>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          Seeded demo data
        </span>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <article key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{kpi.label}</p>
              <kpi.icon className="h-5 w-5 text-[#16A6A0]" />
            </div>
            <p className="mt-3 text-3xl font-semibold text-[#142B45]">{kpi.value}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-[#142B45]">Recent incidents</p>
            <p className="mt-1 text-sm text-slate-500">Latest reported maintenance activity</p>
          </div>
        </div>
        <div className="mt-5 divide-y divide-slate-100">
          {[
            ["AC-003 leaks during operation", "HVAC", "pending_verification"],
            ["AC-003 condensate overflow", "HVAC", "assigned"],
            ["Water leaking below AC-003", "HVAC", "reported"],
          ].map(([title, category, status]) => (
            <div key={title} className="flex items-center justify-between py-4 text-sm">
              <div>
                <p className="font-medium text-slate-800">{title}</p>
                <p className="mt-1 text-xs text-slate-500">{category}</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
