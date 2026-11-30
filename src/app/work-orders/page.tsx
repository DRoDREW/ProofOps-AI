"use client";

import { useState } from "react";

const initialChecklist = [
  ["Inspect condensate pan", true],
  ["Clear and inspect drain line", true],
  ["Test drainage path", true],
  ["Capture completion photo", true],
] as const;

export default function WorkOrdersPage() {
  const [completed, setCompleted] = useState<boolean[]>(initialChecklist.map(() => false));
  const [submitted, setSubmitted] = useState(false);

  return (
    <div>
      <p className="text-sm font-semibold text-[#16A6A0]">Maintenance execution</p>
      <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Work Orders</h1>
      {submitted && (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Demo work submitted for verification.
        </div>
      )}
      <section className="mt-7 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-semibold text-[#142B45]">WO-0002 — Investigate AC-003 condensate leak</h2>
            <p className="mt-2 text-sm text-slate-500">Demo technician • Due in 1 day • Priority high</p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">in_progress</span>
        </div>
        <div className="mt-5 grid gap-3 text-sm">
          {initialChecklist.map(([item], index) => (
            <label key={item} className="flex items-center gap-3 rounded-lg border border-slate-100 px-3 py-3">
              <input
                type="checkbox"
                checked={completed[index]}
                onChange={() => setCompleted((current) => current.map((value, itemIndex) => itemIndex === index ? !value : value))}
                className="h-4 w-4 accent-[#16A6A0]"
              />
              {item}
            </label>
          ))}
        </div>
        <button
          onClick={() => setSubmitted(true)}
          className="mt-5 h-11 rounded-lg bg-[#142B45] px-5 text-sm font-semibold text-white"
        >
          Submit for verification
        </button>
      </section>
    </div>
  );
}
