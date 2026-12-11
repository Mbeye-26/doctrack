-- DocTrack: tables, permanent hand-off log, and all hand-off rules.
-- Applied to Supabase project "DocTrack". All rules live in the dt_* functions below.

create sequence if not exists doc_seq start 101;

create table people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  department text not null,
  job_title text not null,
  role text not null check (role in ('employee','manager','admin','auditor')),
  manager_id uuid references people(id),
  backup_id uuid references people(id),
  on_leave boolean not null default false
);

create table doc_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  route jsonb not null
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  tracking_id text not null unique default ('MCC-' || lpad(nextval('doc_seq')::text, 6, '0')),
  doc_type_id uuid not null references doc_types(id),
  po_number text,
  part_description text not null,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  notes text,
  state text not null check (state in ('registered','with','in_transit','returned','rejected','closed','missing')),
  holder_id uuid references people(id),
  to_id uuid references people(id),
  step int not null default 1,
  created_by uuid not null references people(id),
  created_at timestamptz not null default now(),
  file_location text,
  version int not null default 1
);

create table handoff_events (
  id bigint generated always as identity primary key,
  doc_id uuid not null references documents(id),
  kind text not null check (kind in ('registered','sent','received','approved','rejected','returned','closed','missing')),
  actor_id uuid not null references people(id),
  from_id uuid references people(id),
  to_id uuid references people(id),
  at timestamptz not null default now(),
  comment text,
  reason text,
  device text not null default 'Desktop' check (device in ('Phone','Desktop'))
);

create index on handoff_events (doc_id, id);

-- Nothing is readable straight from a browser: row-level security on, no policies.
alter table people enable row level security;
alter table doc_types enable row level security;
alter table documents enable row level security;
alter table handoff_events enable row level security;
revoke all on people, doc_types, documents, handoff_events from anon, authenticated;
revoke all on sequence doc_seq from anon, authenticated;

-- The hand-off log is permanent.
create function dt_block_log_change() returns trigger language plpgsql as $$
begin
  raise exception 'The hand-off log cannot be changed or deleted.';
end $$;
create trigger handoff_events_no_change before update or delete on handoff_events
  for each row execute function dt_block_log_change();
create trigger handoff_events_no_truncate before truncate on handoff_events
  for each statement execute function dt_block_log_change();

create function dt_err(msg text) returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', false, 'error', msg)
$$;

create function dt_log(p_doc uuid, p_kind text, p_actor uuid, p_from uuid, p_to uuid,
  p_comment text, p_reason text, p_device text, p_at timestamptz default now())
returns void language sql security definer set search_path = public as $$
  insert into handoff_events (doc_id, kind, actor_id, from_id, to_id, at, comment, reason, device)
  values (p_doc, p_kind, p_actor, p_from, p_to, p_at, nullif(btrim(coalesce(p_comment,'')),''), p_reason, p_device)
$$;

-- Next person in the route after p_step, skipping steps that belong to the holder.
create function dt_next_person(p_route jsonb, p_step int, p_holder uuid)
returns uuid language plpgsql immutable as $$
declare i int; person uuid;
begin
  for i in (p_step + 1)..jsonb_array_length(p_route) loop
    person := nullif(p_route->(i-1)->>'person_id','')::uuid;
    if person is not null and person <> p_holder then return person; end if;
  end loop;
  return null;
end $$;

create function dt_state() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', now(),
    'people', (select coalesce(jsonb_agg(to_jsonb(p) order by p.name), '[]'::jsonb) from people p),
    'doc_types', (select coalesce(jsonb_agg(to_jsonb(t) order by t.name), '[]'::jsonb) from doc_types t),
    'documents', (select coalesce(jsonb_agg(to_jsonb(d) order by d.tracking_id), '[]'::jsonb) from documents d),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]'::jsonb) from handoff_events e)
  )
$$;

create function dt_register(p_actor uuid, p_type uuid, p_po text, p_part text,
  p_priority text default 'normal', p_notes text default null, p_device text default 'Desktop')
returns jsonb language plpgsql security definer set search_path = public as $$
declare a people; d documents; dev text;
begin
  dev := case when p_device in ('Phone','Desktop') then p_device else 'Desktop' end;
  select * into a from people where id = p_actor;
  if not found then return dt_err('Choose who you are before you act.'); end if;
  if a.role = 'auditor' then return dt_err('Auditors have read-only access.'); end if;
  if not exists (select 1 from doc_types where id = p_type) then return dt_err('Choose a document type.'); end if;
  if nullif(btrim(coalesce(p_part,'')),'') is null then return dt_err('Enter the part description.'); end if;
  if coalesce(p_priority,'normal') not in ('low','normal','high','urgent') then return dt_err('Choose a priority.'); end if;
  insert into documents (doc_type_id, po_number, part_description, priority, notes, state, holder_id, step, created_by)
  values (p_type, nullif(btrim(coalesce(p_po,'')),''), btrim(p_part), coalesce(p_priority,'normal'),
          nullif(btrim(coalesce(p_notes,'')),''), 'registered', p_actor, 1, p_actor)
  returning * into d;
  perform dt_log(d.id, 'registered', p_actor, null, p_actor, null, null, dev);
  return jsonb_build_object('ok', true, 'doc_id', d.id, 'tracking_id', d.tracking_id);
