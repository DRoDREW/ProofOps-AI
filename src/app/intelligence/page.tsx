export default function IntelligencePage() {
  return (
    <div>
      <p className="text-sm font-semibold text-[#16A6A0]">Historical pattern analysis</p>
      <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Recurring Intelligence</h1>
      <section className="mt-7 rounded-xl border border-amber-200 bg-amber-50 p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Recurring-issue candidate</p>
        <h2 className="mt-2 text-xl font-semibold text-[#142B45]">AC-003 — HVAC</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-700">
          Three demo incidents were recorded for AC-003 within a rolling 30-day period. Consider a detailed inspection of the underlying condensate drainage cause rather than repeating temporary maintenance.
        </p>
        <div className="mt-5 rounded-lg border border-amber-100 bg-white px-4 py-3 text-xs text-slate-500">
          Grounded in 3 seeded demo incident records.
        </div>
      </section>
    </div>
  );
}
