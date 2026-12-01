import { DEMO_ORG_ID } from "@/lib/auth/session";
import type {
  Asset,
  IntegrationConfig,
  IntegrationEvent,
  OrganizationSettings,
  Technician,
  TechnicianGpsLog,
} from "../../types/database";

const nowIso = () => new Date().toISOString();

export const DEFAULT_DEMO_SETTINGS: OrganizationSettings = {
  organization_id: DEMO_ORG_ID,
  organization_name: "Demo Facility Operations",
  recurring_threshold_count: 3,
  recurring_window_days: 30,
  auto_schedule_enabled: true,
  require_gps_checkin: true,
  geofence_radius_meters: 150,
  require_before_photo: true,
  require_after_photo: true,
  updated_at: nowIso(),
};

export const DEFAULT_DEMO_ASSETS: Asset[] = [
  {
    id: "21111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    asset_code: "AC-003",
    name: "Air Conditioner 3",
    category: "HVAC",
    location: "Office Level 2",
    latitude: -6.2088,
    longitude: 106.8215,
    external_cmms_id: "CMMS-AST-103",
    created_at: nowIso(),
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    organization_id: DEMO_ORG_ID,
    asset_code: "LIFT-001",
    name: "Passenger Lift 1",
    category: "Lift",
    location: "Main Lobby",
    latitude: -6.2092,
    longitude: 106.8221,
    external_cmms_id: "CMMS-AST-201",
    created_at: nowIso(),
  },
  {
    id: "23333333-3333-4333-8333-333333333333",
    organization_id: DEMO_ORG_ID,
    asset_code: "PUMP-004",
    name: "Water Pump 4",
    category: "Plumbing",
    location: "Basement",
    latitude: -6.2083,
    longitude: 106.8209,
    external_cmms_id: "CMMS-AST-304",
    created_at: nowIso(),
  },
];

