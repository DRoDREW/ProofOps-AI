"use client";

import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

type IncidentResult = {
  analysis?: {
    category: string;
    issue: string;
    urgency: string;
    asset_type: string;
    missing_information: string[];
    recommended_checks: string[];
    uncertainties: string[];
  };
  blind_spots?: {
    known: Record<string, string>;
    missing: string[];
    why_it_matters: string;
    next_action: string;
  };
};

function IncidentDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [result] = useState<IncidentResult | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = sessionStorage.getItem(`proofops-incident-${params.id}`);
    return stored ? JSON.parse(stored) : null;
  });

  const demo = searchParams.get("demo") === "true";

  return (
    <div>
      {demo && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Demo record — AI findings require human review.
        </div>
      )}

      <p className="text-sm font-semibold text-[#16A6A0]">Incident detail</p>
      <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">
        {result?.blind_spots?.known.title ?? "AC-003 repeated water leakage"}
      </h1>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-[#142B45]">AI incident analysis</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs text-slate-500">Category</dt><dd className="mt-1 font-medium">{result?.analysis?.category ?? "HVAC"}</dd></div>
            <div><dt className="text-xs text-slate-500">Preliminary urgency</dt><dd className="mt-1 font-medium capitalize">{result?.analysis?.urgency ?? "high"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Possible issue</dt><dd className="mt-1">{result?.analysis?.issue ?? "Possible condensate drainage or drainage blockage issue"}</dd></div>
          </dl>
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recommended checks</p>
            <ul className="mt-3 grid gap-2 text-sm text-slate-700">
              {(result?.analysis?.recommended_checks ?? ["Inspect drain line", "Check condensate pan", "Confirm drainage path"]).map((item) => (
                <li key={item} className="rounded-lg bg-slate-50 px-3 py-2">• {item}</li>
              ))}
            </ul>
          </div>
        </section>

        <aside className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-[#142B45]">Operational blind spots</h2>
          <ul className="mt-5 grid gap-3">
            {(result?.blind_spots?.missing ?? ["Drain line condition", "Before/after evidence", "Exact leakage source"]).map((item) => (
              <li key={item} className="flex gap-2 text-sm text-slate-700">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#E9A23B]" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-slate-100 pt-5 text-sm leading-6 text-slate-500">
            {result?.blind_spots?.next_action ?? "Add exact asset details and inspection evidence before work proceeds."}
          </p>
        </aside>
      </div>
    </div>
  );
}

export default function IncidentDetailPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading incident detail...</div>}>
      <IncidentDetailContent />
    </Suspense>
  );
}
