"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, ImagePlus, MapPin, Send, Square } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

export type WorkOrderItem = {
  id: string;
  incident_id: string;
  title: string;
  instructions: string | null;
  priority: string | null;
  status: string;
  due_at: string | null;
  incident_title: string;
  asset_label: string | null;
  checklist_items: Array<{
    id: string;
    description: string;
    is_completed: boolean;
    evidence_required: boolean;
  }>;
  after_photos: Array<{
    id: string;
    signed_url: string | null;
    description: string | null;
  }>;
  latest_notes: string;
};

function WorkOrderCard({
  order,
  live,
}: {
  order: WorkOrderItem;
  live: boolean;
}) {
  const router = useRouter();
  const [checklist, setChecklist] = useState(order.checklist_items);
  const [status, setStatus] = useState(order.status);
  const [notes, setNotes] = useState(order.latest_notes);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const locked = status === "verified";
  const completedCount = checklist.filter((i) => i.is_completed).length;

  async function toggleItem(itemId: string) {
    if (locked) return;
    const next = checklist.map((item) =>
      item.id === itemId ? { ...item, is_completed: !item.is_completed } : item,
    );
    setChecklist(next);

    if (!live) return;

    const target = next.find((i) => i.id === itemId);
    if (!target) return;

    const res = await fetch(`/api/work-orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checklist: [{ id: itemId, is_completed: target.is_completed }],
      }),
    });
    if (res.ok) {
      const payload = await res.json();
      setStatus(payload.status);
    }
  }

  async function submitForVerification(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);

    if (!live) {
      setStatus("pending_verification");
      setMessage({
        type: "ok",
        text: "Demo submission recorded. Connect Supabase to persist evidence photos.",
      });
      setSaving(false);
      return;
    }

    const form = new FormData();
    form.set(
      "checklist",
      JSON.stringify(checklist.map((i) => ({ id: i.id, is_completed: i.is_completed }))),
    );
    form.set("notes", notes);
    form.set("submit_for_verification", "true");
    if (afterFile) {
      form.set("after_image", afterFile);
    }

    const res = await fetch(`/api/work-orders/${order.id}`, {
      method: "PATCH",
      body: form,
    });
    const payload = await res.json();

    if (!res.ok) {
      setMessage({ type: "err", text: payload.error ?? "Submission failed" });
      setSaving(false);
      return;
    }

    setStatus(payload.status);
    setAfterFile(null);
    setPreviewUrl(null);
    setMessage({
      type: "ok",
      text: "Evidence submitted & AI pre-review completed. Ready in Verification Center.",
    });
    setSaving(false);
    router.refresh();
  }

  async function handleGpsCheckIn() {
    setCheckingIn(true);
    setMessage(null);

    const submitCoords = async (lat: number, lng: number, accuracy: number) => {
      try {
        const res = await fetch("/api/tracking/gps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            technician_id: "71111111-1111-4111-8111-111111111111",
            work_order_id: order.id,
            latitude: lat,
            longitude: lng,
            accuracy_meters: accuracy,
            event_type: "check_in",
            status_note: `Technician check-in on ${order.title}`,
          }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setMessage({ type: "err", text: payload.error ?? "GPS check-in failed" });
        } else {
          setMessage({
            type: "ok",
            text: `GPS check-in recorded (${Math.round(payload.distance_to_site_meters)}m from asset • ${payload.within_geofence ? "Within geofence" : "Outside geofence"}).`,
          });
        }
      } finally {
        setCheckingIn(false);
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => submitCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
        () => submitCoords(-6.20885, 106.82155, 10),
        { enableHighAccuracy: true, timeout: 4000 },
      );
    } else {
      await submitCoords(-6.20885, 106.82155, 10);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[#142B45]">{order.title}</h2>
            <StatusBadge value={order.priority} />
            <StatusBadge value={status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Incident:{" "}
            <Link
              href={`/incidents/${order.incident_id}`}
              className="font-medium text-[#16A6A0] hover:underline"
            >
              {order.incident_title}
            </Link>
            {order.asset_label ? ` • ${order.asset_label}` : ""}
            {order.due_at ? ` • Due ${new Date(order.due_at).toLocaleDateString()}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!locked && (
            <button
              type="button"
              disabled={checkingIn}
              onClick={handleGpsCheckIn}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#142B45] hover:bg-slate-50 disabled:opacity-60"
            >
              <MapPin className="h-3.5 w-3.5 text-[#16A6A0]" />
              {checkingIn ? "Checking in..." : "GPS check-in"}
            </button>
          )}
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {completedCount}/{checklist.length} checklist done
          </span>
        </div>
      </div>

      {order.instructions && (
        <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          {order.instructions}
        </p>
      )}

      {message && (
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {message.text}{" "}
          {message.type === "ok" && (
            <Link href="/verification" className="font-semibold underline">
              Go to Verification Center
            </Link>
          )}
        </div>
      )}

      <div className="mt-5 grid gap-2.5 text-sm">
        {checklist.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={locked}
            onClick={() => toggleItem(item.id)}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-left transition-colors hover:bg-slate-50 disabled:opacity-70"
          >
            <span className="flex items-center gap-3">
              {item.is_completed ? (
                <CheckSquare className="h-4 w-4 shrink-0 text-[#16A6A0]" />
              ) : (
                <Square className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              <span className={item.is_completed ? "line-through text-slate-400" : "text-slate-800"}>
                {item.description}
              </span>
            </span>
            {item.evidence_required && (
              <span className="text-[11px] font-medium text-slate-400">Proof required</span>
            )}
          </button>
        ))}
      </div>

      {order.after_photos.length > 0 && (
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Submitted completion photos
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {order.after_photos.map((photo) =>
              photo.signed_url ? (
                <div key={photo.id} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.signed_url}
                    alt={photo.description ?? "Completion photo"}
                    className="h-28 w-full rounded object-cover"
                  />
                </div>
              ) : null,
            )}
          </div>
        </div>
      )}

      {!locked && (
        <form onSubmit={submitForVerification} className="mt-6 border-t border-slate-100 pt-5">
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              Technician work notes
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Describe repairs completed, parts cleaned/replaced, and test run observations..."
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <div className="grid gap-1.5 text-sm font-medium text-slate-700">
              <span>After-maintenance photo</span>
              <label className="flex h-[88px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-center hover:border-[#16A6A0]">
                <ImagePlus className="h-5 w-5 text-[#16A6A0]" />
                <span className="mt-1 truncate text-xs text-slate-600">
                  {afterFile ? afterFile.name : "Upload completion photo"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setAfterFile(file);
                    setPreviewUrl(file ? URL.createObjectURL(file) : null);
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {previewUrl && (
            <div className="mt-3 max-w-xs overflow-hidden rounded-lg border border-slate-200 p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewUrl} alt="After-maintenance preview" className="h-32 w-full rounded object-cover" />
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Submitting sends evidence for AI-assisted review; a supervisor makes the final verification decision.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#142B45] px-5 text-sm font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {saving ? "Submitting evidence..." : "Submit for verification"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function WorkOrdersClient({
  workOrders,
  live,
}: {
  workOrders: WorkOrderItem[];
  live: boolean;
}) {
  const [filter, setFilter] = useState("all");

  const filtered =
    filter === "all"
      ? workOrders
      : workOrders.filter((w) => w.status === filter);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#16A6A0]">Module 3 & 4 — Maintenance execution</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Work Orders</h1>
          <p className="mt-1 text-xs text-slate-500">
            {live ? "Supabase live data" : "Seeded demo data"} • {workOrders.length} total orders
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "assigned", label: "Assigned" },
            { key: "in_progress", label: "In progress" },
            { key: "pending_verification", label: "Pending review" },
            { key: "needs_rework", label: "Needs rework" },
            { key: "verified", label: "Verified" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                filter === tab.key
                  ? "bg-[#142B45] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No work orders in this status.{" "}
          <Link href="/incidents" className="font-semibold text-[#16A6A0] hover:underline">
            Open an incident to create a work order
          </Link>
        </div>
      ) : (
        <div className="grid gap-6">
          {filtered.map((order) => (
            <WorkOrderCard key={order.id} order={order} live={live} />
          ))}
        </div>
      )}
    </div>
  );
}
