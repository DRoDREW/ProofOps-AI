"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NewIncidentPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/incidents", {
      method: "POST",
      body: form,
    });

    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Unable to submit incident");
      setSubmitting(false);
      return;
    }

    sessionStorage.setItem(`proofops-incident-${payload.id}`, JSON.stringify(payload));
    router.push(`/incidents/${payload.id}?demo=${payload.demo ? "true" : "false"}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-8">
        <p className="text-sm font-semibold text-[#16A6A0]">Incident reporting</p>
        <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Report a maintenance issue</h1>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-5">
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Issue title
            <input name="title" required minLength={3} className="h-11 rounded-lg border border-slate-300 px-3 font-normal" placeholder="Water leaking below AC unit" />
          </label>

          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Description
            <textarea name="description" required minLength={10} rows={5} className="rounded-lg border border-slate-300 px-3 py-3 font-normal" placeholder="Describe the issue and when it was observed." />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium text-slate-700">
              Location
              <input name="location" required className="h-11 rounded-lg border border-slate-300 px-3 font-normal" placeholder="Office Level 2" />
            </label>

            <label className="grid gap-2 text-sm font-medium text-slate-700">
              Asset
              <select name="asset_id" className="h-11 rounded-lg border border-slate-300 px-3 font-normal">
                <option value="">Unknown asset</option>
                <option value="21111111-1111-4111-8111-111111111111">AC-003 — Air Conditioner 3</option>
                <option value="22222222-2222-4222-8222-222222222222">LIFT-001 — Passenger Lift 1</option>
                <option value="23333333-3333-4333-8333-333333333333">PUMP-004 — Water Pump 4</option>
              </select>
            </label>
          </div>

          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Affected-area photo
            <input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
        </div>

        <button disabled={submitting} className="mt-6 h-11 rounded-lg bg-[#142B45] px-5 text-sm font-semibold text-white disabled:opacity-60">
          {submitting ? "Analyzing..." : "Submit incident"}
        </button>
      </form>
    </main>
  );
}
