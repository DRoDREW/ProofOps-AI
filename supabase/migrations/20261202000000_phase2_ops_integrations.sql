-- Phase 2/4 Extension: Settings, WhatsApp/IoT/ERP/CMMS Integrations,
-- Automatic Technician Scheduling, GPS Live Tracking, and 10-Scenario Evaluation.

alter table assets
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists external_cmms_id text;

create table if not exists technicians (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  profile_id uuid references profiles(id) on delete set null,
  full_name text not null,
  phone text,
  skills text[] not null default array['General'],
  home_zone text not null default 'Main Building',
  shift_status text not null default 'available' check (
    shift_status in ('available', 'busy', 'off_duty')
  ),
  max_active_orders integer not null default 3,
  active_work_orders integer not null default 0,
  current_lat double precision,
  current_lng double precision,
  accuracy_meters double precision,
  location_label text,
  last_ping_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table work_orders
  add column if not exists assigned_technician_id uuid references technicians(id) on delete set null,
  add column if not exists assignment_mode text default 'manual',
  add column if not exists scheduled_start timestamptz,
  add column if not exists external_sync_ref text,
  add column if not exists gps_checkin_lat double precision,
  add column if not exists gps_checkin_lng double precision,
  add column if not exists gps_checkin_at timestamptz,
  add column if not exists gps_distance_meters double precision;

create table if not exists organization_settings (
  organization_id uuid primary key references organizations(id) on delete cascade,
  organization_name text not null default 'Demo Facility Operations',
  recurring_threshold_count integer not null default 3 check (recurring_threshold_count between 2 and 20),
  recurring_window_days integer not null default 30 check (recurring_window_days between 7 and 365),
  auto_schedule_enabled boolean not null default true,
  require_gps_checkin boolean not null default true,
  geofence_radius_meters integer not null default 150 check (geofence_radius_meters between 25 and 5000),
  require_before_photo boolean not null default true,
  require_after_photo boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists integration_configs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  provider text not null check (provider in ('whatsapp', 'iot', 'erp', 'cmms')),
  display_name text not null,
  status text not null default 'sandbox' check (status in ('connected', 'sandbox', 'disconnected')),
  endpoint_url text,
  webhook_secret_hint text,
  config jsonb not null default '{}'::jsonb,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider)
);

create table if not exists integration_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  provider text not null check (provider in ('whatsapp', 'iot', 'erp', 'cmms')),
  direction text not null check (direction in ('inbound', 'outbound')),
  event_type text not null,
  status text not null default 'processed' check (status in ('processed', 'failed', 'queued')),
  external_ref text,
  payload jsonb not null default '{}'::jsonb,
  linked_incident_id uuid references incidents(id) on delete set null,
  linked_work_order_id uuid references work_orders(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists technician_gps_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  technician_id uuid not null references technicians(id) on delete cascade,
  work_order_id uuid references work_orders(id) on delete set null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_meters double precision,
  speed_kmh double precision,
  distance_to_site_meters double precision,
  within_geofence boolean,
  event_type text not null default 'ping' check (event_type in ('ping', 'check_in', 'check_out')),
  status_note text,
  recorded_at timestamptz not null default now()
);

create table if not exists scenario_evaluations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  scenario_code text not null,
  scenario_group text not null check (
    scenario_group in ('complete_info', 'missing_info', 'incomplete_evidence')
  ),
  title text not null,
  is_simulated boolean not null default true,
  automated_passed boolean,
  execution_ms integer,
  blind_spots_expected integer not null default 0,
  blind_spots_detected integer not null default 0,
  evidence_items_expected integer not null default 0,
  evidence_items_supplied integer not null default 0,
  recurring_detected boolean,
  manual_time_seconds integer,
  ai_assisted_time_seconds integer,
  verification_turnaround_seconds integer,
  details jsonb not null default '{}'::jsonb,
  notes text,
  updated_at timestamptz not null default now(),
  unique (organization_id, scenario_code)
);

create index if not exists idx_technicians_org on technicians(organization_id, shift_status);
create index if not exists idx_gps_logs_tech_time on technician_gps_logs(technician_id, recorded_at desc);
create index if not exists idx_integration_events_org_time on integration_events(organization_id, created_at desc);
create index if not exists idx_scenario_eval_org on scenario_evaluations(organization_id, scenario_code);

