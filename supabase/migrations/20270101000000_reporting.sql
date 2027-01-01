-- Who someone reports to and who reports to them. Names only: the rest of a colleague's record stays private.
-- Who reports to whom is kept in people.data as reportsTo, which only HR can change.
create function public.my_line() returns jsonb language sql stable security definer set search_path = '' as $$
  with here as (
    select p.id, p.data ->> 'reportsTo' as boss, jsonb_build_object('id', p.id, 'name', p.data ->> 'name', 'role', p.data ->> 'role') as who
    from public.people p where p.company_id = private.my_company()
      and (p.id = private.my_person() or coalesce((p.data ->> 'lastDay')::date, 'infinity') >= (now() at time zone 'Asia/Kolkata')::date)
  )
  select jsonb_build_object(
    'manager', (select m.who from here me join here m on m.id = me.boss where me.id = private.my_person() and m.id <> me.id),
    'team', coalesce((select jsonb_agg(t.who order by t.who ->> 'name') from here t where t.boss = private.my_person() and t.id <> private.my_person()), '[]'))
$$;
revoke all on function public.my_line() from public, anon;
grant execute on function public.my_line() to authenticated;
