"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, Plus } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

export type AssetWithHistory = {
  id: string;
  asset_code: string;
  name: string;
  category: string | null;
  location: string;
  incident_count: number;
  recent_incidents: Array<{
    id: string;
    title: string;
    status: string;
    created_at: string;
  }>;
};

export function AssetsClient({
  initialAssets,
  canCreate,
  live,
}: {
  initialAssets: AssetWithHistory[];
  canCreate: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [assets, setAssets] = useState(initialAssets);
  const [selectedId, setSelectedId] = useState<string>(initialAssets[0]?.id ?? "");
  const [showAdd, setShowAdd] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("HVAC");
  const [location, setLocation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = assets.find((a) => a.id === selectedId) ?? assets[0] ?? null;

  async function handleAddAsset(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const res = await fetch("/api/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        asset_code: code,
        name,
        category,
        location,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Unable to create asset");
      setSaving(false);
      return;
    }

    const created: AssetWithHistory = {
      ...data.asset,
      incident_count: 0,
      recent_incidents: [],
    };
    setAssets((curr) => [...curr, created]);
    setSelectedId(created.id);
    setShowAdd(false);
    setCode("");
    setName("");
    setLocation("");
    setSaving(false);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Equipment registry</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Assets</h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Supabase live data" : "Seeded demo data"} • {assets.length} registered assets
          </p>
        </div>
        {canCreate && live && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#142B45] px-4 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Add asset
          </button>
        )}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddAsset}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="font-semibold text-[#142B45]">Register new facility asset</h2>
          {error && (
            <p className="mt-2 text-xs text-rose-700">{error}</p>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g. AC-004)"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asset name"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-lg bg-[#16A6A0] px-4 text-xs font-semibold text-white"
            >
              {saving ? "Saving..." : "Save asset"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-[110px_1fr_110px_1fr_90px] border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 max-sm:hidden">
            <span>Code</span>
            <span>Name</span>
            <span>Category</span>
            <span>Location</span>
            <span>Incidents</span>
          </div>
          {assets.map((asset) => {
            const active = selected?.id === asset.id;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => setSelectedId(asset.id)}
                className={`grid w-full grid-cols-[110px_1fr_110px_1fr_90px] items-center gap-2 border-b border-slate-100 px-5 py-4 text-left text-sm transition-colors last:border-0 max-sm:grid-cols-2 ${
                  active ? "bg-slate-50" : "hover:bg-slate-50/70"
                }`}
              >
                <span className="font-semibold text-[#142B45]">{asset.asset_code}</span>
                <span className="font-medium text-slate-800">{asset.name}</span>
                <span className="text-slate-600">{asset.category ?? "General"}</span>
                <span className="text-slate-500">{asset.location}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-center text-xs font-semibold text-slate-700">
                  {asset.incident_count}
                </span>
              </button>
            );
          })}
        </section>

        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          {selected ? (
            <>
              <div className="flex items-center gap-2">
                <Boxes className="h-4 w-4 text-[#16A6A0]" />
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Asset detail
                </p>
              </div>
              <h2 className="mt-2 text-xl font-semibold text-[#142B45]">
                {selected.asset_code} — {selected.name}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {selected.category ?? "General"} • {selected.location}
              </p>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Incident history ({selected.incident_count})
                </p>
                {selected.recent_incidents.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No incidents recorded for this asset.</p>
                ) : (
                  <div className="mt-3 grid gap-2.5">
                    {selected.recent_incidents.map((inc) => (
                      <Link
                        key={inc.id}
                        href={`/incidents/${inc.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 text-xs hover:bg-slate-50"
                      >
                        <span className="font-medium text-[#142B45]">{inc.title}</span>
                        <StatusBadge value={inc.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Select an asset to inspect its history.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