create trigger technicians_updated_at
before update on technicians
for each row execute function set_updated_at();

create trigger organization_settings_updated_at
before update on organization_settings
for each row execute function set_updated_at();

create trigger integration_configs_updated_at
before update on integration_configs
for each row execute function set_updated_at();

create trigger scenario_evaluations_updated_at
before update on scenario_evaluations
for each row execute function set_updated_at();

alter table technicians enable row level security;
alter table organization_settings enable row level security;
alter table integration_configs enable row level security;
alter table integration_events enable row level security;
alter table technician_gps_logs enable row level security;
alter table scenario_evaluations enable row level security;

create policy "Organization technicians" on technicians
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization settings" on organization_settings
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization integration configs" on integration_configs
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization integration events" on integration_events
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization gps logs" on technician_gps_logs
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization scenario evaluations" on scenario_evaluations
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

-- Seed Demo Coordinates and Phase 2 records idempotently
update assets set latitude = -6.2088, longitude = 106.8215, external_cmms_id = 'CMMS-AST-103'
where id = '21111111-1111-4111-8111-111111111111';

update assets set latitude = -6.2092, longitude = 106.8221, external_cmms_id = 'CMMS-AST-201'
where id = '22222222-2222-4222-8222-222222222222';

update assets set latitude = -6.2083, longitude = 106.8209, external_cmms_id = 'CMMS-AST-304'
where id = '23333333-3333-4333-8333-333333333333';

insert into organization_settings (
  organization_id, organization_name, recurring_threshold_count, recurring_window_days,
  auto_schedule_enabled, require_gps_checkin, geofence_radius_meters
)
values (
  '11111111-1111-4111-8111-111111111111',
  'Demo Facility Operations',
  3, 30, true, true, 150
)
on conflict (organization_id) do nothing;

insert into integration_configs (organization_id, provider, display_name, status, endpoint_url, webhook_secret_hint, config)
values
  ('11111111-1111-4111-8111-111111111111', 'whatsapp', 'WhatsApp Business Cloud API', 'sandbox', '/api/integrations/whatsapp', 'wa_verify_***demo', '{"auto_create_incident":true,"reply_with_blind_spots":true,"phone_number_id":"demo-wa-01"}'::jsonb),
  ('11111111-1111-4111-8111-111111111111', 'iot', 'Building IoT Telemetry Gateway (MQTT/HTTP)', 'sandbox', '/api/integrations/iot', 'iot_gw_***demo', '{"auto_trigger_on_breach":true,"condensate_mm_max":15,"temp_c_max":30,"vibration_mms_max":7.1}'::jsonb),
  ('11111111-1111-4111-8111-111111111111', 'erp', 'ERP Maintenance Cost & Asset Sync (SAP/Odoo Adapter)', 'sandbox', '/api/integrations/erp-cmms', 'erp_api_***demo', '{"system":"Odoo / SAP PM Adapter","company_code":"ID-JKT-01","sync_on_verify":true}'::jsonb),
  ('11111111-1111-4111-8111-111111111111', 'cmms', 'CMMS Bi-Directional Work Order Sync (Maximo/UpKeep)', 'sandbox', '/api/integrations/erp-cmms', 'cmms_key_***demo', '{"system":"CMMS REST Bridge","push_evidence_links":true}'::jsonb)
on conflict (organization_id, provider) do nothing;

insert into technicians (
  id, organization_id, full_name, phone, skills, home_zone, shift_status,
  max_active_orders, active_work_orders, current_lat, current_lng, accuracy_meters, location_label, last_ping_at
)
values
  ('71111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Budi Santoso', '+62-812-0000-1001', array['HVAC','Plumbing','General'], 'Office Level 2', 'available', 3, 1, -6.2089, 106.8216, 12, 'Tower A — Lobby (18m from AC-003)', now()),
  ('72222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'Sari Dewi', '+62-812-0000-1002', array['Electrical','Plumbing','HVAC'], 'Basement', 'available', 3, 0, -6.2085, 106.8211, 15, 'Basement Pump Room', now()),
  ('73333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Andi Wijaya', '+62-812-0000-1003', array['Lift','Electrical','General'], 'Main Lobby', 'busy', 3, 2, -6.2094, 106.8224, 18, 'Main Lobby Lift Shaft', now())
on conflict (id) do nothing;
