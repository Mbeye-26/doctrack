-- DocTrack sample data. Everything here is made up: people, routes, time limits and papers.
-- Times are relative to when this script runs.

do $$
declare
  neema uuid; asha uuid; rehema uuid; peter uuid; juma uuid; baraka uuid;
  daudi uuid; mariam uuid; salum uuid; fatuma uuid;
  sp uuid; po uuid; d uuid;
  t timestamptz := now();
begin
  insert into people (name, email, department, job_title, role) values
    ('Neema Mushi','neema.mushi@example.com','Management','Plant Manager','manager'),
    ('Asha Mrema','asha.mrema@example.com','Engineering','Engineering Supervisor','manager'),
    ('Rehema Massawe','rehema.massawe@example.com','Finance','Finance Manager','manager'),
    ('Peter Mollel','peter.mollel@example.com','Procurement','Procurement Officer','admin'),
    ('Juma Mwakyusa','juma.mwakyusa@example.com','Engineering','Maintenance Engineer','employee'),
    ('Baraka Mlay','baraka.mlay@example.com','Engineering','Electrical Engineer','employee'),
    ('Daudi Kimaro','daudi.kimaro@example.com','Procurement','Vendor Liaison','employee'),
    ('Mariam Salim','mariam.salim@example.com','Warehouse','Receiving Clerk','employee'),
    ('Salum Mtui','salum.mtui@example.com','Finance','Finance Officer','employee'),
    ('Fatuma Hassan','fatuma.hassan@example.com','Audit','Internal Auditor','auditor');

  select id into neema from people where email='neema.mushi@example.com';
  select id into asha from people where email='asha.mrema@example.com';
  select id into rehema from people where email='rehema.massawe@example.com';
  select id into peter from people where email='peter.mollel@example.com';
  select id into juma from people where email='juma.mwakyusa@example.com';
  select id into baraka from people where email='baraka.mlay@example.com';
  select id into daudi from people where email='daudi.kimaro@example.com';
  select id into mariam from people where email='mariam.salim@example.com';
  select id into salum from people where email='salum.mtui@example.com';
  select id into fatuma from people where email='fatuma.hassan@example.com';

  update people set manager_id = neema where id in (asha, rehema, peter, mariam);
  update people set manager_id = asha where id in (juma, baraka);
  update people set manager_id = rehema where id = salum;
  update people set manager_id = peter where id = daudi;
  update people set backup_id = juma where id in (asha, baraka);
  update people set backup_id = rehema where id in (neema, salum);
  update people set backup_id = neema where id = rehema;
  update people set backup_id = daudi where id in (peter, mariam);
  update people set backup_id = peter where id = daudi;
  update people set backup_id = baraka where id = juma;

  insert into doc_types (name, route) values
   ('Spare-part request', jsonb_build_array(
      jsonb_build_object('label','Request','person_id',null,'hours',4),
      jsonb_build_object('label','Supervisor','person_id',asha,'hours',8),
      jsonb_build_object('label','Procurement','person_id',peter,'hours',24),
      jsonb_build_object('label','Manager','person_id',neema,'hours',24),
      jsonb_build_object('label','Vendor','person_id',daudi,'hours',48),
      jsonb_build_object('label','Receiving','person_id',mariam,'hours',8),
      jsonb_build_object('label','Finance','person_id',salum,'hours',24))),
   ('Purchase order', jsonb_build_array(
      jsonb_build_object('label','Request','person_id',null,'hours',4),
      jsonb_build_object('label','Supervisor','person_id',asha,'hours',8),
      jsonb_build_object('label','Procurement','person_id',peter,'hours',24),
      jsonb_build_object('label','Manager','person_id',neema,'hours',24),
      jsonb_build_object('label','Finance','person_id',salum,'hours',24)));
  select id into sp from doc_types where name='Spare-part request';
  select id into po from doc_types where name='Purchase order';

  -- MCC-000101: with Peter, overdue and escalated
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, step, created_by, created_at, version)
  values (sp,'PO-2026-0101','Suction head for feeder, Heidelberg XL105','high','with',peter,3,juma,t - interval '72 hours',6) returning id into d;
  perform dt_log(d,'registered',juma,null,juma,null,null,'Desktop',t - interval '72 hours');
  perform dt_log(d,'sent',juma,juma,asha,null,null,'Desktop',t - interval '71 hours');
  perform dt_log(d,'received',asha,juma,asha,null,null,'Phone',t - interval '70 hours 30 minutes');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '42 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '42 hours');
  perform dt_log(d,'received',peter,asha,peter,null,null,'Desktop',t - interval '40 hours');

  -- MCC-000102: sent to Peter 5 hours ago, not received
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, to_id, step, created_by, created_at, version)
  values (po,'PO-2026-0102','Anilox roller 360 line, Flexo','high','in_transit',asha,peter,2,baraka,t - interval '30 hours',5) returning id into d;
  perform dt_log(d,'registered',baraka,null,baraka,null,null,'Phone',t - interval '30 hours');
  perform dt_log(d,'sent',baraka,baraka,asha,null,null,'Phone',t - interval '29 hours');
  perform dt_log(d,'received',asha,baraka,asha,null,null,'Phone',t - interval '28 hours');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '5 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '5 hours');

  -- MCC-000103: closed
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, step, created_by, created_at, file_location, version)
  values (po,'PO-2026-0103','Ink pump diaphragm kit, Ink Kitchen','normal','closed',salum,5,juma,t - interval '240 hours','Cabinet B, Finance',11) returning id into d;
  perform dt_log(d,'registered',juma,null,juma,null,null,'Desktop',t - interval '240 hours');
  perform dt_log(d,'sent',juma,juma,asha,null,null,'Desktop',t - interval '239 hours');
  perform dt_log(d,'received',asha,juma,asha,null,null,'Desktop',t - interval '238 hours');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '230 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '230 hours');
  perform dt_log(d,'received',peter,asha,peter,null,null,'Desktop',t - interval '228 hours');
  perform dt_log(d,'approved',peter,peter,neema,null,null,'Desktop',t - interval '220 hours');
  perform dt_log(d,'sent',peter,peter,neema,null,null,'Desktop',t - interval '220 hours');
  perform dt_log(d,'received',neema,peter,neema,null,null,'Desktop',t - interval '218 hours');
  perform dt_log(d,'approved',neema,neema,salum,null,null,'Desktop',t - interval '210 hours');
  perform dt_log(d,'sent',neema,neema,salum,null,null,'Desktop',t - interval '210 hours');
  perform dt_log(d,'received',salum,neema,salum,null,null,'Desktop',t - interval '208 hours');
  perform dt_log(d,'closed',salum,salum,null,'Filed after payment.',null,'Desktop',t - interval '200 hours');

  -- MCC-000104: rejected
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, step, created_by, created_at, version)
  values (sp,'PO-2026-0104','Gear wheel set, KBA 106 delivery','normal','rejected',peter,3,baraka,t - interval '96 hours',6) returning id into d;
  perform dt_log(d,'registered',baraka,null,baraka,null,null,'Desktop',t - interval '96 hours');
  perform dt_log(d,'sent',baraka,baraka,asha,null,null,'Desktop',t - interval '95 hours');
  perform dt_log(d,'received',asha,baraka,asha,null,null,'Desktop',t - interval '94 hours');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '90 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '90 hours');
  perform dt_log(d,'received',peter,asha,peter,null,null,'Desktop',t - interval '88 hours');
  perform dt_log(d,'rejected',peter,peter,null,'This part is not on the approved vendor list. Check the part number.',null,'Desktop',t - interval '80 hours');

  -- MCC-000105: returned to Peter, waiting for him to confirm
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, to_id, step, created_by, created_at, version)
  values (po,'PO-2026-0105','Doctor blade holder, Flexo','low','returned',neema,peter,4,juma,t - interval '100 hours',9) returning id into d;
  perform dt_log(d,'registered',juma,null,juma,null,null,'Desktop',t - interval '100 hours');
  perform dt_log(d,'sent',juma,juma,asha,null,null,'Desktop',t - interval '99 hours');
  perform dt_log(d,'received',asha,juma,asha,null,null,'Desktop',t - interval '98 hours');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '90 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '90 hours');
  perform dt_log(d,'received',peter,asha,peter,null,null,'Desktop',t - interval '88 hours');
  perform dt_log(d,'approved',peter,peter,neema,null,null,'Desktop',t - interval '50 hours');
  perform dt_log(d,'sent',peter,peter,neema,null,null,'Desktop',t - interval '50 hours');
  perform dt_log(d,'received',neema,peter,neema,null,null,'Desktop',t - interval '48 hours');
  perform dt_log(d,'returned',neema,neema,peter,'The supplier quote is missing. Please attach it.',null,'Desktop',t - interval '3 hours');

  -- MCC-000106: just registered
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, step, created_by, created_at)
  values (sp,'PO-2026-0106','Rubber roller, Finishing line','normal','registered',mariam,1,mariam,t - interval '18 minutes') returning id into d;
  perform dt_log(d,'registered',mariam,null,mariam,null,null,'Phone',t - interval '18 minutes');

  -- MCC-000107: urgent, near the limit with Asha
  insert into documents (doc_type_id, po_number, part_description, priority, notes, state, holder_id, step, created_by, created_at, version)
  values (sp,'PO-2026-0107','Vacuum pump bearing, Heidelberg XL105','urgent','Press is stopped until this part arrives.','with',asha,2,baraka,t - interval '9 hours',3) returning id into d;
  perform dt_log(d,'registered',baraka,null,baraka,null,null,'Phone',t - interval '9 hours');
  perform dt_log(d,'sent',baraka,baraka,asha,null,null,'Phone',t - interval '8 hours');
  perform dt_log(d,'received',asha,baraka,asha,null,null,'Phone',t - interval '6 hours 30 minutes');

  -- MCC-000108: missing
  insert into documents (doc_type_id, po_number, part_description, priority, state, holder_id, step, created_by, created_at, version)
  values (po,'PO-2026-0108','Laminator heater element','normal','missing',peter,3,juma,t - interval '120 hours',6) returning id into d;
  perform dt_log(d,'registered',juma,null,juma,null,null,'Desktop',t - interval '120 hours');
  perform dt_log(d,'sent',juma,juma,asha,null,null,'Desktop',t - interval '119 hours');
  perform dt_log(d,'received',asha,juma,asha,null,null,'Desktop',t - interval '118 hours');
  perform dt_log(d,'approved',asha,asha,peter,null,null,'Desktop',t - interval '110 hours');
  perform dt_log(d,'sent',asha,asha,peter,null,null,'Desktop',t - interval '110 hours');
  perform dt_log(d,'received',peter,asha,peter,null,null,'Desktop',t - interval '108 hours');
  perform dt_log(d,'missing',mariam,peter,null,'Not on the desk or in the tray.',null,'Phone',t - interval '8 hours');
end $$;
