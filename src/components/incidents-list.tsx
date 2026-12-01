"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

export type IncidentRow = {
  id: string;
  title: string;
  category: string | null;
  urgency: string | null;
  status: string;
  created_at?: string;
  asset_code?: string | null;
  location?: string | null;
};

export function IncidentsList({
  initialIncidents,
  live,
}: {
  initialIncidents: IncidentRow[];
  live: boolean;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of initialIncidents) {
      if (item.category) set.add(item.category);
    }
    return ["all", ...Array.from(set)];
  }, [initialIncidents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialIncidents.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.category ?? ""} ${item.asset_code ?? ""} ${item.location ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [initialIncidents, query, statusFilter, categoryFilter]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Maintenance reports</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Incidents</h1>
        </div>
        <Link
          href="/incidents/new"
          className="inline-flex h-11 items-center rounded-xl bg-[#142B45] px-4 text-sm font-semibold text-white hover:bg-[#1b3a5c]"
        >
          Report incident
        </Link>
      </div>

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_180px_160px]">
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, asset code, or location..."
            className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm"
          />
        </label>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
        >
          <option value="all">All statuses</option>
          <option value="reported">Reported</option>
          <option value="analyzing">Analyzing</option>
          <option value="needs_information">Needs info</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In progress</option>
          <option value="pending_verification">Pending verification</option>
          <option value="needs_rework">Needs rework</option>
          <option value="verified">Verified</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === "all" ? "All categories" : cat}
            </option>
          ))}
        </select>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-xs font-semibold text-slate-500">
          <span>{live ? "Supabase live data" : "Seeded demo data"}</span>
          <span>
            Showing {filtered.length} of {initialIncidents.length}
          </span>
        </div>
        <div className="grid grid-cols-[1fr_130px_110px_110px_165px] border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 max-md:hidden">
          <span>Incident</span>
          <span>Asset</span>
          <span>Category</span>
          <span>Urgency</span>
          <span>Status</span>
        </div>
        {filtered.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No incidents match your current filters.
          </div>
        ) : (
          filtered.map((incident) => (
            <Link
              key={incident.id}
              href={`/incidents/${incident.id}?demo=${live ? "false" : "true"}`}
              className="grid grid-cols-[1fr_130px_110px_110px_165px] items-center gap-2 border-b border-slate-100 px-5 py-4 text-sm transition-colors last:border-0 hover:bg-slate-50 max-md:grid-cols-1"
            >
              <div>
                <p className="font-medium text-[#142B45]">{incident.title}</p>
                {incident.location && (
                  <p className="mt-0.5 text-xs text-slate-500">{incident.location}</p>
                )}
              </div>
              <span className="text-xs font-medium text-slate-600">
                {incident.asset_code ?? "Unconfirmed"}
              </span>
              <span className="text-slate-600">{incident.category ?? "General"}</span>
              <div>
                <StatusBadge value={incident.urgency ?? "low"} />
              </div>
              <div>
                <StatusBadge value={incident.status} />
              </div>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
