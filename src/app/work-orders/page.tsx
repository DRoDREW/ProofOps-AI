import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { createEvidenceSignedUrl } from "@/lib/supabase/storage";
import { WorkOrdersClient, type WorkOrderItem } from "@/components/work-orders-client";

export const instant = false;

const demoWorkOrders: WorkOrderItem[] = [
  {
    id: "demo-wo-1",
    incident_id: "demo-2",
    title: "Investigate AC-003 condensate leak",
    instructions:
      "Inspect the condensate pan, drain line, drainage path, and document completion evidence.",
    priority: "high",
    status: "assigned",
    due_at: null,
    incident_title: "AC-003 condensate overflow",
    asset_label: "AC-003 — Air Conditioner 3",
    checklist_items: [
      { id: "c1", description: "Inspect condensate pan", is_completed: false, evidence_required: true },
      { id: "c2", description: "Clear and inspect drain line", is_completed: false, evidence_required: true },
      { id: "c3", description: "Test drainage path", is_completed: false, evidence_required: true },
      { id: "c4", description: "Capture completion photo", is_completed: false, evidence_required: true },
    ],
    after_photos: [],
    latest_notes: "",
  },
];

export default async function WorkOrdersPage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();
  let workOrders: WorkOrderItem[] = demoWorkOrders;
  let live = false;

  if (admin) {
    try {
      const { data, error } = await admin
        .from("work_orders")
        .select(
          "id, incident_id, title, instructions, priority, status, due_at, created_at, incidents(id, title, assets(asset_code, name)), checklist_items(id, description, is_completed, evidence_required, created_at)",
        )
        .eq("organization_id", session.organizationId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        const incidentIds = Array.from(new Set(data.map((w) => w.incident_id)));
        const workOrderIds = data.map((w) => w.id);

        const [evidenceRes, logsRes] = await Promise.all([
          incidentIds.length > 0
            ? admin
                .from("incident_evidence")
                .select("id, incident_id, file_url, evidence_type, description")
                .in("incident_id", incidentIds)
                .eq("evidence_type", "after")
                .order("created_at", { ascending: false })
            : Promise.resolve({ data: [] }),
          workOrderIds.length > 0
            ? admin
                .from("activity_logs")
                .select("entity_id, metadata, created_at")
                .in("entity_id", workOrderIds)
                .in("action", ["submitted_for_verification", "technician_notes_recorded"])
                .order("created_at", { ascending: false })
            : Promise.resolve({ data: [] }),
        ]);

        const afterMap = new Map<
          string,
          Array<{ id: string; signed_url: string | null; description: string | null }>
        >();
        for (const ev of evidenceRes.data ?? []) {
          const signedUrl = await createEvidenceSignedUrl(ev.file_url);
          const list = afterMap.get(ev.incident_id) ?? [];
          list.push({ id: ev.id, signed_url: signedUrl, description: ev.description });
          afterMap.set(ev.incident_id, list);
        }

        const notesMap = new Map<string, string>();
        for (const log of logsRes.data ?? []) {
          if (notesMap.has(log.entity_id)) continue;
          const notes = (log.metadata as { notes?: string } | null)?.notes;
          if (notes) notesMap.set(log.entity_id, notes);
        }

        workOrders = data.map((order) => {
          const inc = Array.isArray(order.incidents) ? order.incidents[0] : order.incidents;
          const asset = inc?.assets
            ? Array.isArray(inc.assets)
              ? inc.assets[0]
              : inc.assets
            : null;

          const sortedChecklist = [...(order.checklist_items ?? [])].sort((a, b) =>
            (a.created_at ?? "").localeCompare(b.created_at ?? ""),
          );

          return {
            id: order.id,
            incident_id: order.incident_id,
            title: order.title,
            instructions: order.instructions,
            priority: order.priority,
            status: order.status,
            due_at: order.due_at,
            incident_title: inc?.title ?? "Maintenance incident",
            asset_label: asset ? `${asset.asset_code} — ${asset.name}` : null,
            checklist_items: sortedChecklist.map((c) => ({
              id: c.id,
              description: c.description,
              is_completed: c.is_completed,
              evidence_required: c.evidence_required,
            })),
            after_photos: afterMap.get(order.incident_id) ?? [],
            latest_notes: notesMap.get(order.id) ?? "",
          };
        });
        live = true;
      }
    } catch (error) {
      console.error("Work orders query failed", error);
    }
  }

  return <WorkOrdersClient workOrders={workOrders} live={live} />;
}
