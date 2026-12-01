"use client";

import { useState } from "react";
import { CheckCircle2, Clock, FlaskConical, Play, ShieldAlert, XCircle } from "lucide-react";
import type { ScenarioEvaluationRecord } from "../../types/database";

type EvalSummary = {
  total_scenarios: number;
  automated_passed: number;
  measured_time_scenarios: number;
  time_saved_status: "not_yet_measured" | "partial_measurements" | "measured";
  average_time_saved_percent: number | null;
};

type RecurringCheck = {
  passed: boolean;
  detected_candidates: number;
  expected_asset: string;
};

function groupLabel(group: ScenarioEvaluationRecord["scenario_group"]) {
  switch (group) {
    case "complete_info":
      return "Complete info (3)";
    case "missing_info":
      return "Missing info (4)";
    case "incomplete_evidence":
      return "Incomplete evidence (3)";
  }
}

function calcTimeSaved(manual: number | null, ai: number | null): string {
  if (typeof manual !== "number" || typeof ai !== "number" || manual <= 0) {
    return "Belum diukur";
  }
  const pct = Math.round(((manual - ai) / manual) * 1000) / 10;
  return `${pct}%`;
}

export function EvaluationClient({
  initialRecords,
  initialSummary,
  initialRecurringCheck,
}: {
  initialRecords: ScenarioEvaluationRecord[];
  initialSummary: EvalSummary;
  initialRecurringCheck: RecurringCheck;
}) {
  const [records, setRecords] = useState(initialRecords);
  const [summary, setSummary] = useState(initialSummary);
  const [recurringCheck, setRecurringCheck] = useState(initialRecurringCheck);
  const [running, setRunning] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [aiInput, setAiInput] = useState("");
  const [turnaroundInput, setTurnaroundInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleRunSuite() {
    setRunning(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/evaluation", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records);
        setSummary(data.summary);
        setRecurringCheck(data.recurring_check);
        setFeedback(
          `Executed ${data.summary.total_scenarios} scenarios (${data.summary.automated_passed}/${data.summary.total_scenarios} automated logic assertions passed).`,
        );
      }
    } finally {
      setRunning(false);
    }
  }

  function startEdit(rec: ScenarioEvaluationRecord) {
    setEditingCode(rec.scenario_code);
    setManualInput(rec.manual_time_seconds ? String(rec.manual_time_seconds) : "");
    setAiInput(rec.ai_assisted_time_seconds ? String(rec.ai_assisted_time_seconds) : "");
    setTurnaroundInput(
      rec.verification_turnaround_seconds ? String(rec.verification_turnaround_seconds) : "",
    );
  }

  async function saveMeasurement(code: string) {
    const res = await fetch("/api/evaluation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenario_code: code,
        manual_time_seconds: manualInput ? Number(manualInput) : null,
        ai_assisted_time_seconds: aiInput ? Number(aiInput) : null,
        verification_turnaround_seconds: turnaroundInput ? Number(turnaroundInput) : null,
      }),
    });
    if (res.ok) {
      setEditingCode(null);
      await handleRunSuite();
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">
            Section 16 — Controlled 10-scenario verification
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">
            10-Scenario Measurable Test Suite
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Simulated benchmark scenarios: 3 complete info, 4 missing info, 3 incomplete evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunSuite}
          disabled={running}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#142B45] px-5 text-xs font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {running ? "Running 10 scenarios..." : "Re-run 10 scenario assertions"}
        </button>
      </div>

      {/* Explicit Honesty Notice about Unmeasured Time Saved */}
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E9A23B]" />
        <div>
          <p className="font-semibold">
            Time Saved Status: Belum diukur / Not yet measured (No performance metric claims)
          </p>
          <p className="mt-1 leading-relaxed text-amber-900">
            Automated functional assertions below verify blind-spot detection, evidence
            completeness checks, human-review guardrails, and recurring grouping on simulated data.
            Controlled human-timed trials comparing Manual vs AI-assisted processing time using{" "}
            <code>((Manual Time - AI-assisted Time) / Manual Time) × 100%</code> have not yet been
            conducted unless explicitly entered in the measurement column below.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Scenarios executed</span>
            <FlaskConical className="h-4 w-4 text-[#16A6A0]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#142B45]">
            {summary.automated_passed} / {summary.total_scenarios} passed
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Simulated pipeline assertions</p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Recurring detection check</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#142B45]">
            {recurringCheck.passed ? "Detected" : "Failed"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {recurringCheck.expected_asset} grouped ({recurringCheck.detected_candidates} candidate)
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Timed human trials</span>
            <Clock className="h-4 w-4 text-[#E9A23B]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#142B45]">
            {summary.measured_time_scenarios} / {summary.total_scenarios}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary.time_saved_status === "not_yet_measured"
              ? "Not yet measured"
              : "Partially measured"}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Measured time saved</span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#142B45]">
            {summary.average_time_saved_percent !== null
              ? `${summary.average_time_saved_percent}%`
              : "Unmeasured"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary.average_time_saved_percent !== null
              ? "From recorded trial inputs"
              : "No performance claim made"}
          </p>
        </article>
      </div>

      {/* 10 Scenarios Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-[#142B45]">
          Scenario Matrix & Measurable Assertions
        </h2>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Code</th>
                <th className="py-2.5 pr-3">Group</th>
                <th className="py-2.5 pr-3">Scenario</th>
                <th className="py-2.5 pr-3">Blind Spots</th>
                <th className="py-2.5 pr-3">Evidence</th>
                <th className="py-2.5 pr-3">Logic Check</th>
                <th className="py-2.5 pr-3">Manual / AI (sec)</th>
                <th className="py-2.5 pr-3">Time Saved</th>
                <th className="py-2.5">Trial Input</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((rec) => {
                const isEditing = editingCode === rec.scenario_code;
                return (
                  <tr key={rec.scenario_code} className="align-top">
                    <td className="py-3 pr-3 font-mono font-bold text-[#142B45]">
                      {rec.scenario_code}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-slate-500">
                      {groupLabel(rec.scenario_group)}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#142B45]">{rec.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Simulated • {rec.execution_ms ?? 1}ms code latency
                      </p>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-slate-700">
                      {rec.blind_spots_detected} detected
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-slate-700">
                      {rec.evidence_items_supplied}/{rec.evidence_items_expected} items
                    </td>
                    <td className="py-3 pr-3">
                      {rec.automated_passed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          <XCircle className="h-3 w-3" /> Fail
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-slate-600">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={1}
                            placeholder="Manual"
                            value={manualInput}
                            onChange={(e) => setManualInput(e.target.value)}
                            className="h-7 w-16 rounded border border-slate-300 px-1.5 text-[11px]"
                          />
                          <input
                            type="number"
                            min={1}
                            placeholder="AI"
                            value={aiInput}
                            onChange={(e) => setAiInput(e.target.value)}
                            className="h-7 w-16 rounded border border-slate-300 px-1.5 text-[11px]"
                          />
                        </div>
                      ) : rec.manual_time_seconds && rec.ai_assisted_time_seconds ? (
                        `${rec.manual_time_seconds}s / ${rec.ai_assisted_time_seconds}s`
                      ) : (
                        <span className="text-slate-400">Not measured</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap font-semibold text-[#142B45]">
                      {calcTimeSaved(rec.manual_time_seconds, rec.ai_assisted_time_seconds)}
                    </td>
                    <td className="py-3">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => saveMeasurement(rec.scenario_code)}
                            className="h-7 rounded bg-[#142B45] px-2 text-[11px] font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCode(null)}
                            className="h-7 rounded border border-slate-200 px-2 text-[11px] text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(rec)}
                          className="text-[11px] font-semibold text-[#16A6A0] hover:underline"
                        >
                          Log trial time
                        </button>
                      )}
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
