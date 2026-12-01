import { connection } from "next/server";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { loadIntegrationConfigs, loadOrganizationSettings } from "@/lib/database/ops-store";
import { SettingsClient } from "@/components/settings-client";

export const instant = false;

export default async function SettingsPage() {
  await connection();
  const session = await getAppSession();
  const [{ settings, live }, { configs }] = await Promise.all([
    loadOrganizationSettings(session.organizationId),
    loadIntegrationConfigs(session.organizationId),
  ]);

  return (
    <SettingsClient
      session={{
        mode: session.mode,
        fullName: session.fullName,
        role: session.role,
        email: session.email,
        organizationId: session.organizationId,
      }}
      initialSettings={settings}
      initialIntegrations={configs}
      canEditOrg={canApproveWorkOrder(session.role)}
      live={live}
    />
  );
}
