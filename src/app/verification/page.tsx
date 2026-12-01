import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { createEvidenceSignedUrl } from "@/lib/supabase/storage";
import { VerificationClient, type VerificationCase } from "@/components/verification-client";
import type { EvidenceVerification } from "@/lib/validations/verification";

export const instant = false;

const demoCases: VerificationCase[] = [
  {
    work_order_id: "demo-wo-2",
    incident_id: "demo-3",
    work_order_title: "Verify AC-003 drainage slope & pan flush",
    work_order_status: "pending_verification",
    priority: "high",
    incident_title: "AC-003 leaks during operation",
    asset_label: "AC-003 — Air Conditioner 3",
    checklist_items: [
      { id: "vc1", description: "Flush condensate drain line", is_completed: true },
      { id: "vc2", description: "Check drain pan level & slope", is_completed: true },
      { id: "vc3", description: "Confirm dry floor area after test run", is_completed: true },
    ],
    before_photos: [],
    after_photos: [],
    technician_notes: "Drain line cleaned and drainage path tested.",
    ai_result: {
      evidence_completeness: "partial",
      before_image_relevant: true,
      after_image_relevant: false,
      visible_change: "not_observed",
      missing_evidence: ["After-maintenance completion photo"],
      requires_human_review: true,
      recommendation: "Request additional evidence",
    },
    supervisor_note: "",
  },
];

export default async function VerificationPage() {
  await connection();
  const session = await getAppSession();
  const admin = createAdminClient();
  let cases: VerificationCase[] = demoCases;
  let live = false;

  if (admin) {
    try {
      const { data: orders, error } = await admin
        .from("work_orders")
        .select(
          "id, incident_id, title, status, priority, created_at, incidents(id, title, assets(asset_code, name)), checklist_items(id, description, is_completed, created_at), verifications(ai_result, verification_status, supervisor_note)",
        )
        .eq("organization_id", session.organizationId)
        .in("status", ["pending_verification", "verified", "needs_rework"])
        .order("updated_at", { ascending: false });

      if (!error && orders) {
        const incidentIds = Array.from(new Set(orders.map((o) => o.incident_id)));
        const workOrderIds = orders.map((o) => o.id);

        const [evidenceRes, logsRes] = await Promise.all([
          incidentIds.length > 0
            ? admin
                .from("incident_evidence")
                .select("id, incident_id, file_url, evidence_type, description")
                .in("incident_id", incidentIds)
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

        const evidenceByIncident = new Map<
          string,
          Array<{ id: string; evidence_type: string; signed_url: string | null; description: string | null }>
        >();
        for (const ev of evidenceRes.data ?? []) {
          const signed_url = await createEvidenceSignedUrl(ev.file_url);
          const arr = evidenceByIncident.get(ev.incident_id) ?? [];
          arr.push({ id: ev.id, evidence_type: ev.evidence_type, signed_url, description: ev.description });
          evidenceByIncident.set(ev.incident_id, arr);
        }

        const notesByWo = new Map<string, string>();
        for (const log of logsRes.data ?? []) {
          if (notesByWo.has(log.entity_id)) continue;
          const notes = (log.metadata as { notes?: string } | null)?.notes;
          if (notes) notesByWo.set(log.entity_id, notes);
        }

        cases = orders.map((order) => {
          const inc = Array.isArray(order.incidents) ? order.incidents[0] : order.incidents;
          const asset = inc?.assets
            ? Array.isArray(inc.assets)
              ? inc.assets[0]
              : inc.assets
            : null;
          const ver = Array.isArray(order.verifications)
            ? order.verifications[0]
            : order.verifications;
          const allEv = evidenceByIncident.get(order.incident_id) ?? [];

          return {
            work_order_id: order.id,
            incident_id: order.incident_id,
            work_order_title: order.title,
            work_order_status: order.status,
            priority: order.priority,
            incident_title: inc?.title ?? "Maintenance incident",
            asset_label: asset ? `${asset.asset_code} — ${asset.name}` : null,
            checklist_items: [...(order.checklist_items ?? [])].sort((a, b) =>
              (a.created_at ?? "").localeCompare(b.created_at ?? ""),
            ),
            before_photos: allEv.filter((e) => e.evidence_type === "before"),
            after_photos: allEv.filter((e) => e.evidence_type === "after"),
            technician_notes: notesByWo.get(order.id) ?? "",
            ai_result: (ver?.ai_result as EvidenceVerification | null) ?? null,
            supervisor_note: ver?.supervisor_note ?? "",
          };
        });
        live = true;
      }
    } catch (error) {
      console.error("Verification page query failed", error);
    }
  }

  return (
    <VerificationClient
      cases={cases}
      canDecide={canApproveWorkOrder(session.role)}
      live={live}
    />
  );
}
