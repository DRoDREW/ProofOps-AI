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
   '{"category":"HVAC","issue":"Possible condensate drainage issue.","urgency":"medium","asset_type":"Air conditioner","missing_information":["Drain line condition","Last service date"],"recommended_checks":["Inspect drain line","Check condensate pan"],"uncertainties":["The image and report require qualified inspection."]}'::jsonb,
   '{"known":{"title":"Water leaking below AC-003","description":"Water is dripping from the indoor unit and pooling near the desk.","location":"Office Level 2","asset":"AC-003 — Air Conditioner 3"},"missing":["Drain line condition","Last service date","Before-maintenance photo"],"why_it_matters":"Missing context may delay root-cause inspection and verification.","next_action":"Confirm drain line inspection and attach affected-area photo."}'::jsonb),
  ('32222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', '21111111-1111-4111-8111-111111111111',
   'AC-003 condensate overflow', 'Repeated water pooling around the indoor unit.',
   'HVAC', 'high', 'assigned',
   '{"category":"HVAC","issue":"Potential recurring condensate drainage issue.","urgency":"high","asset_type":"Air conditioner","missing_information":["Before/after condition","Service action record"],"recommended_checks":["Inspect condensate pan","Clear and inspect drain line","Test drainage path"],"uncertainties":["Source is not confirmed."]}'::jsonb,
   '{"known":{"title":"AC-003 condensate overflow","description":"Repeated water pooling around the indoor unit.","location":"Office Level 2","asset":"AC-003 — Air Conditioner 3"},"missing":["Before/after condition","Service action record"],"why_it_matters":"Repeated leakage without documented proof risks recurring downtime.","next_action":"Complete SOP checklist and upload after-maintenance evidence."}'::jsonb),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', '21111111-1111-4111-8111-111111111111',
   'AC-003 leaks during operation', 'Leak returns after the unit has been running for one hour.',
   'HVAC', 'high', 'pending_verification',
   '{"category":"HVAC","issue":"Possible repeated drainage blockage or improper drainage slope.","urgency":"high","asset_type":"Air conditioner","missing_information":["Drain line inspection evidence","Supervisor validation"],"recommended_checks":["Inspect drain line","Verify drainage slope","Capture completion photo"],"uncertainties":["Repair safety cannot be confirmed from photos alone."]}'::jsonb,
   '{"known":{"title":"AC-003 leaks during operation","description":"Leak returns after the unit has been running for one hour.","location":"Office Level 2","asset":"AC-003 — Air Conditioner 3"},"missing":["Drain line inspection evidence","Supervisor validation"],"why_it_matters":"Supervisor verification is required before closing recurring equipment incidents.","next_action":"Review submitted checklist and completion evidence in Verification Center."}'::jsonb)
on conflict (id) do nothing;

insert into work_orders (
  id, organization_id, incident_id, title, instructions, priority, status, due_at
)
values
  ('41111111-1111-4111-8111-111111111111',
   '11111111-1111-4111-8111-111111111111',
   '32222222-2222-4222-8222-222222222222',
   'Investigate AC-003 condensate leak',
   'Inspect the condensate pan, drain line, drainage path, and document completion evidence.',
   'high',
   'assigned',
   now() + interval '1 day'),
  ('42222222-2222-4222-8222-222222222222',
   '11111111-1111-4111-8111-111111111111',
   '33333333-3333-4333-8333-333333333333',
   'Verify AC-003 drainage slope & pan flush',
   'Flush drain line, verify condensate slope after 1 hour test run, and submit completion proof.',
   'high',
   'pending_verification',
   now() + interval '1 day')
on conflict (incident_id) do nothing;

insert into checklist_items (
  id, organization_id, work_order_id, description, is_completed, evidence_required
)
values
  ('51111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', '41111111-1111-4111-8111-111111111111', 'Inspect condensate pan', false, true),
  ('52222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', '41111111-1111-4111-8111-111111111111', 'Clear and inspect drain line', false, true),
  ('53333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', '41111111-1111-4111-8111-111111111111', 'Test drainage path', false, true),
  ('54444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', '41111111-1111-4111-8111-111111111111', 'Capture completion photo', false, true),
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', '42222222-2222-4222-8222-222222222222', 'Flush condensate drain line', true, true),
  ('56666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '42222222-2222-4222-8222-222222222222', 'Check drain pan level & slope', true, true),
  ('57777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', '42222222-2222-4222-8222-222222222222', 'Confirm dry floor area after test run', true, true)
on conflict (id) do nothing;

insert into verifications (
  id, organization_id, work_order_id, ai_result, verification_status
)
values (
  '61111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111111',
  '42222222-2222-4222-8222-222222222222',
  '{"evidence_completeness":"partial","before_image_relevant":true,"after_image_relevant":false,"visible_change":"not_observed","missing_evidence":["After-maintenance completion photo","Drain line inspection photo"],"requires_human_review":true,"recommendation":"Request additional evidence"}'::jsonb,
  'pending_review'
) on conflict (work_order_id) do nothing;
