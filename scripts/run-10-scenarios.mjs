import assert from "node:assert/strict";

const BASE_URL = process.env.PROOFOPS_URL || "http://127.0.0.1:3000";

async function jsonFetch(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function main() {
  console.log(`Running ProofOps 10-scenario & Phase 2 integration checks against ${BASE_URL}...`);

  // 1. Check /settings page & API
  const settingsPage = await fetch(`${BASE_URL}/settings`);
  assert.equal(settingsPage.status, 200, "GET /settings should return 200");

  const settingsGet = await jsonFetch("/api/settings");
  assert.equal(settingsGet.status, 200, "GET /api/settings should return 200");
  assert.equal(typeof settingsGet.body.settings.geofence_radius_meters, "number");

  const settingsPatch = await jsonFetch("/api/settings", {
    method: "PATCH",
    body: JSON.stringify({
      organization_name: "Demo Facility Operations",
      recurring_threshold_count: 3,
      recurring_window_days: 30,
      auto_schedule_enabled: true,
      require_gps_checkin: true,
      geofence_radius_meters: 150,
      require_before_photo: true,
      require_after_photo: true,
    }),
  });
  assert.equal(settingsPatch.status, 200, "PATCH /api/settings should return 200");

  // 2. Check WhatsApp, IoT, ERP/CMMS integrations
  const waRes = await jsonFetch("/api/integrations/whatsapp", {
    method: "POST",
    body: JSON.stringify({
      from: "+62-812-1111-2222",
      sender_name: "Test Reception",
      message: "Air conditioning unit AC-003 is leaking water in Office Level 2.",
      location: "Office Level 2",
      asset_code: "AC-003",
      has_photo: false,
    }),
  });
  assert.equal(waRes.status, 201, "POST /api/integrations/whatsapp should return 201");
  assert.ok(waRes.body.outbound_reply, "WhatsApp should produce outbound blind-spot reply");

  const iotNormal = await jsonFetch("/api/integrations/iot", {
    method: "POST",
    body: JSON.stringify({
      sensor_id: "SNS-PAN-AC003",
      asset_code: "AC-003",
      metric: "condensate_level_mm",
      value: 8.2,
      threshold: 15,
      unit: "mm",
    }),
  });
  assert.equal(iotNormal.status, 200);
  assert.equal(iotNormal.body.breached, false);

  const iotBreach = await jsonFetch("/api/integrations/iot", {
    method: "POST",
    body: JSON.stringify({
      sensor_id: "SNS-PAN-AC003",
      asset_code: "AC-003",
      metric: "condensate_level_mm",
      value: 20.5,
      threshold: 15,
      unit: "mm",
      auto_schedule: false,
    }),
  });
  assert.equal(iotBreach.status, 201);
  assert.equal(iotBreach.body.breached, true);

  const cmmsSync = await jsonFetch("/api/integrations/erp-cmms", {
    method: "POST",
    body: JSON.stringify({
      action: "sync_work_order",
      provider: "cmms",
      work_order_id: "demo-wo-1",
      cost_center: "FAC-JKT-01",
    }),
  });
  assert.equal(cmmsSync.status, 200);
  assert.ok(cmmsSync.body.external_ref.startsWith("CMMS-WO-"));

  // 3. Check Auto-scheduling & GPS live tracking
  const schedRes = await jsonFetch("/api/scheduling/auto-assign", {
    method: "POST",
    body: JSON.stringify({
      work_order_id: "demo-wo-1",
      category: "HVAC",
      priority: "high",
      location: "Office Level 2",
      preview: true,
    }),
  });
  assert.equal(schedRes.status, 200);
  assert.ok(schedRes.body.recommended, "Auto-scheduler must recommend an eligible technician");
  assert.ok(schedRes.body.candidates.length >= 3);

  const gpsPost = await jsonFetch("/api/tracking/gps", {
    method: "POST",
    body: JSON.stringify({
      technician_id: "71111111-1111-4111-8111-111111111111",
      work_order_id: "demo-wo-1",
      latitude: -6.20885,
      longitude: 106.82155,
      accuracy_meters: 9,
      event_type: "check_in",
      status_note: "Automated check-in test",
    }),
  });
  assert.equal(gpsPost.status, 201);
  assert.equal(gpsPost.body.within_geofence, true);

  // 4. Run 10-scenario measurable evaluation suite
  const evalRes = await jsonFetch("/api/evaluation", { method: "POST" });
  assert.equal(evalRes.status, 200, "POST /api/evaluation should return 200");

  const { records, recurring_check, summary } = evalRes.body;
  assert.equal(summary.total_scenarios, 10, "Must evaluate exactly 10 scenarios");
  assert.equal(summary.automated_passed, 10, "All 10 scenario assertions must pass");
  assert.equal(recurring_check.passed, true, "Recurring AC-003 detection must pass");
  assert.equal(summary.time_saved_status, "not_yet_measured");
  assert.equal(summary.average_time_saved_percent, null);

  console.log("10-scenario summary:", JSON.stringify({ summary, recurring_check }, null, 2));
  for (const r of records) {
    console.log(
      `  [${r.automated_passed ? "PASS" : "FAIL"}] ${r.scenario_code} (${r.scenario_group}) | blind_spots=${r.blind_spots_detected} | evidence=${r.evidence_items_supplied}/${r.evidence_items_expected} | time_saved=${r.manual_time_seconds && r.ai_assisted_time_seconds ? "measured" : "unmeasured"}`,
    );
  }
}

main().catch((err) => {
  console.error("Scenario verification failed:", err);
  process.exit(1);
});
