import { createAdminClient } from "@/lib/supabase/admin";
import { getDemoRuntimeStore } from "@/lib/demo-data";
import type {
  IntegrationConfig,
  IntegrationEvent,
  OrganizationSettings,
  Technician,
  TechnicianGpsLog,
} from "../../../types/database";

export async function loadOrganizationSettings(
  organizationId: string,
): Promise<{ settings: OrganizationSettings; live: boolean }> {
  const admin = createAdminClient();
  const demo = getDemoRuntimeStore();
  if (!admin) {
    return { settings: { ...demo.settings, organization_id: organizationId }, live: false };
  }

  try {
    const { data, error } = await admin
      .from("organization_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (!error && data) {
      return { settings: data as OrganizationSettings, live: true };
    }
  } catch {
    // Fallback cleanly when Phase 2 migration is not yet applied
  }

  return { settings: { ...demo.settings, organization_id: organizationId }, live: false };
}

export async function loadIntegrationConfigs(
  organizationId: string,
): Promise<{ configs: IntegrationConfig[]; events: IntegrationEvent[]; live: boolean }> {
  const admin = createAdminClient();
  const demo = getDemoRuntimeStore();

  if (!admin) {
    return { configs: demo.integrations, events: demo.events, live: false };
  }

  try {
    const [cfgRes, evtRes] = await Promise.all([
      admin
        .from("integration_configs")
        .select("*")
        .eq("organization_id", organizationId)
        .order("provider", { ascending: true }),
      admin
        .from("integration_events")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    if (!cfgRes.error && cfgRes.data && cfgRes.data.length > 0 && !evtRes.error) {
      return {
        configs: cfgRes.data as IntegrationConfig[],
        events: (evtRes.data ?? []) as IntegrationEvent[],
        live: true,
      };
    }
  } catch {
    // Fallback cleanly
  }

  return { configs: demo.integrations, events: demo.events, live: false };
}

export async function loadTechniciansAndGps(
  organizationId: string,
): Promise<{ technicians: Technician[]; gpsLogs: TechnicianGpsLog[]; live: boolean }> {
  const admin = createAdminClient();
  const demo = getDemoRuntimeStore();

  if (!admin) {
    return { technicians: demo.technicians, gpsLogs: demo.gpsLogs, live: false };
  }

  try {
    const [techRes, gpsRes] = await Promise.all([
      admin
        .from("technicians")
        .select("*")
        .eq("organization_id", organizationId)
        .order("full_name", { ascending: true }),
      admin
        .from("technician_gps_logs")
        .select("*")
        .eq("organization_id", organizationId)
        .order("recorded_at", { ascending: false })
        .limit(30),
    ]);

    if (!techRes.error && techRes.data && techRes.data.length > 0 && !gpsRes.error) {
      return {
        technicians: techRes.data as Technician[],
        gpsLogs: (gpsRes.data ?? []) as TechnicianGpsLog[],
        live: true,
      };
    }
  } catch {
    // Fallback cleanly
  }

  return { technicians: demo.technicians, gpsLogs: demo.gpsLogs, live: false };
}

export async function recordIntegrationEvent(params: {
  organizationId: string;
  provider: IntegrationEvent["provider"];
  direction: IntegrationEvent["direction"];
  eventType: string;
  status: IntegrationEvent["status"];
  externalRef?: string | null;
  payload: Record<string, unknown>;
  linkedIncidentId?: string | null;
  linkedWorkOrderId?: string | null;
  errorMessage?: string | null;
}): Promise<IntegrationEvent> {
  const admin = createAdminClient();
  const demo = getDemoRuntimeStore();

  const fallbackEvent: IntegrationEvent = {
    id: crypto.randomUUID(),
    organization_id: params.organizationId,
    provider: params.provider,
    direction: params.direction,
    event_type: params.eventType,
    status: params.status,
    external_ref: params.externalRef ?? null,
    payload: params.payload,
    linked_incident_id: params.linkedIncidentId ?? null,
    linked_work_order_id: params.linkedWorkOrderId ?? null,
    error_message: params.errorMessage ?? null,
    created_at: new Date().toISOString(),
  };

  if (admin) {
    try {
      const { data, error } = await admin
        .from("integration_events")
        .insert({
          organization_id: params.organizationId,
          provider: params.provider,
          direction: params.direction,
          event_type: params.eventType,
          status: params.status,
          external_ref: params.externalRef ?? null,
          payload: params.payload,
          linked_incident_id: params.linkedIncidentId ?? null,
          linked_work_order_id: params.linkedWorkOrderId ?? null,
          error_message: params.errorMessage ?? null,
        })
        .select("*")
        .single();

      if (!error && data) {
        await admin
          .from("integration_configs")
          .update({ last_sync_at: new Date().toISOString() })
          .eq("organization_id", params.organizationId)
          .eq("provider", params.provider);
        return data as IntegrationEvent;
      }
    } catch {
      // Fallback to demo runtime store
    }
  }

  demo.events.unshift(fallbackEvent);
  demo.events = demo.events.slice(0, 40);
  const cfg = demo.integrations.find((i) => i.provider === params.provider);
  if (cfg) cfg.last_sync_at = fallbackEvent.created_at;
  return fallbackEvent;
}
