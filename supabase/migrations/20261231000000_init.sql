-- Each company's data stays apart. HR reads and writes their own company.
-- Everyone else reads only their own rows, and writes only through the functions at the end.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  -- What everyone in the company may see: branches, holidays, leave types, pay rules, hours.
  settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- Only HR sees these: tax numbers, address, the code new people join with.
create table public.company_private (
  company_id uuid primary key references public.companies on delete cascade,
  join_code text not null unique,
  data jsonb not null default '{}'
);
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  person_id text,
  role text not null check (role in ('hr', 'employee', 'joiner')),
  name text not null,
  unique (company_id, person_id)
);
create table public.people (
  company_id uuid not null references public.companies on delete cascade,
  id text not null,
  data jsonb not null,
  primary key (company_id, id)
);
create table public.attendance (
  company_id uuid not null,
  person_id text not null,
  day date not null,
  data jsonb not null,
  primary key (company_id, person_id, day),
  foreign key (company_id, person_id) references public.people on delete cascade
);
create table public.leave_requests (
  company_id uuid not null,
  id bigint not null,
  person_id text not null,
  state text not null check (state in ('waiting', 'approved', 'rejected', 'cancelled')),
  data jsonb not null,
  primary key (company_id, id),
  foreign key (company_id, person_id) references public.people on delete cascade
);
create table public.leave_balances (
  company_id uuid not null,
  person_id text not null,
  data jsonb not null,
  primary key (company_id, person_id),
  foreign key (company_id, person_id) references public.people on delete cascade
);
-- One row for each payroll month: extras, holds, files, and whether attendance and payroll are locked.
create table public.months (
  company_id uuid not null references public.companies on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  attendance_locked boolean not null default false,
  payroll_locked boolean not null default false,
  data jsonb not null default '{}',
  primary key (company_id, month),
  check (attendance_locked or not payroll_locked)
);
create table public.payslips (
  company_id uuid not null,
  month text not null,
  person_id text not null,
  data jsonb not null,
  primary key (company_id, month, person_id),
  foreign key (company_id, person_id) references public.people on delete cascade,
  foreign key (company_id, month) references public.months
);
create table public.history (
  company_id uuid not null,
  id bigint generated always as identity,
  person_id text not null,
  data jsonb not null,
  by_user uuid default auth.uid(),
  at timestamptz not null default now(),
  primary key (company_id, id),
  foreign key (company_id, person_id) references public.people on delete cascade
);
create table public.joiners (
  user_id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  data jsonb not null,
  note text,
  sent_at timestamptz not null default now()
);
create table private.join_tries (user_id uuid not null, at timestamptz not null default now());
create index on private.join_tries (user_id, at);
create index on public.members (company_id);
create index on public.joiners (company_id);
create index on public.leave_requests (company_id, person_id);
create index on public.payslips (company_id, person_id);
create index on public.history (company_id, person_id);

-- Who is asking
create function private.hr_company() returns uuid language sql stable security definer set search_path = '' as
  $$ select company_id from public.members where user_id = (select auth.uid()) and role = 'hr' $$;
create function private.my_company() returns uuid language sql stable security definer set search_path = '' as
  $$ select company_id from public.members where user_id = (select auth.uid()) and role <> 'joiner' $$;
create function private.my_person() returns text language sql stable security definer set search_path = '' as
  $$ select person_id from public.members where user_id = (select auth.uid()) and role <> 'joiner' $$;
revoke all on all functions in schema private from public;
grant execute on function private.hr_company(), private.my_company(), private.my_person() to authenticated;

alter table public.companies enable row level security;
alter table public.company_private enable row level security;
alter table public.members enable row level security;
alter table public.people enable row level security;
alter table public.attendance enable row level security;
alter table public.leave_requests enable row level security;
alter table public.leave_balances enable row level security;
alter table public.months enable row level security;
alter table public.payslips enable row level security;
alter table public.history enable row level security;
alter table public.joiners enable row level security;
alter table private.join_tries enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (name, settings) on public.companies to authenticated;
grant update (join_code, data) on public.company_private to authenticated;
grant insert, update on public.people, public.attendance, public.leave_requests, public.leave_balances, public.months to authenticated;
grant delete on public.attendance to authenticated;
grant insert (company_id, person_id, data) on public.history to authenticated;
grant update (note) on public.joiners to authenticated;
grant delete on public.joiners to authenticated;

