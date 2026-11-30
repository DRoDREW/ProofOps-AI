import Link from "next/link";

const incidents = [
  { id: "demo-3", title: "AC-003 leaks during operation", category: "HVAC", urgency: "high", status: "pending_verification" },
  { id: "demo-2", title: "AC-003 condensate overflow", category: "HVAC", urgency: "high", status: "assigned" },
  { id: "demo-1", title: "Water leaking below AC-003", category: "HVAC", urgency: "medium", status: "reported" },
];

export default function IncidentsPage() {
  return (
    <div>
      <div className="mb-7 flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Maintenance reports</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Incidents</h1>
        </div>
        <Link href="/incidents/new" className="h-11 rounded-lg bg-[#142B45] px-4 py-3 text-sm font-semibold text-white">
          Report incident
        </Link>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-[1fr_140px_100px_160px] border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 max-md:hidden">
          <span>Incident</span><span>Category</span><span>Urgency</span><span>Status</span>
        </div>
        {incidents.map((incident) => (
          <Link key={incident.id} href={`/incidents/${incident.id}?demo=true`} className="grid grid-cols-[1fr_140px_100px_160px] items-center border-b border-slate-100 px-5 py-4 text-sm last:border-0 max-md:grid-cols-2 max-md:gap-2">
            <span className="font-medium text-slate-800">{incident.title}</span>
            <span className="text-slate-500">{incident.category}</span>
            <span className="text-slate-500">{incident.urgency}</span>
            <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{incident.status}</span>
          </Link>
        ))}
      </section>
    </div>
  );
}
