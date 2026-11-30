-- Demo data is intentionally labeled for hackathon presentation.
insert into organizations (id, name)
values ('11111111-1111-4111-8111-111111111111', 'Demo Facility Operations')
on conflict (id) do nothing;

insert into assets (id, organization_id, asset_code, name, category, location)
values
  ('21111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'AC-003', 'Air Conditioner 3', 'HVAC', 'Office Level 2'),
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'LIFT-001', 'Passenger Lift 1', 'Lift', 'Main Lobby'),
  ('23333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'PUMP-004', 'Water Pump 4', 'Plumbing', 'Basement')
on conflict (organization_id, asset_code) do nothing;

insert into incidents (
  id, organization_id, asset_id, title, description, category, urgency, status,
  ai_analysis, blind_spots
)
values
  ('31111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', '21111111-1111-4111-8111-111111111111',
   'Water leaking below AC-003', 'Water is dripping from the indoor unit and pooling near the desk.',
   'HVAC', 'medium', 'reported',
   '{"summary":"Possible condensate drainage issue.","uncertainties":["The image and report require qualified inspection."]}'::jsonb,
   '{"missing":["Drain line condition","Last service date"]}'::jsonb),
  ('32222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', '21111111-1111-4111-8111-111111111111',
   'AC-003 condensate overflow', 'Repeated water pooling around the indoor unit.',
   'HVAC', 'high', 'assigned',
   '{"summary":"Potential recurring condensate drainage issue.","uncertainties":["Source is not confirmed."]}'::jsonb,
   '{"missing":["Before/after condition","Service action record"]}'::jsonb),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', '21111111-1111-4111-8111-111111111111',
   'AC-003 leaks during operation', 'Leak returns after the unit has been running for one hour.',
   'HVAC', 'high', 'pending_verification',
   '{"summary":"Possible repeated drainage blockage or improper drainage slope.","uncertainties":["Repair safety cannot be confirmed from photos alone."]}'::jsonb,
   '{"missing":["Drain line inspection evidence","Supervisor validation"]}'::jsonb)
on conflict (id) do nothing;
