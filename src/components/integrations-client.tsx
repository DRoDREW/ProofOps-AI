"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  DatabaseZap,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import type { IntegrationConfig, IntegrationEvent } from "../../types/database";

type WorkOrderOption = {
  id: string;
  title: string;
  status: string;
};

export function IntegrationsClient({
  initialConfigs,
  initialEvents,
  workOrders,
  canManage,
  live,
}: {
  initialConfigs: IntegrationConfig[];
  initialEvents: IntegrationEvent[];
  workOrders: WorkOrderOption[];
  canManage: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [configs, setConfigs] = useState(initialConfigs);
  const [events, setEvents] = useState(initialEvents);

  // WhatsApp simulator state
  const [waFrom, setWaFrom] = useState("+62-812-8899-1122");
  const [waSender, setWaSender] = useState("Rina (Floor 2 Admin)");
  const [waAsset, setWaAsset] = useState("AC-003");
  const [waLocation, setWaLocation] = useState("Office Level 2");
  const [waMessage, setWaMessage] = useState(
    "Air menetes cukup deras dari unit AC-003 di ruang meeting lantai 2.",
  );
  const [waHasPhoto, setWaHasPhoto] = useState(false);
  const [waReply, setWaReply] = useState<string | null>(null);

  // IoT telemetry state
  const [iotSensorId, setIotSensorId] = useState("SNS-PAN-AC003");
  const [iotAssetCode, setIotAssetCode] = useState("AC-003");
  const [iotMetric, setIotMetric] = useState("condensate_level_mm");
  const [iotValue, setIotValue] = useState("21.5");
  const [iotThreshold, setIotThreshold] = useState("15");
  const [iotUnit, setIotUnit] = useState("mm");
  const [iotAutoSchedule, setIotAutoSchedule] = useState(true);

  // ERP / CMMS state
  const [erpProvider, setErpProvider] = useState<"erp" | "cmms">("cmms");
  const [selectedWoId, setSelectedWoId] = useState(workOrders[0]?.id ?? "demo-wo-1");
  const [costCenter, setCostCenter] = useState("FAC-JKT-02");

  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function refreshIntegrationState() {
    const res = await fetch("/api/integrations");
    if (res.ok) {
      const data = await res.json();
      setConfigs(data.configs ?? configs);
      setEvents(data.events ?? events);
    }
    router.refresh();
  }

  async function handleWhatsAppSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy("whatsapp");
    setFeedback(null);
    setWaReply(null);

    try {
      const res = await fetch("/api/integrations/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: waFrom,
          sender_name: waSender,
          message: waMessage,
          location: waLocation,
          asset_code: waAsset || undefined,
          has_photo: waHasPhoto,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "WhatsApp webhook failed" });
      } else {
        setWaReply(payload.outbound_reply);
        setFeedback({
          type: "ok",
          text: `WhatsApp report processed → Incident ${payload.incident_id} (${payload.status}).`,
        });
        await refreshIntegrationState();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleIotSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy("iot");
    setFeedback(null);

    try {
      const res = await fetch("/api/integrations/iot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sensor_id: iotSensorId,
          asset_code: iotAssetCode,
          metric: iotMetric,
          value: Number(iotValue),
          threshold: Number(iotThreshold),
          unit: iotUnit,
          auto_schedule: iotAutoSchedule,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "IoT telemetry ingestion failed" });
      } else if (!payload.breached) {
        setFeedback({ type: "ok", text: payload.message });
        await refreshIntegrationState();
      } else {
        setFeedback({
          type: "ok",
          text: `IoT breach detected → Incident ${payload.incident_id}${
            payload.auto_assigned
              ? ` & auto-assigned to ${payload.auto_assigned.name} (score ${payload.auto_assigned.score})`
              : ""
          }.`,
        });
        await refreshIntegrationState();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleErpSync() {
    setBusy("erp");
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/erp-cmms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_work_order",
          provider: erpProvider,
          work_order_id: selectedWoId,
          cost_center: costCenter,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Sync failed" });
      } else {
        setFeedback({
          type: "ok",
          text: `Synced work order to ${erpProvider.toUpperCase()} as ${payload.external_ref}.`,
        });
        await refreshIntegrationState();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleImportSampleAssets() {
    setBusy("import");
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/erp-cmms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_assets",
          provider: erpProvider,
          assets: [
            {
              asset_code: "CHILLER-02",
              name: "Rooftop Chiller Unit 2",
              category: "HVAC",
              location: "Rooftop Mechanical Deck",
              external_cmms_id: "CMMS-AST-402",
              latitude: -6.2086,
              longitude: 106.8219,
            },
          ],
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Asset import failed" });
      } else {
        setFeedback({
          type: "ok",
          text: `Imported ${payload.imported_count} asset(s) from ${erpProvider.toUpperCase()} into registry.`,
        });
        await refreshIntegrationState();
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">
            Enterprise ecosystem connectors
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">
            WhatsApp, IoT, ERP & CMMS Integrations
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Live webhook & sync storage" : "Sandbox demo event stream"} • Configure endpoints in{" "}
            <Link href="/settings" className="font-semibold text-[#16A6A0] hover:underline">
              Settings
            </Link>
          </p>
        </div>

        <button
          type="button"
          onClick={refreshIntegrationState}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh event stream
        </button>
      </div>

      {/* Connector Status Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {configs.map((cfg) => (
          <div key={cfg.provider} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {cfg.provider}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                  cfg.status === "connected"
                    ? "bg-emerald-100 text-emerald-800"
                    : cfg.status === "sandbox"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {cfg.status}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold text-[#142B45]">{cfg.display_name}</p>
            <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
              {cfg.endpoint_url ?? "/api/integrations"}
            </p>
          </div>
        ))}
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

      <div className="grid gap-6 lg:grid-cols-3">
        {/* 1. WhatsApp Webhook Intake */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
            <MessageSquare className="h-4 w-4 text-[#16A6A0]" />
            WhatsApp Business Intake
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Converts incoming WhatsApp reports into structured incidents with AI analysis and
            automatic blind-spot follow-up prompts.
          </p>

          <form onSubmit={handleWhatsAppSubmit} className="mt-4 grid gap-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 font-medium text-slate-700">
                Phone
                <input
                  value={waFrom}
                  onChange={(e) => setWaFrom(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
              <label className="grid gap-1 font-medium text-slate-700">
                Sender
                <input
                  value={waSender}
                  onChange={(e) => setWaSender(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 font-medium text-slate-700">
                Asset code (optional)
                <input
                  value={waAsset}
                  onChange={(e) => setWaAsset(e.target.value)}
                  placeholder="AC-003"
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
              <label className="grid gap-1 font-medium text-slate-700">
                Location
                <input
                  value={waLocation}
                  onChange={(e) => setWaLocation(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
            </div>
            <label className="grid gap-1 font-medium text-slate-700">
              WhatsApp message
              <textarea
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                rows={3}
                className="rounded-lg border border-slate-300 p-2.5 font-normal"
              />
            </label>
            <label className="flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={waHasPhoto}
                onChange={(e) => setWaHasPhoto(e.target.checked)}
                className="accent-[#16A6A0]"
              />
              Simulate photo attached in WhatsApp message
            </label>
            <button
              type="submit"
              disabled={busy !== null}
              className="mt-1 h-10 rounded-xl bg-[#142B45] text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
            >
              {busy === "whatsapp" ? "Processing webhook..." : "Send test WhatsApp message"}
            </button>
          </form>

          {waReply && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <p className="font-semibold">Outbound WhatsApp reply:</p>
              <p className="mt-1">{waReply}</p>
            </div>
          )}
        </section>

        {/* 2. IoT Sensor Telemetry Trigger */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
            <Cpu className="h-4 w-4 text-[#16A6A0]" />
            IoT Sensor Telemetry
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Ingests sensor readings; threshold breaches automatically open an incident and can
            auto-assign the best available technician.
          </p>

          <form onSubmit={handleIotSubmit} className="mt-4 grid gap-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 font-medium text-slate-700">
                Sensor ID
                <input
                  value={iotSensorId}
                  onChange={(e) => setIotSensorId(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
              <label className="grid gap-1 font-medium text-slate-700">
                Asset code
                <input
                  value={iotAssetCode}
                  onChange={(e) => setIotAssetCode(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
            </div>
            <label className="grid gap-1 font-medium text-slate-700">
              Telemetry metric
              <input
                value={iotMetric}
                onChange={(e) => setIotMetric(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="grid gap-1 font-medium text-slate-700">
                Value
                <input
                  type="number"
                  step="0.1"
                  value={iotValue}
                  onChange={(e) => setIotValue(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
              <label className="grid gap-1 font-medium text-slate-700">
                Threshold
                <input
                  type="number"
                  step="0.1"
                  value={iotThreshold}
                  onChange={(e) => setIotThreshold(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
              <label className="grid gap-1 font-medium text-slate-700">
                Unit
                <input
                  value={iotUnit}
                  onChange={(e) => setIotUnit(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={iotAutoSchedule}
                onChange={(e) => setIotAutoSchedule(e.target.checked)}
                className="accent-[#16A6A0]"
              />
              Auto-schedule technician if threshold is breached
            </label>
            <button
              type="submit"
              disabled={busy !== null}
              className="mt-1 h-10 rounded-xl bg-[#142B45] text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
            >
              {busy === "iot" ? "Ingesting telemetry..." : "Send telemetry payload"}
            </button>
          </form>
        </section>

        {/* 3. ERP & CMMS Sync Bridge */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
            <DatabaseZap className="h-4 w-4 text-[#16A6A0]" />
            ERP & CMMS Bridge
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Synchronize ProofOps work orders & verification proofs to SAP PM / Odoo / Maximo /
            UpKeep, or import asset master records.
          </p>

          <div className="mt-4 grid gap-3 text-xs">
            <label className="grid gap-1 font-medium text-slate-700">
              Target adapter
              <select
                value={erpProvider}
                onChange={(e) => setErpProvider(e.target.value as "erp" | "cmms")}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal"
              >
                <option value="cmms">CMMS (Maximo / UpKeep / MaintainX)</option>
                <option value="erp">ERP (SAP PM / Odoo Maintenance)</option>
              </select>
            </label>

            <label className="grid gap-1 font-medium text-slate-700">
              Work order to push
              <select
                value={selectedWoId}
                onChange={(e) => setSelectedWoId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-normal"
              >
                {workOrders.length === 0 ? (
                  <option value="demo-wo-1">Investigate AC-003 condensate leak (demo)</option>
                ) : (
                  workOrders.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.status})
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="grid gap-1 font-medium text-slate-700">
              ERP Cost Center
              <input
                value={costCenter}
                onChange={(e) => setCostCenter(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 px-2.5 font-normal"
              />
            </label>

            <button
              type="button"
              disabled={!canManage || busy !== null}
              onClick={handleErpSync}
              className="mt-1 h-10 rounded-xl bg-[#142B45] text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
            >
              {busy === "erp" ? "Syncing..." : `Push work order to ${erpProvider.toUpperCase()}`}
            </button>

            <button
              type="button"
              disabled={!canManage || busy !== null}
              onClick={handleImportSampleAssets}
              className="h-9 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#142B45] hover:bg-slate-50 disabled:opacity-60"
            >
              {busy === "import" ? "Importing..." : "Import sample CHILLER-02 asset"}
            </button>

            {!canManage && (
              <p className="text-[11px] text-amber-800">
                Switch role to Supervisor or Manager to run ERP/CMMS sync actions.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Integration Event Log */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
            <Activity className="h-4 w-4 text-[#16A6A0]" />
            Recent Integration Events ({events.length})
          </h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Direction</th>
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">External Ref</th>
                <th className="py-2.5 pr-4">Payload Summary</th>
                <th className="py-2.5 pr-4">Linked Record</th>
                <th className="py-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-3 pr-4 font-bold uppercase text-[#142B45]">{ev.provider}</td>
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {ev.direction === "inbound" ? (
                        <ArrowDownLeft className="h-3 w-3 text-[#16A6A0]" />
                      ) : (
                        <ArrowUpRight className="h-3 w-3 text-[#142B45]" />
                      )}
                      {ev.direction}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-medium text-slate-800">{ev.event_type}</td>
                  <td className="py-3 pr-4 font-mono text-slate-500">{ev.external_ref ?? "—"}</td>
                  <td className="max-w-xs truncate py-3 pr-4 text-slate-600">
                    {JSON.stringify(ev.payload)}
                  </td>
                  <td className="py-3 pr-4">
                    {ev.linked_incident_id ? (
                      <Link
                        href={`/incidents/${ev.linked_incident_id}`}
                        className="font-semibold text-[#16A6A0] hover:underline"
                      >
                        View incident
                      </Link>
                    ) : ev.linked_work_order_id ? (
                      <Link
                        href="/work-orders"
                        className="font-semibold text-[#16A6A0] hover:underline"
                      >
                        View work order
                      </Link>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 text-slate-400">
                    {new Date(ev.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
