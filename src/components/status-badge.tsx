import React from "react";

const STATUS_STYLES: Record<string, string> = {
  reported: "border-slate-200 bg-slate-100 text-slate-700",
  analyzing: "border-sky-200 bg-sky-50 text-sky-700",
  needs_information: "border-amber-200 bg-amber-50 text-amber-800",
  assigned: "border-indigo-200 bg-indigo-50 text-indigo-700",
  in_progress: "border-blue-200 bg-blue-50 text-blue-700",
  pending_verification: "border-amber-300 bg-amber-50 text-amber-900",
  needs_rework: "border-rose-200 bg-rose-50 text-rose-700",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
  low: "border-slate-200 bg-slate-50 text-slate-600",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  high: "border-orange-200 bg-orange-50 text-orange-800",
  critical: "border-rose-200 bg-rose-50 text-rose-700",
};

const LABELS: Record<string, string> = {
  reported: "Reported",
  analyzing: "Analyzing",
  needs_information: "Needs info",
  assigned: "Assigned",
  in_progress: "In progress",
  pending_verification: "Pending verification",
  needs_rework: "Needs rework",
  verified: "Verified",
};

export function StatusBadge({ value }: { value: string | null | undefined }) {
  const key = (value ?? "reported").toLowerCase();
  const style = STATUS_STYLES[key] ?? "border-slate-200 bg-slate-100 text-slate-700";
  const label = LABELS[key] ?? value ?? "Unknown";

  return (
    <span
      className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {label}
    </span>
  );
}