export const DEFAULT_DEMO_TECHNICIANS: Technician[] = [
  {
    id: "71111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    profile_id: null,
    full_name: "Budi Santoso",
    phone: "+62-812-0000-1001",
    skills: ["HVAC", "Plumbing", "General"],
    home_zone: "Office Level 2",
    shift_status: "available",
    max_active_orders: 3,
    active_work_orders: 1,
    current_lat: -6.2089,
    current_lng: 106.8216,
    accuracy_meters: 12,
    location_label: "Tower A — Lobby (near AC-003)",
    last_ping_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: "72222222-2222-4222-8222-222222222222",
    organization_id: DEMO_ORG_ID,
    profile_id: null,
    full_name: "Sari Dewi",
    phone: "+62-812-0000-1002",
    skills: ["Electrical", "Plumbing", "HVAC"],
    home_zone: "Basement",
    shift_status: "available",
    max_active_orders: 3,
    active_work_orders: 0,
    current_lat: -6.2085,
    current_lng: 106.8211,
    accuracy_meters: 15,
    location_label: "Basement Pump Room",
    last_ping_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: "73333333-3333-4333-8333-333333333333",
    organization_id: DEMO_ORG_ID,
    profile_id: null,
    full_name: "Andi Wijaya",
    phone: "+62-812-0000-1003",
    skills: ["Lift", "Electrical", "General"],
    home_zone: "Main Lobby",
    shift_status: "busy",
    max_active_orders: 3,
    active_work_orders: 2,
    current_lat: -6.2094,
    current_lng: 106.8224,
    accuracy_meters: 18,
    location_label: "Main Lobby Lift Shaft",
    last_ping_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

export const DEFAULT_DEMO_INTEGRATIONS: IntegrationConfig[] = [
  {
    id: "81111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    provider: "whatsapp",
    display_name: "WhatsApp Business Cloud API",
    status: "sandbox",
    endpoint_url: "/api/integrations/whatsapp",
    webhook_secret_hint: "wa_verify_***demo",
    config: {
      auto_create_incident: true,
      reply_with_blind_spots: true,
      phone_number_id: "demo-wa-01",
    },
    last_sync_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: "82222222-2222-4222-8222-222222222222",
    organization_id: DEMO_ORG_ID,
    provider: "iot",
    display_name: "Building IoT Telemetry Gateway (MQTT/HTTP)",
    status: "sandbox",
    endpoint_url: "/api/integrations/iot",
    webhook_secret_hint: "iot_gw_***demo",
    config: {
      auto_trigger_on_breach: true,
      condensate_mm_max: 15,
      temp_c_max: 30,
      vibration_mms_max: 7.1,
    },
    last_sync_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: "83333333-3333-4333-8333-333333333333",
    organization_id: DEMO_ORG_ID,
    provider: "erp",
    display_name: "ERP Maintenance Cost & Asset Sync (SAP/Odoo Adapter)",
    status: "sandbox",
    endpoint_url: "/api/integrations/erp-cmms",
    webhook_secret_hint: "erp_api_***demo",
    config: {
      system: "Odoo / SAP PM Adapter",
      company_code: "ID-JKT-01",
      sync_on_verify: true,
    },
    last_sync_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: "84444444-4444-4444-8444-444444444444",
    organization_id: DEMO_ORG_ID,
    provider: "cmms",
    display_name: "CMMS Bi-Directional Work Order Sync (Maximo/UpKeep)",
    status: "sandbox",
    endpoint_url: "/api/integrations/erp-cmms",
    webhook_secret_hint: "cmms_key_***demo",
    config: {
      system: "CMMS REST Bridge",
      push_evidence_links: true,
    },
    last_sync_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

export const DEFAULT_DEMO_INTEGRATION_EVENTS: IntegrationEvent[] = [
  {
    id: "91111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    provider: "whatsapp",
    direction: "inbound",
    event_type: "incident_report_message",
    status: "processed",
    external_ref: "wa-msg-demo-001",
    payload: {
      from: "+62-811-555-0192",
      sender_name: "Office Receptionist (Demo)",
      message: "AC-003 di Office Level 2 menetes air di dekat meja kerja.",
    },
    linked_incident_id: "31111111-1111-4111-8111-111111111111",
    linked_work_order_id: null,
    error_message: null,
    created_at: nowIso(),
  },
  {
    id: "92222222-2222-4222-8222-222222222222",
    organization_id: DEMO_ORG_ID,
    provider: "iot",
    direction: "inbound",
    event_type: "sensor_threshold_alert",
    status: "processed",
    external_ref: "iot-sns-ac003-pan",
    payload: {
      sensor_id: "SNS-PAN-AC003",
      asset_code: "AC-003",
      metric: "condensate_level_mm",
      value: 19.4,
      threshold: 15,
      unit: "mm",
    },
    linked_incident_id: "32222222-2222-4222-8222-222222222222",
    linked_work_order_id: "41111111-1111-4111-8111-111111111111",
    error_message: null,
    created_at: nowIso(),
  },
  {
    id: "93333333-3333-4333-8333-333333333333",
    organization_id: DEMO_ORG_ID,
    provider: "cmms",
    direction: "outbound",
    event_type: "work_order_synced",
    status: "processed",
    external_ref: "CMMS-WO-4111",
    payload: {
      target_system: "CMMS REST Bridge",
      work_order_title: "Investigate AC-003 condensate leak",
      status: "assigned",
    },
    linked_incident_id: "32222222-2222-4222-8222-222222222222",
    linked_work_order_id: "41111111-1111-4111-8111-111111111111",
    error_message: null,
    created_at: nowIso(),
  },
];

export const DEFAULT_DEMO_GPS_LOGS: TechnicianGpsLog[] = [
  {
    id: "a1111111-1111-4111-8111-111111111111",
    organization_id: DEMO_ORG_ID,
    technician_id: "71111111-1111-4111-8111-111111111111",
    work_order_id: "41111111-1111-4111-8111-111111111111",
    latitude: -6.2089,
    longitude: 106.8216,
    accuracy_meters: 12,
    speed_kmh: 0,
    distance_to_site_meters: 15.7,
    within_geofence: true,
    event_type: "check_in",
    status_note: "Checked in near AC-003 Office Level 2",
    recorded_at: nowIso(),
  },
  {
    id: "a2222222-2222-4222-8222-222222222222",
    organization_id: DEMO_ORG_ID,
    technician_id: "72222222-2222-4222-8222-222222222222",
    work_order_id: null,
    latitude: -6.2085,
    longitude: 106.8211,
    accuracy_meters: 15,
    speed_kmh: 1.4,
    distance_to_site_meters: 31.4,
    within_geofence: true,
    event_type: "ping",
    status_note: "Routine patrol in Basement",
    recorded_at: nowIso(),
  },
];

// In-memory demo store for environments where Supabase Phase 2 tables are not yet migrated
type DemoRuntimeStore = {
  settings: OrganizationSettings;
  integrations: IntegrationConfig[];
  events: IntegrationEvent[];
  technicians: Technician[];
  gpsLogs: TechnicianGpsLog[];
};

const globalStore = globalThis as typeof globalThis & {
  __proofopsDemoRuntime?: DemoRuntimeStore;
};

export function getDemoRuntimeStore(): DemoRuntimeStore {
  if (!globalStore.__proofopsDemoRuntime) {
    globalStore.__proofopsDemoRuntime = {
      settings: structuredClone(DEFAULT_DEMO_SETTINGS),
      integrations: structuredClone(DEFAULT_DEMO_INTEGRATIONS),
      events: structuredClone(DEFAULT_DEMO_INTEGRATION_EVENTS),
      technicians: structuredClone(DEFAULT_DEMO_TECHNICIANS),
      gpsLogs: structuredClone(DEFAULT_DEMO_GPS_LOGS),
    };
  }
  return globalStore.__proofopsDemoRuntime;
}