end $$;

create function dt_set_leave(p_actor uuid, p_on_leave boolean, p_backup uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from people where id = p_actor) then return dt_err('Choose who you are before you act.'); end if;
  if p_backup = p_actor then return dt_err('Choose someone other than yourself as backup.'); end if;
  if p_on_leave and p_backup is null then return dt_err('Choose a backup person before you go on leave.'); end if;
  update people set on_leave = p_on_leave, backup_id = p_backup where id = p_actor;
  return jsonb_build_object('ok', true);
end $$;

create function dt_save_route(p_actor uuid, p_type uuid, p_route jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a people; i int; n int; s jsonb;
begin
  select * into a from people where id = p_actor;
  if not found then return dt_err('Choose who you are before you act.'); end if;
  if a.role <> 'admin' then return dt_err('Only Procurement (admin) can change routes and time limits.'); end if;
  if jsonb_typeof(p_route) <> 'array' then return dt_err('The route is not valid.'); end if;
  n := jsonb_array_length(p_route);
  if n < 2 or n > 15 then return dt_err('A route needs 2 to 15 steps.'); end if;
  for i in 0..(n-1) loop
    s := p_route->i;
    if nullif(btrim(coalesce(s->>'label','')),'') is null then return dt_err('Give every step a name.'); end if;
    if coalesce((s->>'hours')::numeric, 0) <= 0 then return dt_err('Every step needs a time limit above 0 hours.'); end if;
    if i > 0 and nullif(s->>'person_id','') is null then return dt_err('Choose a person for every step after the first.'); end if;
  end loop;
  update doc_types set route = p_route where id = p_type;
  if not found then return dt_err('That document type was not found.'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function dt_act(p_actor uuid, p_doc uuid, p_action text,
  p_to uuid default null, p_reason text default null, p_comment text default null,
  p_file text default null, p_device text default 'Desktop', p_version int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a people; d documents; tp people; r jsonb; n int; nxt uuid; tgt uuid; sndr uuid;
  new_step int; i int; note text; rsn text; pname text; dev text;
begin
  dev := case when p_device in ('Phone','Desktop') then p_device else 'Desktop' end;
  select * into a from people where id = p_actor;
  if not found then return dt_err('Choose who you are before you act.'); end if;
  if a.role = 'auditor' then return dt_err('Auditors have read-only access.'); end if;

  select * into d from documents where id = p_doc for update;
  if not found then return dt_err('That document was not found.'); end if;
  if p_version is not null and p_version <> d.version then
    return dt_err('Someone else just updated this document. Refresh and try again.');
  end if;

  if p_action = 'missing' then
    if d.state in ('closed','missing') then
      return dt_err('This paper is already ' || d.state || '. It cannot be reported missing.');
    end if;
    update documents set state = 'missing', version = version + 1 where id = d.id;
    perform dt_log(d.id, 'missing', p_actor, d.holder_id, null, p_comment, null, dev);
    return jsonb_build_object('ok', true, 'doc_id', d.id);
  end if;

  if d.state in ('rejected','closed','missing') then
    return dt_err('This paper is ' || d.state || '. No more changes can be made.');
  end if;

  select route into r from doc_types where id = d.doc_type_id;
  n := jsonb_array_length(r);

  if p_action = 'confirm' then
    if d.state not in ('in_transit','returned') then
      return dt_err('This paper is not waiting for anyone to confirm receipt.');
    end if;
    if d.to_id is distinct from p_actor then
      select name into pname from people where id = d.to_id;
      return dt_err('Only ' || coalesce(pname, 'the person it was sent to') || ' can confirm receipt of this paper.');
    end if;
    new_step := d.step;
    for i in 1..n loop
      if nullif(r->(i-1)->>'person_id','')::uuid = p_actor and i > d.step then new_step := i; exit; end if;
    end loop;
    if new_step = d.step then
      for i in 1..n loop
        if nullif(r->(i-1)->>'person_id','')::uuid = p_actor then new_step := i; exit; end if;
      end loop;
    end if;
    update documents set state = 'with', holder_id = p_actor, to_id = null, step = new_step, version = version + 1
      where id = d.id;
    perform dt_log(d.id, 'received', p_actor, d.holder_id, p_actor, p_comment, null, dev);
    return jsonb_build_object('ok', true, 'doc_id', d.id);
  end if;

  if d.state in ('in_transit','returned') then
    select name into pname from people where id = d.to_id;
    return dt_err('This paper is on its way to ' || coalesce(pname, 'someone') || '. Wait for them to confirm receipt.');
  end if;
  if d.holder_id is distinct from p_actor then
    select name into pname from people where id = d.holder_id;
    return dt_err('Only the holder can do this. The holder is ' || coalesce(pname, 'unknown') || '.');
  end if;

  nxt := dt_next_person(r, d.step, p_actor);

  if p_action in ('send','forward','approve','return') then
    if p_action = 'approve' then
      if nxt is null then return dt_err('This is the final step. Close the document instead.'); end if;
      tgt := nxt;
    elsif p_action = 'send' then
      tgt := coalesce(p_to, nxt);
      if tgt is null then return dt_err('There is no next person. Close the document instead.'); end if;
    elsif p_action = 'forward' then
      if p_to is null then return dt_err('Choose who to forward this paper to.'); end if;
      tgt := p_to;
    else
      if nullif(btrim(coalesce(p_comment,'')),'') is null then
        return dt_err('Write a comment so the sender knows what to fix.');
      end if;
      select from_id into sndr from handoff_events
        where doc_id = d.id and kind = 'sent' and to_id = p_actor order by id desc limit 1;
      if sndr is null then return dt_err('Nobody handed this paper to you, so it cannot be returned.'); end if;
      tgt := sndr;
    end if;

    select * into tp from people where id = tgt;
    if not found then return dt_err('Choose who should receive this paper.'); end if;
    if tgt = p_actor then return dt_err('You cannot send a paper to yourself.'); end if;

    if tp.on_leave then
      if tp.backup_id is null then
        return dt_err(tp.name || ' is on leave and has no backup. Choose someone else and give a reason.');
      end if;
      note := 'Redirected from ' || tp.name || ' (on leave)';
      rsn := 'On leave';
      tgt := tp.backup_id;
      if tgt = p_actor then return dt_err('The backup is you. Choose someone else and give a reason.'); end if;
    elsif p_action in ('send','forward') and (p_action = 'forward' or tgt is distinct from nxt) then
      rsn := p_reason;
      if rsn is null or rsn not in ('Urgent','On leave','Wrong routing','Other') then
        return dt_err('Choose a reason for changing the route.');
      end if;
    end if;

    update documents set state = case when p_action = 'return' then 'returned' else 'in_transit' end,
      to_id = tgt, version = version + 1 where id = d.id;
    if p_action = 'approve' then
      perform dt_log(d.id, 'approved', p_actor, p_actor, tgt, p_comment, null, dev);
    end if;
    if p_action = 'return' then
      perform dt_log(d.id, 'returned', p_actor, p_actor, tgt, concat_ws(' - ', note, p_comment), rsn, dev);
    else
      perform dt_log(d.id, 'sent', p_actor, p_actor, tgt, concat_ws(' - ', note, p_comment), rsn, dev);
    end if;
    return jsonb_build_object('ok', true, 'doc_id', d.id);
  end if;

  if p_action = 'reject' then
    if nullif(btrim(coalesce(p_comment,'')),'') is null then
      return dt_err('Write a comment so they know why it was rejected.');
    end if;
    update documents set state = 'rejected', to_id = null, version = version + 1 where id = d.id;
    perform dt_log(d.id, 'rejected', p_actor, p_actor, null, p_comment, null, dev);
    return jsonb_build_object('ok', true, 'doc_id', d.id);
  end if;

  if p_action = 'close' then
    if nxt is not null then return dt_err('Only the last person in the route can close this paper.'); end if;
    if nullif(btrim(coalesce(p_file,'')),'') is null then return dt_err('Record where the paper is filed.'); end if;
    update documents set state = 'closed', to_id = null, file_location = btrim(p_file), version = version + 1
      where id = d.id;
    perform dt_log(d.id, 'closed', p_actor, p_actor, null, p_comment, null, dev);
    return jsonb_build_object('ok', true, 'doc_id', d.id);
  end if;

  return dt_err('That action is not known.');
end $$;

-- The browser key can call only these functions, never read a table.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function dt_state() to anon, authenticated;
grant execute on function dt_register(uuid,uuid,text,text,text,text,text) to anon, authenticated;
grant execute on function dt_set_leave(uuid,boolean,uuid) to anon, authenticated;
grant execute on function dt_save_route(uuid,uuid,jsonb) to anon, authenticated;
grant execute on function dt_act(uuid,uuid,text,uuid,text,text,text,text,int) to anon, authenticated;