create policy "own company" on public.companies for select to authenticated using (id = (select private.my_company()));
create policy "hr changes" on public.companies for update to authenticated using (id = (select private.hr_company())) with check (id = (select private.hr_company()));
create policy "hr" on public.company_private for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "self or hr" on public.members for select to authenticated using (user_id = (select auth.uid()) or company_id = (select private.hr_company()));
create policy "self or hr" on public.joiners for select to authenticated using (user_id = (select auth.uid()) or company_id = (select private.hr_company()));
create policy "hr notes" on public.joiners for update to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "hr removes" on public.joiners for delete to authenticated using (company_id = (select private.hr_company()));

create policy "hr" on public.people for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "self" on public.people for select to authenticated using (company_id = (select private.my_company()) and id = (select private.my_person()));
create policy "hr" on public.attendance for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "self" on public.attendance for select to authenticated using (company_id = (select private.my_company()) and person_id = (select private.my_person()));
create policy "hr" on public.leave_requests for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "self" on public.leave_requests for select to authenticated using (company_id = (select private.my_company()) and person_id = (select private.my_person()));
create policy "hr" on public.leave_balances for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "self" on public.leave_balances for select to authenticated using (company_id = (select private.my_company()) and person_id = (select private.my_person()));
create policy "hr" on public.months for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "hr reads" on public.payslips for select to authenticated using (company_id = (select private.hr_company()));
create policy "self" on public.payslips for select to authenticated using (company_id = (select private.my_company()) and person_id = (select private.my_person()));
create policy "hr reads" on public.history for select to authenticated using (company_id = (select private.hr_company()));
create policy "hr adds" on public.history for insert to authenticated with check (company_id = (select private.hr_company()));

-- A locked month stays as it was, whoever asks.
create function private.keep_locked_days() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; begin
  r := case when tg_op = 'DELETE' then old else new end;
  if exists (select 1 from public.months m where m.company_id = r.company_id and m.month = to_char(r.day, 'YYYY-MM') and m.attendance_locked) then
    raise exception 'That month is locked.' using errcode = 'P0001';
  end if;
  return r;
end $$;
create trigger keep_locked_days before insert or update or delete on public.attendance for each row execute function private.keep_locked_days();
create function private.keep_locked_pay() returns trigger language plpgsql set search_path = '' as $$ begin
  if old.payroll_locked and (not new.payroll_locked or not new.attendance_locked) then raise exception 'Locked payroll can’t be opened again.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger keep_locked_pay before update on public.months for each row execute function private.keep_locked_pay();

