"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { AutoScheduleResult } from "@/lib/scheduling/auto-scheduler";
import { StatusBadge } from "@/components/status-badge";
import type { Technician, TechnicianGpsLog } from "../../types/database";

type SiteAsset = {
  id: string;
  asset_code: string;
  name: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
};

type DispatchWorkOrder = {
  id: string;
  title: string;
  priority: string | null;
  status: string;
  assigned_technician_id?: string | null;
  assignment_mode?: string | null;
  category: string;
  location: string;
};

function projectToPercent(lat: number, lng: number) {
  // Bounding box around Jakarta demo facility complex (-6.2078..-6.2098, 106.8204..106.8229)
  const minLat = -6.2098;
  const maxLat = -6.2078;
  const minLng = 106.8204;
  const maxLng = 106.8229;

  const x = ((lng - minLng) / (maxLng - minLng)) * 84 + 8;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 80 + 10;

  return {
    x: Math.max(6, Math.min(94, x)),
    y: Math.max(8, Math.min(92, y)),
  };
}

export function DispatchClient({
  initialTechnicians,
  initialGpsLogs,
  assets,
  workOrders,
  geofenceRadiusMeters,
  canManage,
  live,
}: {
  initialTechnicians: Technician[];
  initialGpsLogs: TechnicianGpsLog[];
  assets: SiteAsset[];
  workOrders: DispatchWorkOrder[];
  geofenceRadiusMeters: number;
  canManage: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [technicians, setTechnicians] = useState(initialTechnicians);
  const [gpsLogs, setGpsLogs] = useState(initialGpsLogs);

  // Auto-scheduler state
  const [selectedWoId, setSelectedWoId] = useState(workOrders[0]?.id ?? "demo-wo-1");
  const [category, setCategory] = useState(workOrders[0]?.category ?? "HVAC");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "critical">(
    (workOrders[0]?.priority as "low" | "medium" | "high" | "critical") ?? "high",
  );
  const [schedulePlan, setSchedulePlan] = useState<AutoScheduleResult | null>(null);
  const [scheduling, setScheduling] = useState(false);

  // GPS Live Tracker state
  const [selectedTechId, setSelectedTechId] = useState(initialTechnicians[0]?.id ?? "");
  const [liveTrackingOn, setLiveTrackingOn] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function refreshTracking() {
    const res = await fetch("/api/tracking/gps");
    if (res.ok) {
      const data = await res.json();
      setTechnicians(data.technicians ?? technicians);
      setGpsLogs(data.gps_logs ?? gpsLogs);
    }
  }

  useEffect(() => {
    if (!liveTrackingOn) return;
    const timer = setInterval(() => {
      refreshTracking().catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTrackingOn]);

  async function runAutoSchedule(preview: boolean, preferredTechId?: string) {
    setScheduling(true);
    setFeedback(null);
    const wo = workOrders.find((w) => w.id === selectedWoId);
    try {
      const res = await fetch("/api/scheduling/auto-assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          work_order_id: selectedWoId,
          category: wo?.category ?? category,
          priority: (wo?.priority as "low" | "medium" | "high" | "critical") ?? priority,
          location: wo?.location ?? "Office Level 2",
          preview,
          preferred_technician_id: preferredTechId,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Scheduling failed" });
      } else {
        setSchedulePlan(payload);
        if (!preview && payload.selected) {
          setFeedback({
            type: "ok",
            text: `Auto-scheduled ${payload.selected.full_name} (score ${payload.selected.total_score}/100, SLA ${payload.sla_hours}h).`,
          });
          await refreshTracking();
          router.refresh();
        }
      }
    } finally {
      setScheduling(false);
    }
  }

  async function sendGpsPing(coords: {
    lat: number;
    lng: number;
    accuracy?: number;
    eventType: "ping" | "check_in" | "check_out";
    note: string;
  }) {
    if (!selectedTechId) return;
    setPinging(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tracking/gps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          technician_id: selectedTechId,
          work_order_id: selectedWoId || null,
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy_meters: coords.accuracy ?? 10,
          event_type: coords.eventType,
          status_note: coords.note,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "GPS ping failed" });
      } else {
        setFeedback({
          type: "ok",
          text: `GPS ${coords.eventType.replace("_", " ")} recorded (${Math.round(payload.distance_to_site_meters)}m from target • ${payload.within_geofence ? "Inside geofence" : "Outside geofence"}).`,
        });
        await refreshTracking();
      }
    } finally {
      setPinging(false);
    }
  }

  function handleRealBrowserGps(eventType: "ping" | "check_in") {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({
        type: "err",
        text: "Browser Geolocation API is unavailable. Use simulated site ping instead.",
      });
      return;
    }
    setPinging(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        sendGpsPing({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          eventType,
          note: `Real browser GPS ${eventType} (±${Math.round(pos.coords.accuracy)}m)`,
        });
      },
      () => {
        setPinging(false);
        setFeedback({
          type: "err",
          text: "Location permission denied or unavailable. Use simulated facility coordinates.",
        });
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function handleSimulateApproach(eventType: "ping" | "check_in") {
    const targetAsset = assets[0];
    const baseLat = targetAsset?.latitude ?? -6.2088;
    const baseLng = targetAsset?.longitude ?? 106.8215;
    const offset = eventType === "check_in" ? 0.00005 : 0.00035;
    sendGpsPing({
      lat: baseLat + offset,
      lng: baseLng - offset,
      accuracy: 8,
      eventType,
      note:
        eventType === "check_in"
          ? `Simulated arrival check-in at ${targetAsset?.asset_code ?? "AC-003"}`
          : `Simulated en-route ping toward ${targetAsset?.asset_code ?? "AC-003"}`,
    });
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">
            Auto-scheduling & real-time field telemetry
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">
            Technician Dispatch & GPS Live Tracking
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Supabase live telemetry" : "Demo facility coordinates"} • Geofence radius:{" "}
            {geofenceRadiusMeters}m
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLiveTrackingOn((v) => !v)}
          className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
            liveTrackingOn
              ? "bg-[#16A6A0] text-white"
              : "border border-slate-200 bg-white text-[#142B45] hover:bg-slate-50"
          }`}
        >
          <Radio className={`h-4 w-4 ${liveTrackingOn ? "animate-pulse" : ""}`} />
          {liveTrackingOn ? "Live polling active (5s)" : "Enable live auto-refresh"}
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Interactive Facility GPS Radar / Map */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
              <Compass className="h-4 w-4 text-[#16A6A0]" />
              Live GPS Field Map (Facility Complex)
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A6A0]" /> Asset / Geofence
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#142B45]" /> Technician
              </span>
            </div>
          </div>

          <div className="relative mt-4 h-80 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {/* Coordinate grid */}
            <div
              className="absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  "linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to bottom, #cbd5e1 1px, transparent 1px)",
                backgroundSize: "40px 40px",
              }}
            />

            {/* Assets & Geofences */}
            {assets.map((asset) => {
              const lat = asset.latitude ?? -6.2088;
              const lng = asset.longitude ?? 106.8215;
              const pos = projectToPercent(lat, lng);
              return (
                <div
                  key={asset.id}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-[#16A6A0]/60 bg-[#16A6A0]/10">
                    <span className="h-3 w-3 rounded-full bg-[#16A6A0] ring-2 ring-white" />
                  </div>
                  <span className="mt-1 block whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-center text-[10px] font-semibold text-[#142B45] shadow-sm">
                    {asset.asset_code} ({asset.location})
                  </span>
                </div>
              );
            })}

            {/* Live Technicians */}
            {technicians.map((tech) => {
              const lat = tech.current_lat ?? -6.2088;
              const lng = tech.current_lng ?? 106.8215;
              const pos = projectToPercent(lat, lng);
              const selected = tech.id === selectedTechId;
              return (
                <button
                  key={tech.id}
                  type="button"
                  onClick={() => setSelectedTechId(tech.id)}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-left transition-all"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-md ring-2 ${
                      selected
                        ? "bg-[#E9A23B] ring-[#142B45]"
                        : tech.shift_status === "available"
                          ? "bg-[#142B45] ring-white"
                          : "bg-slate-600 ring-white"
                    }`}
                  >
                    {tech.full_name
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)}
                  </span>
                  <span className="mt-1 block whitespace-nowrap rounded bg-[#142B45] px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
                    {tech.full_name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Technician Telemetry Controls */}
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-semibold text-[#142B45]">
                Active technician beacon:
                <select
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                  className="ml-2 h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-normal"
                >
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.shift_status})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pinging}
                  onClick={() => handleRealBrowserGps("ping")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#142B45] hover:bg-slate-100 disabled:opacity-60"
                >
                  <LocateFixed className="h-3.5 w-3.5 text-[#16A6A0]" />
                  Send real browser GPS
                </button>
                <button
                  type="button"
                  disabled={pinging}
                  onClick={() => handleSimulateApproach("ping")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Simulate en-route ping
                </button>
                <button
                  type="button"
                  disabled={pinging}
                  onClick={() => handleSimulateApproach("check_in")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#142B45] px-3 text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Geofence check-in
                </button>
              </div>
            </div>
          </div>

          {/* Technician Roster */}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {technicians.map((tech) => (
              <div
                key={tech.id}
                onClick={() => setSelectedTechId(tech.id)}
                className={`cursor-pointer rounded-xl border p-3 text-xs transition-colors ${
                  selectedTechId === tech.id
                    ? "border-[#16A6A0] bg-[#16A6A0]/5"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#142B45]">{tech.full_name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      tech.shift_status === "available"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {tech.shift_status}
                  </span>
                </div>
                <p className="mt-1 text-slate-500">
                  Skills: {tech.skills.join(", ")}
                </p>
                <p className="mt-1 text-slate-500">
                  Load: {tech.active_work_orders}/{tech.max_active_orders} orders
                </p>
                <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                  {tech.current_lat?.toFixed(4)}, {tech.current_lng?.toFixed(4)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Automatic Technician Scheduling Panel */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
            <Sparkles className="h-4 w-4 text-[#16A6A0]" />
            Automatic Technician Scheduling
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Deterministic weighted dispatch scoring: Skill Match (45 pts) + GPS Proximity (30 pts) +
            Workload Balance (25 pts).
          </p>

          <div className="mt-4 grid gap-3 text-xs">
            <label className="grid gap-1 font-medium text-slate-700">
              Target work order
              <select
                value={selectedWoId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedWoId(id);
                  const found = workOrders.find((w) => w.id === id);
                  if (found) {
                    setCategory(found.category);
                    if (
                      found.priority === "low" ||
                      found.priority === "medium" ||
                      found.priority === "high" ||
                      found.priority === "critical"
                    ) {
                      setPriority(found.priority);
                    }
                  }
                }}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal"
              >
                {workOrders.length === 0 ? (
                  <option value="demo-wo-1">Investigate AC-003 condensate leak (HVAC)</option>
                ) : (
                  workOrders.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.category} • {w.status})
                    </option>
                  ))
                )}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 font-medium text-slate-700">
                Required skill category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal"
                >
                  <option value="HVAC">HVAC</option>
                  <option value="Plumbing">Plumbing</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Lift">Lift</option>
                  <option value="General">General</option>
                </select>
              </label>

              <label className="grid gap-1 font-medium text-slate-700">
                Urgency / SLA tier
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as "low" | "medium" | "high" | "critical")
                  }
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal"
                >
                  <option value="critical">Critical (4h SLA)</option>
                  <option value="high">High (12h SLA)</option>
                  <option value="medium">Medium (24h SLA)</option>
                  <option value="low">Low (72h SLA)</option>
                </select>
              </label>
            </div>

            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={scheduling}
                onClick={() => runAutoSchedule(true)}
                className="h-10 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#142B45] hover:bg-slate-50 disabled:opacity-60"
              >
                {scheduling ? "Scoring..." : "Preview candidate ranking"}
              </button>
              <button
                type="button"
                disabled={scheduling || !canManage}
                onClick={() => runAutoSchedule(false)}
                className="h-10 rounded-xl bg-[#142B45] text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
              >
                {scheduling ? "Assigning..." : "Auto-assign best technician"}
              </button>
            </div>

            {!canManage && (
              <p className="text-[11px] text-amber-800">
                Switch role to Supervisor or Manager in the sidebar to persist technician
                assignments.
              </p>
            )}
          </div>

          {schedulePlan && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#142B45]">
                  Ranked candidates (SLA {schedulePlan.sla_hours}h)
                </span>
                <span className="text-slate-400">
                  Due {new Date(schedulePlan.due_at).toLocaleString()}
                </span>
              </div>

              <div className="mt-3 grid gap-2.5">
                {schedulePlan.candidates.map((cand, index) => (
                  <div
                    key={cand.technician_id}
                    className={`rounded-xl border p-3 text-xs ${
                      index === 0
                        ? "border-[#16A6A0] bg-[#16A6A0]/5"
                        : "border-slate-200 bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-[#142B45]">
                        <UserCheck className="h-3.5 w-3.5 text-[#16A6A0]" />
                        #{index + 1} {cand.full_name}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 font-bold text-[#142B45] border border-slate-200">
                        {cand.total_score} pts
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">{cand.reason}</p>
                    <div className="mt-2 flex gap-2 text-[10px] text-slate-500">
                      <span>Skill: {cand.skill_score}/45</span>
                      <span>•</span>
                      <span>Proximity: {cand.proximity_score}/30</span>
                      <span>•</span>
                      <span>Workload: {cand.workload_score}/25</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* GPS Ping History Log */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-[#142B45]">
          Recent GPS Telemetry & Check-in Logs ({gpsLogs.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Technician</th>
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">Coordinates</th>
                <th className="py-2.5 pr-4">Site Distance</th>
                <th className="py-2.5 pr-4">Geofence</th>
                <th className="py-2.5 pr-4">Note</th>
                <th className="py-2.5">Recorded at</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {gpsLogs.map((log) => {
                const techName =
                  technicians.find((t) => t.id === log.technician_id)?.full_name ??
                  log.technician_id.slice(0, 8);
                return (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 font-semibold text-[#142B45]">{techName}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge value={log.event_type} />
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-600">
                      {log.latitude.toFixed(5)}, {log.longitude.toFixed(5)}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {log.distance_to_site_meters !== null
                        ? `${Math.round(log.distance_to_site_meters)} m`
                        : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      {log.within_geofence ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Inside
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Outside
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{log.status_note ?? "—"}</td>
                    <td className="py-3 text-slate-400">
                      {new Date(log.recorded_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
