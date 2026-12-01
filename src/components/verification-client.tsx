"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import type { EvidenceVerification } from "@/lib/validations/verification";

export type VerificationCase = {
  work_order_id: string;
  incident_id: string;
  work_order_title: string;
  work_order_status: string;
  priority: string | null;
  incident_title: string;
  asset_label: string | null;
  checklist_items: Array<{
    id: string;
    description: string;
    is_completed: boolean;
  }>;
  before_photos: Array<{ id: string; signed_url: string | null; description: string | null }>;
  after_photos: Array<{ id: string; signed_url: string | null; description: string | null }>;
  technician_notes: string;
  ai_result: EvidenceVerification | null;
  supervisor_note: string;
};

function VerificationCaseCard({
  item,
  canDecide,
  live,
}: {
  item: VerificationCase;
  canDecide: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [aiResult, setAiResult] = useState<EvidenceVerification | null>(item.ai_result);
  const [status, setStatus] = useState(item.work_order_status);
  const [note, setNote] = useState(item.supervisor_note);
  const [runningAi, setRunningAi] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const completedCount = item.checklist_items.filter((c) => c.is_completed).length;

  async function runAiReview() {
    setRunningAi(true);
    setFeedback(null);

    const payloadBody = live
      ? { work_order_id: item.work_order_id, notes: item.technician_notes }
      : {
          completed_items: completedCount,
          required_items: Math.max(1, item.checklist_items.length),
          has_after_image: item.after_photos.length > 0,
          notes: item.technician_notes || "Demo verification run",
        };

    const res = await fetch("/api/verify-evidence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadBody),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "AI evidence review failed" });
      setRunningAi(false);
      return;
    }

    setAiResult(data.result);
    setRunningAi(false);
  }

  async function submitDecision(decision: "verified" | "needs_rework") {
    setDeciding(true);
    setFeedback(null);

    if (!live) {
      setStatus(decision);
      setFeedback({
        type: "ok",
        text: `Demo supervisor decision saved as "${decision}". AI did not make this decision.`,
      });
      setDeciding(false);
      return;
    }

    const res = await fetch(`/api/verifications/${item.work_order_id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: decision, note }),
    });

    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: data.error ?? "Could not record decision" });
      setDeciding(false);
      return;
    }

    setStatus(data.status);
    setFeedback({
      type: "ok",
      text: `Supervisor decision recorded as "${data.status}".`,
    });
    setDeciding(false);
    router.refresh();
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[#142B45]">{item.work_order_title}</h2>
            <StatusBadge value={status} />
            <StatusBadge value={item.priority} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Incident:{" "}
            <Link
              href={`/incidents/${item.incident_id}`}
              className="font-medium text-[#16A6A0] hover:underline"
            >
              {item.incident_title}
            </Link>
            {item.asset_label ? ` • ${item.asset_label}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
          {completedCount}/{item.checklist_items.length} checklist items
        </span>
      </div>

      {feedback && (
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-5">
          {/* Before vs After Photos */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Before maintenance
              </p>
              {item.before_photos.some((p) => p.signed_url) ? (
                <div className="mt-2 grid gap-2">
                  {item.before_photos.map((p) =>
                    p.signed_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={p.id}
                        src={p.signed_url}
                        alt={p.description ?? "Before maintenance"}
                        className="h-44 w-full rounded-lg object-cover"
                      />
                    ) : null,
                  )}
                </div>
              ) : (
                <div className="mt-2 flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-400">
                  No before-maintenance photo
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                After maintenance (completion proof)
              </p>
              {item.after_photos.some((p) => p.signed_url) ? (
                <div className="mt-2 grid gap-2">
                  {item.after_photos.map((p) =>
                    p.signed_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={p.id}
                        src={p.signed_url}
                        alt={p.description ?? "After maintenance"}
                        className="h-44 w-full rounded-lg object-cover"
                      />
                    ) : null,
                  )}
                </div>
              ) : (
                <div className="mt-2 flex h-44 items-center justify-center rounded-lg border border-dashed border-amber-300 bg-amber-50/40 px-3 text-center text-xs text-amber-800">
                  No after-maintenance photo uploaded
                </div>
              )}
            </div>
          </div>

          {/* Checklist & Technician notes */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Checklist status
              </p>
              <ul className="mt-3 grid gap-2 text-xs">
                {item.checklist_items.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        c.is_completed ? "text-emerald-600" : "text-slate-300"
                      }`}
                    />
                    <span className={c.is_completed ? "text-slate-700" : "text-amber-700 font-medium"}>
                      {c.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Technician notes
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {item.technician_notes || "No technician work notes submitted yet."}
              </p>
            </div>
          </div>
        </div>

        {/* AI Review + Supervisor Decision Panel */}
        <aside className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#142B45]">
                <Sparkles className="h-3.5 w-3.5 text-[#16A6A0]" />
                AI-assisted review
              </p>
              {aiResult && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700 border border-slate-200">
                  {aiResult.evidence_completeness}
                </span>
              )}
            </div>

            {aiResult ? (
              <div className="mt-3 grid gap-2.5 text-xs text-slate-700">
                {aiResult.summary && <p className="leading-5">{aiResult.summary}</p>}
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-white p-2.5 border border-slate-200">
                  <div>
                    <span className="text-slate-400">After photo</span>
                    <p className="font-semibold">
                      {aiResult.after_image_relevant ? "Present / relevant" : "Missing / unclear"}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Visible change</span>
                    <p className="font-semibold capitalize">
                      {aiResult.visible_change.replace("_", " ")}
                    </p>
                  </div>
                </div>

                {aiResult.missing_evidence.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                    <p className="font-semibold">Missing evidence:</p>
                    <ul className="mt-1 grid gap-1">
                      {aiResult.missing_evidence.map((m) => (
                        <li key={m}>• {m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="font-semibold text-[#142B45]">
                  Advisory recommendation: {aiResult.recommendation}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Run AI-assisted review to evaluate evidence completeness and surface gaps.
              </p>
            )}

            <button
              type="button"
              onClick={runAiReview}
              disabled={runningAi}
              className="mt-3 h-9 w-full rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B45] hover:bg-slate-100 disabled:opacity-60"
            >
              {runningAi ? "Evaluating evidence..." : aiResult ? "Re-run AI review" : "Run AI-assisted review"}
            </button>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="mb-3 flex items-start gap-2 rounded-lg bg-white p-2.5 text-[11px] text-slate-600 border border-slate-200">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E9A23B]" />
              <span>
                Photos alone cannot prove technical safety. A human supervisor retains final approval authority.
              </span>
            </div>

            <label className="grid gap-1 text-xs font-medium text-slate-700">
              Supervisor review note
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                disabled={!canDecide}
                placeholder="Reason for approval or rework request..."
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-normal"
              />
            </label>

            {!canDecide ? (
              <p className="mt-3 text-xs font-medium text-amber-800">
                Current role cannot approve verification. Switch to Supervisor or Manager in the sidebar.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={deciding}
                  onClick={() => submitDecision("needs_rework")}
                  className="h-10 rounded-lg border border-rose-300 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                >
                  Request rework
                </button>
                <button
                  type="button"
                  disabled={deciding}
                  onClick={() => submitDecision("verified")}
                  className="h-10 rounded-lg bg-[#142B45] text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
                >
                  Approve & verify
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

export function VerificationClient({
  cases,
  canDecide,
  live,
}: {
  cases: VerificationCase[];
  canDecide: boolean;
  live: boolean;
}) {
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const visible =
    filter === "pending"
      ? cases.filter((c) => c.work_order_status === "pending_verification")
      : cases;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Module 4 — Human-controlled approval</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Verification Center</h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Supabase live data" : "Seeded demo data"}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`h-9 rounded-lg px-3 text-xs font-semibold ${
              filter === "pending"
                ? "bg-[#142B45] text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            Pending review ({cases.filter((c) => c.work_order_status === "pending_verification").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`h-9 rounded-lg px-3 text-xs font-semibold ${
              filter === "all"
                ? "bg-[#142B45] text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            All reviewed & pending ({cases.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No work orders currently waiting for verification.{" "}
          <Link href="/work-orders" className="font-semibold text-[#16A6A0] hover:underline">
            Submit evidence from Work Orders
          </Link>
        </div>
      ) : (
        <div className="grid gap-6">
          {visible.map((item) => (
            <VerificationCaseCard
              key={item.work_order_id}
              item={item}
              canDecide={canDecide}
              live={live}
            />
          ))}
        </div>
      )}
    </div>
  );
}
