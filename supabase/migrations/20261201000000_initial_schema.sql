create extension if not exists pgcrypto;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references organizations(id),
  full_name text not null,
  role text not null check (role in ('manager', 'supervisor', 'technician')),
  created_at timestamptz not null default now()
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  asset_code text not null,
  name text not null,
  category text,
  location text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, asset_code)
);

create table incidents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  asset_id uuid references assets(id),
  reported_by uuid references profiles(id),
  title text not null,
  description text,
  category text,
  urgency text,
  status text not null default 'reported',
  ai_analysis jsonb,
  blind_spots jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table incident_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  incident_id uuid not null references incidents(id) on delete cascade,
  file_url text not null,
  evidence_type text not null default 'before',
  description text,
  created_at timestamptz not null default now()
);

create table work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  incident_id uuid not null unique references incidents(id) on delete cascade,
  assigned_to uuid references profiles(id),
  title text not null,
  instructions text,
  priority text,
  status text not null default 'assigned',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table checklist_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  work_order_id uuid not null references work_orders(id) on delete cascade,
  description text not null,
  is_completed boolean not null default false,
  evidence_required boolean not null default true,
  evidence_url text,
  created_at timestamptz not null default now()
);

create table verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  work_order_id uuid not null unique references work_orders(id) on delete cascade,
  ai_result jsonb,
  verification_status text,
  supervisor_id uuid references profiles(id),
  supervisor_note text,
  created_at timestamptz not null default now()
);

create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  actor_id uuid references profiles(id),
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index idx_assets_org on assets(organization_id);
create index idx_incidents_org_status on incidents(organization_id, status);
create index idx_incidents_asset_created on incidents(asset_id, created_at desc);
create index idx_work_orders_org_status on work_orders(organization_id, status);
create index idx_checklist_work_order on checklist_items(work_order_id);
create index idx_activity_org_created on activity_logs(organization_id, created_at desc);

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger incidents_updated_at
before update on incidents
for each row execute function set_updated_at();

create trigger work_orders_updated_at
before update on work_orders
for each row execute function set_updated_at();

alter table organizations enable row level security;
alter table profiles enable row level security;
alter table assets enable row level security;
alter table incidents enable row level security;
alter table incident_evidence enable row level security;
alter table work_orders enable row level security;
alter table checklist_items enable row level security;
alter table verifications enable row level security;
alter table activity_logs enable row level security;

create or replace function current_organization_id()
returns uuid language sql stable security definer set search_path = public as $$
  select organization_id from profiles where id = auth.uid()
$$;

create policy "Users can read their organization" on organizations
for select using (id = current_organization_id());

create policy "Users can read profiles in their organization" on profiles
for select using (organization_id = current_organization_id());

create policy "Users can update their own profile" on profiles
for update using (id = auth.uid()) with check (id = auth.uid());

create policy "Organization assets" on assets
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization incidents" on incidents
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization incident evidence" on incident_evidence
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization work orders" on work_orders
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization checklist items" on checklist_items
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization verifications" on verifications
for all using (organization_id = current_organization_id())
with check (organization_id = current_organization_id());

create policy "Organization activity logs" on activity_logs
for select using (organization_id = current_organization_id());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'proofops-evidence',
  'proofops-evidence',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
) on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Authenticated users can upload evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'proofops-evidence'
);

create policy "Organization users can read evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'proofops-evidence'
);

create policy "Organization users can update evidence"
on storage.objects for update to authenticated
using (
  bucket_id = 'proofops-evidence'
) with check (
  bucket_id = 'proofops-evidence'
);
