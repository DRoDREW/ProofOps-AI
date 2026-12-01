import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { createEvidenceSignedUrl } from "@/lib/supabase/storage";
import { IncidentDetailClient } from "@/components/incident-detail-client";

export const instant = false;

export default async function IncidentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ demo?: string }>;
}) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  const session = await getAppSession();
  const admin = createAdminClient();

  const isDemoId = id.startsWith("demo-") || sp.demo === "true";

  if (!admin || isDemoId) {
    return (
      <IncidentDetailClient
        incidentId={id}
        initialIncident={null}
        initialEvidence={[]}
        initialWorkOrder={null}
        assets={[]}
        canManageWorkOrders={canApproveWorkOrder(session.role)}
        isDemoRecord={true}
      />
    );
  }

  const { data: incident } = await admin
    .from("incidents")
    .select("*, assets(id, asset_code, name, category, location)")
    .eq("id", id)
    .eq("organization_id", session.organizationId)
    .maybeSingle();

  const [evidenceRes, workOrderRes, assetsRes] = incident
    ? await Promise.all([
        admin
          .from("incident_evidence")
          .select("id, file_url, evidence_type, description, created_at")
          .eq("incident_id", id)
          .order("created_at", { ascending: true }),
        admin
          .from("work_orders")
          .select(
            "id, title, instructions, priority, status, due_at, checklist_items(id, description, is_completed)",
          )
          .eq("incident_id", id)
          .maybeSingle(),
        admin
          .from("assets")
          .select("id, asset_code, name, location")
          .eq("organization_id", session.organizationId)
          .order("asset_code", { ascending: true }),
      ])
    : [{ data: [] }, { data: null }, { data: [] }];

  const evidence = await Promise.all(
    (evidenceRes.data ?? []).map(async (item) => ({
      id: item.id,
      evidence_type: item.evidence_type,
      description: item.description,
      created_at: item.created_at,
      signed_url: await createEvidenceSignedUrl(item.file_url),
    })),
  );

  return (
    <IncidentDetailClient
      incidentId={id}
      initialIncident={incident}
      initialEvidence={evidence}
      initialWorkOrder={workOrderRes.data}
      assets={assetsRes.data ?? []}
      canManageWorkOrders={canApproveWorkOrder(session.role)}
      isDemoRecord={false}
    />
  );
}
