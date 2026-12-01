import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = {};
for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim();
}

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const DEMO_ORG_ID = "11111111-1111-4111-8111-111111111111";

// Ensure demo records from supabase/seed.sql exist idempotently
await supabase
  .from("organizations")
  .upsert({ id: DEMO_ORG_ID, name: "Demo Facility Operations" }, { onConflict: "id" });

await supabase.from("assets").upsert(
  [
    {
      id: "21111111-1111-4111-8111-111111111111",
      organization_id: DEMO_ORG_ID,
      asset_code: "AC-003",
      name: "Air Conditioner 3",
      category: "HVAC",
      location: "Office Level 2",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      organization_id: DEMO_ORG_ID,
      asset_code: "LIFT-001",
      name: "Passenger Lift 1",
      category: "Lift",
      location: "Main Lobby",
    },
    {
      id: "23333333-3333-4333-8333-333333333333",
      organization_id: DEMO_ORG_ID,
      asset_code: "PUMP-004",
      name: "Water Pump 4",
      category: "Plumbing",
      location: "Basement",
    },
  ],
  { onConflict: "id" },
);

await supabase.from("work_orders").upsert(
  [
    {
      id: "41111111-1111-4111-8111-111111111111",
      organization_id: DEMO_ORG_ID,
      incident_id: "32222222-2222-4222-8222-222222222222",
      title: "Investigate AC-003 condensate leak",
      instructions:
        "Inspect the condensate pan, drain line, drainage path, and document completion evidence.",
      priority: "high",
      status: "assigned",
    },
    {
      id: "42222222-2222-4222-8222-222222222222",
      organization_id: DEMO_ORG_ID,
      incident_id: "33333333-3333-4333-8333-333333333333",
      title: "Verify AC-003 drainage slope & pan flush",
      instructions:
        "Flush drain line, verify condensate slope after 1 hour test run, and submit completion proof.",
      priority: "high",
      status: "pending_verification",
    },
  ],
  { onConflict: "incident_id" },
);

await supabase.from("checklist_items").upsert(
  [
    {
      id: "55555555-5555-4555-8555-555555555555",
      organization_id: DEMO_ORG_ID,
      work_order_id: "42222222-2222-4222-8222-222222222222",
      description: "Flush condensate drain line",
      is_completed: true,
      evidence_required: true,
    },
    {
      id: "56666666-6666-4666-8666-666666666666",
      organization_id: DEMO_ORG_ID,
      work_order_id: "42222222-2222-4222-8222-222222222222",
      description: "Check drain pan level & slope",
      is_completed: true,
      evidence_required: true,
    },
    {
      id: "57777777-7777-4777-8777-777777777777",
      organization_id: DEMO_ORG_ID,
      work_order_id: "42222222-2222-4222-8222-222222222222",
      description: "Confirm dry floor area after test run",
      is_completed: true,
      evidence_required: true,
    },
  ],
  { onConflict: "id" },
);

await supabase.from("verifications").upsert(
  {
    id: "61111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    work_order_id: "42222222-2222-4222-8222-222222222222",
    ai_result: {
      evidence_completeness: "partial",
      before_image_relevant: true,
      after_image_relevant: false,
      visible_change: "not_observed",
      missing_evidence: [
        "After-maintenance completion photo",
        "Drain line inspection photo",
      ],
      requires_human_review: true,
      recommendation: "Request additional evidence",
    },
    verification_status: "pending_review",
  },
  { onConflict: "work_order_id" },
);

const [orgs, assets, incidents, orders, items, vers, buckets] = await Promise.all([
  supabase.from("organizations").select("id", { count: "exact", head: true }),
  supabase.from("assets").select("id", { count: "exact", head: true }),
  supabase.from("incidents").select("id", { count: "exact", head: true }),
  supabase.from("work_orders").select("id", { count: "exact", head: true }),
  supabase.from("checklist_items").select("id", { count: "exact", head: true }),
  supabase.from("verifications").select("id", { count: "exact", head: true }),
  supabase.storage.getBucket("proofops-evidence"),
]);

console.log(
  JSON.stringify({
    organizations: orgs.count,
    assets: assets.count,
    incidents: incidents.count,
    work_orders: orders.count,
    checklist_items: items.count,
    verifications: vers.count,
    bucket: buckets.data?.id ?? null,
  }),
);
