"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ImagePlus } from "lucide-react";

type AssetOption = {
  id: string;
  asset_code: string;
  name: string;
  location: string;
};

export default function NewIncidentPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [location, setLocation] = useState("");

  useEffect(() => {
    fetch("/api/assets")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.assets) setAssets(data.assets);
      })
      .catch(() => {});
  }, []);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  }

  function handleAssetChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const selected = assets.find((a) => a.id === event.target.value);
    if (selected && !location.trim()) {
      setLocation(selected.location);
    }
  }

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

    if (payload.demo) {
      sessionStorage.setItem(`proofops-incident-${payload.id}`, JSON.stringify(payload));
    }
    router.push(`/incidents/${payload.id}?demo=${payload.demo ? "true" : "false"}`);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/incidents"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#142B45]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to incidents
      </Link>

      <div className="mb-7">
        <p className="text-sm font-semibold text-[#16A6A0]">Module 1 — Incident reporting</p>
        <h1 className="mt-1 text-3xl font-semibold text-[#142B45]">Report a maintenance issue</h1>
        <p className="mt-2 text-sm text-slate-500">
          AI will analyze the report and photo, estimate preliminary urgency, and check for operational blind spots.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <div role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="grid gap-5">
          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Issue title
            <input
              name="title"
              required
              minLength={3}
              className="h-11 rounded-lg border border-slate-300 px-3 font-normal"
              placeholder="Water leaking below AC-003 indoor unit"
            />
          </label>

          <label className="grid gap-2 text-sm font-medium text-slate-700">
            Description & symptoms
            <textarea
              name="description"
              required
              minLength={10}
              rows={4}
              className="rounded-lg border border-slate-300 px-3 py-3 font-normal"
              placeholder="Describe what was observed, when it started, and any visible water or damage."
            />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium text-slate-700">
              Asset (select or leave unknown)
              <select
                name="asset_id"
                onChange={handleAssetChange}
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal"
              >
                <option value="">Unknown / unconfirmed asset</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.asset_code} — {asset.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-2 text-sm font-medium text-slate-700">
              Location
              <input
                name="location"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="h-11 rounded-lg border border-slate-300 px-3 font-normal"
                placeholder="Office Level 2"
              />
            </label>
          </div>

          <div className="grid gap-2 text-sm font-medium text-slate-700">
            <span>Affected-area photo (recommended)</span>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-[#16A6A0]">
              <ImagePlus className="h-6 w-6 text-[#16A6A0]" />
              <span className="mt-2 text-xs font-medium text-slate-600">
                Upload JPEG, PNG, or WebP (max 10 MB)
              </span>
              <input
                name="image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {previewUrl && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Selected incident preview"
                  className="max-h-56 w-full rounded-lg object-contain"
                />
              </div>
            )}
          </div>
        </div>

        <button
          disabled={submitting}
          className="mt-6 h-11 rounded-xl bg-[#142B45] px-6 text-sm font-semibold text-white hover:bg-[#1b3a5c] disabled:opacity-60"
        >
          {submitting ? "Analyzing & detecting blind spots..." : "Submit incident"}
        </button>
      </form>
    </div>
  );
}
