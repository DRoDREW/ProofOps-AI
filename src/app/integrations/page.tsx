import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { loadIntegrationConfigs } from "@/lib/database/ops-store";
import { IntegrationsClient } from "@/components/integrations-client";

export const instant = false;

export default async function IntegrationsPage() {
  await connection();
  const session = await getAppSession();
  const [{ configs, events, live }, admin] = await Promise.all([
    loadIntegrationConfigs(session.organizationId),
    Promise.resolve(createAdminClient()),
  ]);

  let workOrders: Array<{ id: string; title: string; status: string }> = [];
  if (admin) {
    try {
      const { data } = await admin
        .from("work_orders")
        .select("id, title, status")
        .eq("organization_id", session.organizationId)
        .order("created_at", { ascending: false })
        .limit(15);
      workOrders = data ?? [];
    } catch {
      workOrders = [];
    }
  }

  return (
    <IntegrationsClient
      initialConfigs={configs}
      initialEvents={events}
      workOrders={workOrders}
      canManage={canApproveWorkOrder(session.role)}
      live={live}
    />
  );
}
