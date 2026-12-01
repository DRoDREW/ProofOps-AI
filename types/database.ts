export type UserRole = "manager" | "supervisor" | "technician";
export type IncidentStatus =
  | "reported"
  | "analyzing"
  | "needs_information"
  | "assigned"
  | "in_progress"
  | "pending_verification"
  | "needs_rework"
  | "verified";

export type IntegrationProvider = "whatsapp" | "iot" | "erp" | "cmms";
export type IntegrationStatus = "connected" | "sandbox" | "disconnected";
export type TechnicianShiftStatus = "available" | "busy" | "off_duty";

export interface Organization {
  id: string;
  name: string;
  created_at: string;
}

export interface Profile {
  id: string;
  organization_id: string | null;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Asset {
  id: string;
  organization_id: string;
  asset_code: string;
  name: string;
  category: string | null;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  external_cmms_id?: string | null;
  created_at: string;
}

export interface Incident {
  id: string;
  organization_id: string;
  asset_id: string | null;
  reported_by: string | null;
  title: string;
  description: string | null;
  category: string | null;
  urgency: string | null;
  status: IncidentStatus;
  ai_analysis: unknown | null;
  blind_spots: unknown | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSettings {
  organization_id: string;
  organization_name: string;
  recurring_threshold_count: number;
  recurring_window_days: number;
  auto_schedule_enabled: boolean;
  require_gps_checkin: boolean;
  geofence_radius_meters: number;
  require_before_photo: boolean;
  require_after_photo: boolean;
  updated_at: string;
}

export interface IntegrationConfig {
  id: string;
  organization_id: string;
  provider: IntegrationProvider;
  display_name: string;
  status: IntegrationStatus;
  endpoint_url: string | null;
  webhook_secret_hint: string | null;
  config: Record<string, unknown>;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IntegrationEvent {
  id: string;
  organization_id: string;
  provider: IntegrationProvider;
  direction: "inbound" | "outbound";
  event_type: string;
  status: "processed" | "failed" | "queued";
  external_ref: string | null;
  payload: Record<string, unknown>;
  linked_incident_id: string | null;
  linked_work_order_id: string | null;
  error_message: string | null;
  created_at: string;
}

export interface Technician {
  id: string;
  organization_id: string;
  profile_id: string | null;
  full_name: string;
  phone: string | null;
  skills: string[];
  home_zone: string;
  shift_status: TechnicianShiftStatus;
  max_active_orders: number;
  active_work_orders: number;
  current_lat: number | null;
  current_lng: number | null;
  accuracy_meters: number | null;
  location_label: string | null;
  last_ping_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TechnicianGpsLog {
  id: string;
  organization_id: string;
  technician_id: string;
  work_order_id: string | null;
  latitude: number;
  longitude: number;
  accuracy_meters: number | null;
  speed_kmh: number | null;
  distance_to_site_meters: number | null;
  within_geofence: boolean | null;
  event_type: "ping" | "check_in" | "check_out";
  status_note: string | null;
  recorded_at: string;
}

export interface ScenarioEvaluationRecord {
  id: string;
  organization_id: string;
  scenario_code: string;
  scenario_group: "complete_info" | "missing_info" | "incomplete_evidence";
  title: string;
  is_simulated: boolean;
  automated_passed: boolean | null;
  execution_ms: number | null;
  blind_spots_expected: number;
  blind_spots_detected: number;
  evidence_items_expected: number;
  evidence_items_supplied: number;
  recurring_detected: boolean | null;
  manual_time_seconds: number | null;
  ai_assisted_time_seconds: number | null;
  verification_turnaround_seconds: number | null;
  details: Record<string, unknown>;
  notes: string | null;
  updated_at: string;
}
