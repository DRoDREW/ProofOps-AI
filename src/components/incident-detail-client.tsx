"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, Plus, Trash2, Wrench } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

type EvidenceItem = {
  id: string;
  evidence_type: string;
  description: string | null;
  signed_url: string | null;
  created_at: string;
};

type AssetOption = {
  id: string;
  asset_code: string;
  name: string;
  location: string;
};

type IncidentData = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  urgency: string | null;
  status: string;
  asset_id: string | null;
  created_at: string;
  assets?: {
    id: string;
    asset_code: string;
    name: string;
    category: string | null;
    location: string;
  } | null;
  ai_analysis: {
    summary?: string;
    category?: string;
    issue?: string;
    urgency?: string;
    asset_type?: string;
    missing_information?: string[];
    recommended_checks?: string[];
    uncertainties?: string[];
    analysis_mode?: string;
  } | null;
  blind_spots: {
    known?: Record<string, string>;
    missing?: string[];
    missing_information?: string[];
    missing_evidence?: string[];
    required_inspection?: string[];
    human_clarification_required?: string[];
    why_it_matters?: string;
    next_action?: string;
    completeness_score?: number;
  } | null;
};

type LinkedWorkOrder = {
  id: string;
  title: string;
  instructions: string | null;
  priority: string | null;
  status: string;
  due_at: string | null;
  checklist_items?: Array<{
    id: string;
    description: string;
    is_completed: boolean;
  }>;
} | null;

