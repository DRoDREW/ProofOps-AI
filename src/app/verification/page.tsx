"use client";

import { useState } from "react";

export default function VerificationPage() {
  const [decision, setDecision] = useState("");
  const [result, setResult] = useState<{
    evidence_completeness: string;
    missing_evidence: string[];
    recommendation: string;
  } | null>(null);

  async function review() {
    const response = await fetch("/api/verify-evidence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        completed_items: 3,
        required_items: 4,
        has_after_image: true,
        notes: "Drain line cleaned and drainage path tested.",
      }),
    });
    const payload = await response.json();
    setResult(payload.result);
  }

  return (
    <div>
      <p className="text-sm font-semibold text-[#16A6A0]">Human-controlled approval</p>
      <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Verification Center</h1>
      {decision && (
        <div className="mt-5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          Supervisor decision saved as <strong>{decision}</strong>. AI did not make this decision.
        </div>
      )}
      <section className="mt-7 grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex min-h-72 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 p-6 text-sm text-slate-500">
          Completion evidence preview
        </div>
        <aside className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">AI-assisted review</p>
          <p className="mt-3 text-sm text-slate-700">
            {result?.evidence_completeness ?? "Run the evidence review"} — {result?.recommendation ?? "Checklist and photo have not been assessed"}
          </p>
          {result?.missing_evidence?.length ? (
            <p className="mt-3 text-xs text-amber-800">Missing: {result.missing_evidence.join(", ")}</p>
          ) : null}
          <button onClick={review} className="mt-4 h-10 w-full rounded-lg border border-slate-300 text-sm font-semibold text-slate-700">
            Run AI-assisted review
          </button>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={() => setDecision("needs_rework")} className="h-10 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700">Request rework</button>
            <button onClick={() => setDecision("verified")} className="h-10 rounded-lg bg-[#142B45] text-sm font-semibold text-white">Approve</button>
          </div>
        </aside>
      </section>
    </div>
  );
}