-- Locks a month and gives everyone their payslip in one step.
create function public.lock_payroll(p_month text, p_slips jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.hr_company(); begin
  if c is null then raise exception 'Only HR can do this.' using errcode = '42501'; end if;
  update public.months set payroll_locked = true where company_id = c and month = p_month and attendance_locked and not payroll_locked;
  if not found then raise exception 'Lock attendance first.' using errcode = 'P0001'; end if;
  insert into public.payslips (company_id, month, person_id, data) select c, p_month, key, value from jsonb_each(p_slips);
end $$;

create function private.new_code(p_name text) returns text language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(6); r text := rpad(left(regexp_replace(upper(p_name), '[^A-Z]', '', 'g'), 2), 2, 'X'); begin
  for i in 0..5 loop r := r || substr(a, get_byte(b, i) % 31 + 1, 1); end loop;
  return r;
end $$;

create function public.create_company(p_name text, p_hr text, p_settings jsonb, p_private jsonb default '{}') returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c uuid; begin
  if u is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if exists (select 1 from public.members where user_id = u) or exists (select 1 from public.joiners where user_id = u) then raise exception 'You already belong to a company.' using errcode = 'P0001'; end if;
  insert into public.companies (name, settings) values (trim(p_name), p_settings) returning id into c;
  insert into public.company_private (company_id, join_code, data) values (c, private.new_code(p_name), p_private);
  insert into public.members (user_id, company_id, role, name) values (u, c, 'hr', trim(p_hr));
  return c;
end $$;

create function public.new_join_code() returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := private.hr_company(); r text; begin
  if c is null then raise exception 'Only HR can do this.' using errcode = '42501'; end if;
  update public.company_private set join_code = private.new_code((select name from public.companies where id = c)) where company_id = c returning join_code into r;
  return r;
end $$;

-- Five wrong codes in an hour, then wait. Returns the company's name, or null for a wrong code.
create function public.send_join(p_code text, p_data jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c uuid; begin
  if u is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if exists (select 1 from public.members where user_id = u) then raise exception 'You already belong to a company.' using errcode = 'P0001'; end if;
  if (select count(*) from private.join_tries where user_id = u and at > now() - interval '1 hour') >= 5 then raise exception 'Too many tries. Wait an hour.' using errcode = 'P0001'; end if;
  select company_id into c from public.company_private where join_code = upper(regexp_replace(p_code, '\s', '', 'g'));
  if c is null then insert into private.join_tries (user_id) values (u); return null; end if;
  insert into public.joiners (user_id, company_id, data) values (u, c, p_data)
    on conflict (user_id) do update set company_id = excluded.company_id, data = excluded.data, note = null, sent_at = now();
  return (select name from public.companies where id = c);
end $$;

create function public.approve_joiner(p_user uuid, p_person text, p_data jsonb, p_balances jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.hr_company(); begin
  if c is null then raise exception 'Only HR can do this.' using errcode = '42501'; end if;
  delete from public.joiners where user_id = p_user and company_id = c;
  if not found then raise exception 'They are no longer waiting.' using errcode = 'P0001'; end if;
  insert into public.people (company_id, id, data) values (c, p_person, p_data);
  insert into public.leave_balances (company_id, person_id, data) values (c, p_person, p_balances);
  insert into public.members (user_id, company_id, person_id, role, name) values (p_user, c, p_person, 'employee', p_data ->> 'name');
end $$;

-- What an employee may do for themselves
create function public.ask_leave(p_type text, p_from date, p_to date, p_half boolean, p_reason text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c uuid := private.my_company(); me text := private.my_person(); n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; begin
  if c is null or me is null then raise exception 'Only employees can do this.' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'Check the dates.' using errcode = 'P0001'; end if;
  if p_half and p_from <> p_to then raise exception 'A half-day is one day.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.leave_requests where company_id = c and person_id = me and state in ('waiting', 'approved') and (data ->> 'from')::date <= p_to and (data ->> 'to')::date >= p_from) then
    raise exception 'You already asked for some of these days.' using errcode = 'P0001'; end if;
  insert into public.leave_requests (company_id, id, person_id, state, data)
    values (c, n, me, 'waiting', jsonb_strip_nulls(jsonb_build_object('type', p_type, 'from', p_from, 'to', p_to, 'half', nullif(p_half, false), 'reason', left(p_reason, 500))));
  return n;
end $$;
create function public.withdraw_leave(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from public.leave_requests where company_id = private.my_company() and person_id = private.my_person() and id = p_id and state = 'waiting';
  if not found then raise exception 'HR has already answered this.' using errcode = 'P0001'; end if;
end $$;
-- Mobile and email can change. Everything else can only be filled in while it is empty.
create function public.save_my_details(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.my_company(); me text := private.my_person(); d jsonb; k text; begin
  select data -> 'details' into d from public.people where company_id = c and id = me for update;
  if d is null then raise exception 'Only employees can do this.' using errcode = '42501'; end if;
  foreach k in array array['mobile', 'email', 'dob', 'pan', 'aadhaar', 'uan', 'account', 'ifsc'] loop
    if jsonb_typeof(p -> k) = 'string' and length(p ->> k) <= 120 and (k in ('mobile', 'email') or coalesce(d ->> k, '') = '') then d := d || jsonb_build_object(k, p ->> k); end if;
  end loop;
  update public.people set data = jsonb_set(data, '{details}', d) where company_id = c and id = me;
  insert into public.history (company_id, person_id, data) values (c, me, jsonb_build_object('title', 'Details changed', 'remark', 'By the employee.'));
end $$;
create function public.take_back_resignation(p_why text) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.my_company(); me text := private.my_person(); begin
  update public.people set data = data - 'lastDay' where company_id = c and id = me and (data ->> 'lastDay')::date >= (now() at time zone 'Asia/Kolkata')::date;
  if not found then raise exception 'Your last day has passed.' using errcode = 'P0001'; end if;
  insert into public.history (company_id, person_id, data) values (c, me, jsonb_build_object('title', 'Resignation withdrawn', 'remark', left(p_why, 500)));
end $$;
-- Gives or takes away HR access. A company always keeps at least one person with it.
create function public.set_hr(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.hr_company(); begin
  if c is null then raise exception 'Only HR can do this.' using errcode = '42501'; end if;
  perform 1 from public.companies where id = c for update;
  if not p_on and (select count(*) from public.members where company_id = c and role = 'hr' and user_id <> p_user) = 0 then raise exception 'Someone has to keep HR access.' using errcode = 'P0001'; end if;
  update public.members set role = case when p_on then 'hr' else 'employee' end where user_id = p_user and company_id = c and role <> 'joiner' and (p_on or person_id is not null);
  if not found then raise exception 'They are not in this company.' using errcode = 'P0001'; end if;
end $$;

revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