export function IncidentDetailClient({
  incidentId,
  initialIncident,
  initialEvidence,
  initialWorkOrder,
  assets,
  canManageWorkOrders,
  isDemoRecord,
}: {
  incidentId: string;
  initialIncident: IncidentData | null;
  initialEvidence: EvidenceItem[];
  initialWorkOrder: LinkedWorkOrder;
  assets: AssetOption[];
  canManageWorkOrders: boolean;
  isDemoRecord: boolean;
}) {
  const router = useRouter();
  const [incident, setIncident] = useState<IncidentData | null>(() => {
    if (initialIncident) return initialIncident;
    if (typeof window === "undefined") return null;
    const stored = sessionStorage.getItem(`proofops-incident-${incidentId}`);
    if (!stored) return null;
    try {
      const parsed = JSON.parse(stored);
      return {
        id: incidentId,
        title: parsed.blind_spots?.known?.title ?? "Demo incident",
        description: parsed.blind_spots?.known?.description ?? "",
        category: parsed.analysis?.category ?? "HVAC",
        urgency: parsed.analysis?.urgency ?? "medium",
        status: parsed.status ?? "analyzing",
        asset_id: null,
        created_at: new Date().toISOString(),
        ai_analysis: parsed.analysis ?? null,
        blind_spots: parsed.blind_spots ?? null,
      };
    } catch {
      return null;
    }
  });
  const [evidence, setEvidence] = useState<EvidenceItem[]>(initialEvidence);
  const [workOrder, setWorkOrder] = useState<LinkedWorkOrder>(initialWorkOrder);

  const [selectedAssetId, setSelectedAssetId] = useState(incident?.asset_id ?? "");
  const [clarifyingFile, setClarifyingFile] = useState<File | null>(null);
  const [updatingBlindSpot, setUpdatingBlindSpot] = useState(false);

  const recommended = incident?.ai_analysis?.recommended_checks ?? [
    "Inspect affected unit and isolate hazards",
    "Inspect drainage / primary failure component",
    "Capture after-maintenance completion photo",
  ];

  const [woTitle, setWoTitle] = useState(
    incident ? `Investigate: ${incident.title}` : "Investigate maintenance issue",
  );
  const [woInstructions, setWoInstructions] = useState(
    incident?.ai_analysis?.issue
      ? `Investigate ${incident.ai_analysis.issue}. Follow SOP checklist items and submit after-maintenance photo evidence.`
      : "Inspect the reported issue, complete all checklist items, and upload completion photos.",
  );
  const [woPriority, setWoPriority] = useState<"low" | "medium" | "high" | "critical">(
    (incident?.urgency as "low" | "medium" | "high" | "critical") || "medium",
  );
  const [dueDays, setDueDays] = useState("1");
  const [autoSchedule, setAutoSchedule] = useState(true);
  const [checklist, setChecklist] = useState<string[]>(recommended);
  const [newCheckItem, setNewCheckItem] = useState("");
  const [creatingWo, setCreatingWo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  if (!incident) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-[#142B45]">Incident record not found</p>
        <Link href="/incidents" className="mt-3 inline-block text-sm text-[#16A6A0] hover:underline">
          Return to incidents list
        </Link>
      </div>
    );
  }

  async function handleResolveBlindSpots(event: React.FormEvent) {
    event.preventDefault();
    if (!incident || isDemoRecord) return;
    setUpdatingBlindSpot(true);
    setFeedback(null);

    const form = new FormData();
    form.set("asset_id", selectedAssetId);
    if (clarifyingFile) {
      form.set("image", clarifyingFile);
    }

    const res = await fetch(`/api/incidents/${incident.id}`, {
      method: "PATCH",
      body: form,
    });
    const payload = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: payload.error ?? "Failed to update incident details" });
      setUpdatingBlindSpot(false);
      return;
    }

    const refreshed = await fetch(`/api/incidents/${incident.id}`);
    if (refreshed.ok) {
      const data = await refreshed.json();
      setIncident(data.incident);
      setEvidence(data.evidence ?? []);
    }
    setClarifyingFile(null);
    setFeedback({ type: "ok", text: "Missing context updated and blind spots re-evaluated." });
    setUpdatingBlindSpot(false);
    router.refresh();
  }

  async function handleCreateWorkOrder(event: React.FormEvent) {
    event.preventDefault();
    if (!incident) return;
    setCreatingWo(true);
    setFeedback(null);

    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + Math.max(1, Number(dueDays) || 1));

    const res = await fetch("/api/generate-work-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        incident_id: incident.id,
        title: woTitle,
        instructions: woInstructions,
        priority: woPriority,
        auto_schedule: autoSchedule,
        due_at: dueDate.toISOString(),
        checklist: checklist
          .map((d) => d.trim())
          .filter(Boolean)
          .map((description) => ({ description, evidence_required: true })),
      }),
    });

    const payload = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: payload.error ?? "Could not create work order" });
      setCreatingWo(false);
      return;
    }

    const refreshed = await fetch(`/api/incidents/${incident.id}`);
    if (refreshed.ok) {
      const data = await refreshed.json();
      setIncident(data.incident);
      setWorkOrder(data.work_order);
    }
    setFeedback({ type: "ok", text: "Work order and SOP checklist created." });
    setCreatingWo(false);
    router.refresh();
  }

  const blindSpots = incident.blind_spots;
  const beforePhotos = evidence.filter((e) => e.evidence_type === "before");

  return (
    <div>
      <Link
        href="/incidents"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#142B45]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to incidents
      </Link>

      {isDemoRecord && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Offline demo record — AI findings are preliminary and require human review.
        </div>
      )}

      {feedback && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Incident detail & triage</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">{incident.title}</h1>
          <p className="mt-2 text-sm text-slate-600">{incident.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge value={incident.urgency} />
          <StatusBadge value={incident.status} />
        </div>
      </div>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-6">
          {/* Reported Photos */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-[#142B45]">Reported condition & photos</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-xs text-slate-500">Asset</p>
                <p className="mt-1 font-medium text-[#142B45]">
                  {incident.assets
                    ? `${incident.assets.asset_code} — ${incident.assets.name}`
                    : blindSpots?.known?.asset ?? "Unknown / unconfirmed"}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-xs text-slate-500">Location</p>
                <p className="mt-1 font-medium text-[#142B45]">
                  {incident.assets?.location ?? blindSpots?.known?.location ?? "Not specified"}
                </p>
              </div>
            </div>

            {beforePhotos.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {beforePhotos.map((item) =>
                  item.signed_url ? (
                    <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.signed_url}
                        alt={item.description ?? "Incident photo"}
                        className="h-52 w-full rounded-lg object-cover"
                      />
                      <p className="mt-2 text-xs text-slate-500">{item.description ?? "Before photo"}</p>
                    </div>
                  ) : null,
                )}
              </div>
            ) : (
              <p className="mt-4 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 px-4 py-3 text-xs text-amber-800">
                No before-maintenance photo uploaded yet.
              </p>
            )}
          </section>

          {/* AI Incident Analysis */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-[#142B45]">AI incident analysis</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                Preliminary — requires human review
              </span>
            </div>

            {incident.ai_analysis?.summary && (
              <p className="mt-3 text-sm text-slate-700">{incident.ai_analysis.summary}</p>
            )}

            <dl className="mt-5 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Probable category</dt>
                <dd className="mt-1 text-sm font-medium">
                  {incident.ai_analysis?.category ?? incident.category ?? "General"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Preliminary urgency</dt>
                <dd className="mt-1 text-sm font-medium capitalize">
                  {incident.ai_analysis?.urgency ?? incident.urgency ?? "medium"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Asset type</dt>
                <dd className="mt-1 text-sm font-medium">
                  {incident.ai_analysis?.asset_type ?? "Unconfirmed"}
                </dd>
              </div>
            </dl>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Possible issue
              </p>
              <p className="mt-1 text-sm text-slate-700">
                {incident.ai_analysis?.issue ?? "Requires technician inspection"}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Suggested technician checks
              </p>
              <ul className="mt-2 grid gap-2 text-sm text-slate-700">
                {recommended.map((item) => (
                  <li key={item} className="rounded-lg bg-slate-50 px-3 py-2">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            {(incident.ai_analysis?.uncertainties?.length ?? 0) > 0 && (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-700">AI uncertainty & safety notice</p>
                {incident.ai_analysis?.uncertainties?.map((u) => (
                  <p key={u} className="mt-1">
                    • {u}
                  </p>
                ))}
              </div>
            )}
          </section>

          {/* Module 3: Work Order Creation or Linked Work Order */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold text-[#142B45]">
                <Wrench className="h-4 w-4 text-[#16A6A0]" />
                Smart Work Order & SOP Checklist
              </h2>
              {workOrder && <StatusBadge value={workOrder.status} />}
            </div>

            {workOrder ? (
              <div className="mt-4">
                <p className="text-base font-medium text-[#142B45]">{workOrder.title}</p>
                <p className="mt-1 text-sm text-slate-600">{workOrder.instructions}</p>
                <div className="mt-4 grid gap-2">
                  {(workOrder.checklist_items ?? []).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          item.is_completed ? "text-emerald-600" : "text-slate-300"
                        }`}
                      />
                      <span className={item.is_completed ? "line-through text-slate-400" : "text-slate-700"}>
                        {item.description}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href="/work-orders"
                    className="inline-flex h-10 items-center rounded-lg bg-[#142B45] px-4 text-sm font-semibold text-white"
                  >
                    Open in Work Orders
                  </Link>
                  {workOrder.status === "pending_verification" && (
                    <Link
                      href="/verification"
                      className="inline-flex h-10 items-center rounded-lg border border-[#16A6A0] px-4 text-sm font-semibold text-[#16A6A0]"
                    >
                      Review in Verification Center
                    </Link>
                  )}
                </div>
              </div>
            ) : !canManageWorkOrders ? (
              <p className="mt-4 text-sm text-slate-500">
                Switch active role to Supervisor or Manager in the sidebar to generate and assign a work order for this incident.
              </p>
            ) : isDemoRecord ? (
              <p className="mt-4 text-sm text-slate-500">
                Connect Supabase to generate persistent work orders from this incident.
              </p>
            ) : (
              <form onSubmit={handleCreateWorkOrder} className="mt-4 grid gap-4">
                <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                  Work-order title
                  <input
                    value={woTitle}
                    onChange={(e) => setWoTitle(e.target.value)}
                    required
                    className="h-10 rounded-lg border border-slate-300 px-3 font-normal"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                  Technician instructions
                  <textarea
                    value={woInstructions}
                    onChange={(e) => setWoInstructions(e.target.value)}
                    required
                    rows={3}
                    className="rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Priority
                    <select
                      value={woPriority}
                      onChange={(e) =>
                        setWoPriority(e.target.value as "low" | "medium" | "high" | "critical")
                      }
                      className="h-10 rounded-lg border border-slate-300 bg-white px-3 font-normal"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                    Due in (days)
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={dueDays}
                      onChange={(e) => setDueDays(e.target.value)}
                      className="h-10 rounded-lg border border-slate-300 px-3 font-normal"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={autoSchedule}
                    onChange={(e) => setAutoSchedule(e.target.checked)}
                    className="accent-[#16A6A0]"
                  />
                  Auto-assign best available technician (skill match + GPS proximity + workload)
                </label>

                <div>
                  <p className="text-sm font-medium text-slate-700">SOP checklist items (evidence required)</p>
                  <div className="mt-2 grid gap-2">
                    {checklist.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          value={item}
                          onChange={(e) =>
                            setChecklist((curr) =>
                              curr.map((val, i) => (i === idx ? e.target.value : val)),
                            )
                          }
                          className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                        />
                        {checklist.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setChecklist((curr) => curr.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove checklist item"
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      value={newCheckItem}
                      onChange={(e) => setNewCheckItem(e.target.value)}
                      placeholder="Add another checklist step..."
                      className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newCheckItem.trim()) return;
                        setChecklist((curr) => [...curr, newCheckItem.trim()]);
                        setNewCheckItem("");
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingWo}
                  className="mt-1 h-11 rounded-xl bg-[#142B45] px-5 text-sm font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
                >
                  {creatingWo ? "Creating work order..." : "Generate & assign work order"}
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Module 2: Operational Blind Spot Sidebar */}
        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-[#142B45]">
              <AlertTriangle className="h-4 w-4 text-[#E9A23B]" />
              Operational blind spots
            </h2>
            {typeof blindSpots?.completeness_score === "number" && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#142B45]">
                {blindSpots.completeness_score}% ready
              </span>
            )}
          </div>

          <div className="mt-5 grid gap-4 text-sm">
            {(blindSpots?.missing_information?.length ?? 0) > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                  Missing information
                </p>
                <ul className="mt-2 grid gap-1.5">
                  {blindSpots?.missing_information?.map((item) => (
                    <li key={item} className="flex gap-2 text-slate-700">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#E9A23B]" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(blindSpots?.missing_evidence?.length ?? 0) > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
                  Missing evidence
                </p>
                <ul className="mt-2 grid gap-1.5">
                  {blindSpots?.missing_evidence?.map((item) => (
                    <li key={item} className="flex gap-2 text-slate-700">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(blindSpots?.required_inspection?.length ?? 0) > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#16A6A0]">
                  Required inspection
                </p>
                <ul className="mt-2 grid gap-1.5">
                  {blindSpots?.required_inspection?.map((item) => (
                    <li key={item} className="flex gap-2 text-slate-700">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#16A6A0]" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(blindSpots?.missing?.length ?? 0) > 0 &&
              !(blindSpots?.missing_information?.length || blindSpots?.missing_evidence?.length) && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                    Missing context
                  </p>
                  <ul className="mt-2 grid gap-1.5">
                    {blindSpots?.missing?.map((item) => (
                      <li key={item} className="flex gap-2 text-slate-700">
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#E9A23B]" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">
            <p className="font-semibold text-slate-700">Why it matters</p>
            <p className="mt-1">
              {blindSpots?.why_it_matters ??
                "Missing context may prevent reliable diagnosis and verification."}
            </p>
            <p className="mt-3 font-semibold text-[#142B45]">
              {blindSpots?.next_action ?? "Confirm exact asset details and upload supporting evidence."}
            </p>
          </div>

          {!isDemoRecord && (
            <form onSubmit={handleResolveBlindSpots} className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Supply missing details
              </p>
              <label className="mt-2 block text-xs font-medium text-slate-700">
                Confirm asset
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                >
                  <option value="">Unknown / unconfirmed</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.asset_code} — {asset.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="mt-3 block text-xs font-medium text-slate-700">
                Add before-maintenance photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setClarifyingFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-500"
                />
              </label>

              <button
                type="submit"
                disabled={updatingBlindSpot}
                className="mt-3 h-9 w-full rounded-lg border border-slate-300 text-xs font-semibold text-[#142B45] hover:bg-slate-50 disabled:opacity-60"
              >
                {updatingBlindSpot ? "Updating..." : "Update & re-check blind spots"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
