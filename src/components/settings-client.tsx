"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  MapPin,
  PlugZap,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import type {
  IntegrationConfig,
  IntegrationStatus,
  OrganizationSettings,
  UserRole,
} from "../../types/database";

type SettingsSession = {
  mode: "authenticated" | "demo";
  fullName: string;
  role: UserRole;
  email: string | null;
  organizationId: string;
};

export function SettingsClient({
  session,
  initialSettings,
  initialIntegrations,
  canEditOrg,
  live,
}: {
  session: SettingsSession;
  initialSettings: OrganizationSettings;
  initialIntegrations: IntegrationConfig[];
  canEditOrg: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [orgName, setOrgName] = useState(initialSettings.organization_name);
  const [fullName, setFullName] = useState(session.fullName);
  const [thresholdCount, setThresholdCount] = useState(
    String(initialSettings.recurring_threshold_count),
  );
  const [windowDays, setWindowDays] = useState(String(initialSettings.recurring_window_days));
  const [autoSchedule, setAutoSchedule] = useState(initialSettings.auto_schedule_enabled);
  const [requireGps, setRequireGps] = useState(initialSettings.require_gps_checkin);
  const [geofenceRadius, setGeofenceRadius] = useState(
    String(initialSettings.geofence_radius_meters),
  );
  const [requireBeforePhoto, setRequireBeforePhoto] = useState(
    initialSettings.require_before_photo,
  );
  const [requireAfterPhoto, setRequireAfterPhoto] = useState(
    initialSettings.require_after_photo,
  );

  const [integrations, setIntegrations] = useState<IntegrationConfig[]>(initialIntegrations);
  const [saving, setSaving] = useState(false);
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization_name: orgName,
          full_name: fullName,
          recurring_threshold_count: Number(thresholdCount) || 3,
          recurring_window_days: Number(windowDays) || 30,
          auto_schedule_enabled: autoSchedule,
          require_gps_checkin: requireGps,
          geofence_radius_meters: Number(geofenceRadius) || 150,
          require_before_photo: requireBeforePhoto,
          require_after_photo: requireAfterPhoto,
        }),
      });
      const payload = await res.json();

      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Failed to save settings" });
      } else {
        setFeedback({
          type: "ok",
          text: payload.live
            ? "Organization settings saved to Supabase."
            : payload.message ?? "Settings saved to active workspace session.",
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  async function handleIntegrationUpdate(config: IntegrationConfig, nextStatus: IntegrationStatus) {
    setSavingProvider(config.provider);
    setFeedback(null);

    try {
      const res = await fetch("/api/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: config.provider,
          status: nextStatus,
          endpoint_url: config.endpoint_url,
          config: config.config,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: payload.error ?? "Could not update connector" });
      } else {
        setIntegrations((curr) =>
          curr.map((item) =>
            item.provider === config.provider ? { ...item, status: nextStatus } : item,
          ),
        );
        setFeedback({
          type: "ok",
          text: `${config.display_name} status updated to "${nextStatus}".`,
        });
      }
    } finally {
      setSavingProvider(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">
            Workspace governance & connector configuration
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Settings</h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Supabase live configuration" : "Demo workspace defaults"} • Organization ID:{" "}
            <span className="font-mono">{session.organizationId.slice(0, 8)}…</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/integrations"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
          >
            <PlugZap className="h-4 w-4 text-[#16A6A0]" />
            Open Integration Hub
          </Link>
          <Link
            href="/dispatch"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
          >
            <MapPin className="h-4 w-4 text-[#16A6A0]" />
            GPS & Dispatch
          </Link>
        </div>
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

      {!canEditOrg && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Your active role is <strong className="uppercase">{session.role}</strong>. Organization
          thresholds, scheduling policies, and integration connectors can only be modified by a{" "}
          <strong>Supervisor</strong> or <strong>Manager</strong>.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <form onSubmit={handleSaveSettings} className="grid gap-6">
          {/* Profile & Organization */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
              <Building2 className="h-4 w-4 text-[#16A6A0]" />
              Profile & Organization
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Organization name
                <input
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  disabled={!canEditOrg}
                  required
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-50"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Display name
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={session.mode === "demo"}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-50"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <UserCheck className="h-4 w-4 text-[#16A6A0]" />
              <span>
                Session mode:{" "}
                <strong className="text-[#142B45]">
                  {session.mode === "authenticated" ? "Supabase Auth" : "Demo Workspace"}
                </strong>
              </span>
              <span>•</span>
              <span>
                Server-enforced role:{" "}
                <strong className="uppercase text-[#142B45]">{session.role}</strong>
              </span>
              {session.email && (
                <>
                  <span>•</span>
                  <span>{session.email}</span>
                </>
              )}
            </div>
          </section>

          {/* AI, Evidence & Recurring Rules */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
              <SlidersHorizontal className="h-4 w-4 text-[#16A6A0]" />
              Verification & Recurring Intelligence Rules
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Recurring incident threshold (count)
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={thresholdCount}
                  onChange={(e) => setThresholdCount(e.target.value)}
                  disabled={!canEditOrg}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-50"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Rolling window (days)
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={windowDays}
                  onChange={(e) => setWindowDays(e.target.value)}
                  disabled={!canEditOrg}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-50"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-3">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm">
                <span>
                  <span className="block font-medium text-[#142B45]">
                    Require before-maintenance photo
                  </span>
                  <span className="text-xs text-slate-500">
                    Flag missing initial photo as an operational blind spot
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={requireBeforePhoto}
                  disabled={!canEditOrg}
                  onChange={(e) => setRequireBeforePhoto(e.target.checked)}
                  className="h-4 w-4 accent-[#16A6A0]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm">
                <span>
                  <span className="block font-medium text-[#142B45]">
                    Require after-maintenance completion photo
                  </span>
                  <span className="text-xs text-slate-500">
                    AI verification flags missing completion proof for supervisor review
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={requireAfterPhoto}
                  disabled={!canEditOrg}
                  onChange={(e) => setRequireAfterPhoto(e.target.checked)}
                  className="h-4 w-4 accent-[#16A6A0]"
                />
              </label>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A6A0]" />
              <span>
                Human-in-the-loop guardrail: AI never marks a work order as{" "}
                <code>verified</code> autonomously. Only authorized supervisors or managers can
                finalize completion.
              </span>
            </div>
          </section>

          {/* Auto-Scheduling & GPS Geofence Policy */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
              <MapPin className="h-4 w-4 text-[#16A6A0]" />
              Auto-Scheduling & GPS Geofencing
            </h2>

            <div className="mt-4 grid gap-3">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm">
                <span>
                  <span className="block font-medium text-[#142B45]">
                    Enable automatic technician scheduling
                  </span>
                  <span className="text-xs text-slate-500">
                    Rank technicians by skill match, live GPS distance, and active workload
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={autoSchedule}
                  disabled={!canEditOrg}
                  onChange={(e) => setAutoSchedule(e.target.checked)}
                  className="h-4 w-4 accent-[#16A6A0]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm">
                <span>
                  <span className="block font-medium text-[#142B45]">
                    Require GPS on-site check-in
                  </span>
                  <span className="text-xs text-slate-500">
                    Validate technician proximity against asset geofence radius
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={requireGps}
                  disabled={!canEditOrg}
                  onChange={(e) => setRequireGps(e.target.checked)}
                  className="h-4 w-4 accent-[#16A6A0]"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Geofence radius (meters)
                <input
                  type="number"
                  min={25}
                  max={5000}
                  value={geofenceRadius}
                  onChange={(e) => setGeofenceRadius(e.target.value)}
                  disabled={!canEditOrg}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-50"
                />
              </label>
            </div>

            {canEditOrg && (
              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#142B45] px-5 text-sm font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving settings..." : "Save organization settings"}
                </button>
              </div>
            )}
          </section>
        </form>

        {/* External Connectors Overview */}
        <aside className="grid h-fit gap-4">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#142B45]">
                <PlugZap className="h-4 w-4 text-[#16A6A0]" />
                External Integrations
              </h2>
              <Link href="/integrations" className="text-xs font-semibold text-[#16A6A0] hover:underline">
                Simulate & test →
              </Link>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Manage WhatsApp Business, IoT telemetry, ERP, and CMMS connectors. Webhook secrets are
              masked and kept server-side.
            </p>

            <div className="mt-4 grid gap-3">
              {integrations.map((item) => (
                <div
                  key={item.provider}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#142B45]">{item.display_name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {item.endpoint_url ?? "Not configured"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        item.status === "connected"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.status === "sandbox"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>Secret: {item.webhook_secret_hint ?? "server-env"}</span>
                    <span>
                      Last sync:{" "}
                      {item.last_sync_at
                        ? new Date(item.last_sync_at).toLocaleTimeString()
                        : "Never"}
                    </span>
                  </div>

                  {canEditOrg && (
                    <div className="mt-3 flex gap-1.5">
                      {(["connected", "sandbox", "disconnected"] as const).map((statusOption) => (
                        <button
                          key={statusOption}
                          type="button"
                          disabled={savingProvider === item.provider}
                          onClick={() => handleIntegrationUpdate(item, statusOption)}
                          className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold capitalize transition-colors ${
                            item.status === statusOption
                              ? "bg-[#142B45] text-white"
                              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {statusOption}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
