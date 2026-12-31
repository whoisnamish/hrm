-- What the app needs on top of the tables: finding a company by its code before signing in, and what people save about themselves.

-- Only the account function (which runs with the service role) may call these two.
create table private.doorbell (who text not null, at timestamptz not null default now());
create index on private.doorbell (who, at);
alter table private.doorbell enable row level security;
-- True while this visitor is under the limit for the last hour. Each call counts as one try.
create function public.may_try(p_who text, p_max int) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int; begin
  perform pg_advisory_xact_lock(hashtext(p_who));
  delete from private.doorbell where at < now() - interval '1 hour';
  select count(*) into n from private.doorbell where who = p_who;
  if n >= p_max then return false; end if;
  insert into private.doorbell (who) values (p_who);
  return true;
end $$;
create function public.company_by_code(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', c.name, 'departments', c.settings -> 'departments', 'designations', c.settings -> 'designations')
  from public.company_private p join public.companies c on c.id = p.company_id
  where p.join_code = upper(regexp_replace(p_code, '\s', '', 'g'))
$$;

-- What someone waiting to join sees: their own details, HR's note, and the lists to choose from.
create function public.my_join() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', j.data, 'note', j.note, 'name', c.name, 'departments', c.settings -> 'departments', 'designations', c.settings -> 'designations')
  from public.joiners j join public.companies c on c.id = j.company_id where j.user_id = auth.uid()
$$;
-- Sends the details again after a fix. The code was already right the first time.
create function public.fix_join(p_data jsonb) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.joiners set data = p_data, note = null, sent_at = now() where user_id = auth.uid();
  if not found then raise exception 'HR has already answered this.' using errcode = 'P0001'; end if;
end $$;
create function public.save_my_lists(p_education jsonb, p_work jsonb) returns void language plpgsql security definer set search_path = '' as $$ begin
  if jsonb_typeof(p_education) <> 'array' or jsonb_typeof(p_work) <> 'array' or length(p_education::text) + length(p_work::text) > 20000 then
    raise exception 'Too much to save.' using errcode = 'P0001'; end if;
  update public.people set data = data || jsonb_build_object('education', p_education, 'work', p_work) where company_id = private.my_company() and id = private.my_person();
  if not found then raise exception 'Only employees can do this.' using errcode = '42501'; end if;
end $$;
-- The HR manager's own employee record, once they add it.
create function public.link_me(p_person text) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.hr_company(); begin
  if c is null then raise exception 'Only HR can do this.' using errcode = '42501'; end if;
  if not exists (select 1 from public.people where company_id = c and id = p_person) then raise exception 'No such person.' using errcode = 'P0001'; end if;
  update public.members set person_id = p_person where user_id = auth.uid() and person_id is null;
end $$;

revoke all on function public.may_try(text, int), public.company_by_code(text), public.my_join(), public.fix_join(jsonb), public.save_my_lists(jsonb, jsonb), public.link_me(text) from public, anon, authenticated;
grant execute on function public.my_join(), public.fix_join(jsonb), public.save_my_lists(jsonb, jsonb), public.link_me(text) to authenticated;
grant execute on function public.may_try(text, int), public.company_by_code(text) to service_role;
