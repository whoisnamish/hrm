-- Run on an empty database: psql -v ON_ERROR_STOP=1 -f supabase/tests/stub.sql -f <each migration, in order> -f supabase/tests/access.sql
create function pg_temp.act(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false) $$;
create function pg_temp.fails(q text, part text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then
    if sqlerrm not ilike '%' || part || '%' then raise exception 'wrong error for %: %', q, sqlerrm; end if; return; end;
  raise exception 'should have failed: %', q; end $$;
create function pg_temp.is(what text, got anyelement, want anyelement) returns void language plpgsql as $$ begin if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if; end $$;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
\set hr '00000000-0000-0000-0000-000000000001'
\set emp '00000000-0000-0000-0000-000000000002'
\set hr2 '00000000-0000-0000-0000-000000000003'
\set emp2 '00000000-0000-0000-0000-000000000004'
\set stranger '00000000-0000-0000-0000-000000000005'
set role authenticated;
select pg_temp.act(:'hr'); select create_company('Kaveri Works', 'Aarti', '{}', '{"pan":"SECRET"}') as c1 \gset
select join_code as code from company_private \gset
select pg_temp.act(:'hr2'); select create_company('Other', 'Zed', '{}') as c2 \gset
select pg_temp.is('hr sees one company', (select count(*) from companies), 1::bigint);
select pg_temp.fails(format('insert into people values (%L, ''X'', ''{}'')', :'c1'), 'row-level security');
-- Joining
select pg_temp.act(:'emp'); select pg_temp.is('wrong code', send_join('NOPE', '{}'), null::text);
select pg_temp.is('right code', send_join(lower(:'code'), '{"name":"Ravi"}'), 'Kaveri Works');
select pg_temp.is('joiner sees no company', (select count(*) from companies), 0::bigint);
select pg_temp.fails(format('select approve_joiner(%L, ''E1'', ''{}'', ''{}'')', :'emp'), 'Only HR');
select pg_temp.act(:'hr2'); select pg_temp.is('other hr sees no joiner', (select count(*) from joiners), 0::bigint);
select pg_temp.fails(format('select approve_joiner(%L, ''E1'', ''{}'', ''{}'')', :'emp'), 'no longer waiting');
select pg_temp.act(:'emp2'); select send_join(:'code', '{"name":"Sana"}');
select pg_temp.act(:'hr');
select approve_joiner(:'emp', 'E1', '{"name":"Ravi","pay":30000,"lastDay":"2999-01-01","details":{"mobile":"1","pan":"ABCDE1234F","account":""}}', '{"CL":5}');
select approve_joiner(:'emp2', 'E2', '{"name":"Sana","pay":99999,"details":{}}', '{}');
insert into attendance values (:'c1', 'E1', '2026-12-01', '{"status":"P"}'), (:'c1', 'E2', '2026-12-01', '{"status":"A"}');
insert into months (company_id, month) values (:'c1', '2026-12');
-- An employee
select pg_temp.act(:'emp');
select pg_temp.is('only own record', (select string_agg(id, ',') from people), 'E1');
select pg_temp.is('only own attendance', (select count(*) from attendance), 1::bigint);
select pg_temp.is('no tax numbers', (select count(*) from company_private), 0::bigint);
select pg_temp.is('no payroll', (select count(*) from months), 0::bigint);
select pg_temp.is('no history', (select count(*) from history), 0::bigint);
select pg_temp.is('only own membership', (select count(*) from members), 1::bigint);
with u as (update people set data = '{"pay":1000000}' returning 1) select pg_temp.is('can’t change own pay', (select count(*) from u), 0::bigint);
with u as (update leave_balances set data = '{"CL":99}' returning 1) select pg_temp.is('can’t change own balance', (select count(*) from u), 0::bigint);
select pg_temp.fails('update members set role = ''hr''', 'permission denied');
select pg_temp.fails(format('select set_hr(%L, true)', :'emp'), 'Only HR');
select pg_temp.fails('select lock_payroll(''2026-12'', ''{}'')', 'Only HR');
select pg_temp.fails('select * from private.join_tries', 'permission denied');
select save_my_details('{"mobile":"2","pan":"HACKED","account":"123","pay":"1"}');
select pg_temp.is('fills gaps only', (select data -> 'details' from people), '{"mobile":"2","pan":"ABCDE1234F","account":"123"}'::jsonb);
select ask_leave('CL', '2027-01-04', '2027-01-05', false, 'Trip') as r \gset
select pg_temp.fails('select ask_leave(''CL'', ''2027-01-05'', ''2027-01-06'', false, ''x'')', 'already asked');
select take_back_resignation('Staying');
select pg_temp.act(:'emp2'); select pg_temp.is('no one else’s leave', (select count(*) from leave_requests), 0::bigint);
select pg_temp.fails(format('select withdraw_leave(%s)', :'r'), 'already answered');
-- Locking
select pg_temp.act(:'hr');
select pg_temp.fails('select lock_payroll(''2026-12'', ''{}'')', 'Lock attendance');
update months set attendance_locked = true;
select pg_temp.fails('update attendance set data = ''{}''', 'locked');
select pg_temp.fails(format('insert into payslips values (%L, ''2026-12'', ''E1'', ''{}'')', :'c1'), 'permission denied');
select lock_payroll('2026-12', '{"E1":{"net":1},"E2":{"net":2}}');
select pg_temp.fails('update months set payroll_locked = false', 'opened again');
select pg_temp.fails(format('select set_hr(%L, false)', :'hr'), 'keep HR access');
select pg_temp.act(:'emp'); select pg_temp.is('own payslip', (select string_agg(data::text, ',') from payslips), '{"net": 1}');
select save_my_lists('[{"id":1}]', '[]');
select pg_temp.is('own lists, pay untouched', (select jsonb_array_length(data -> 'education') || ' ' || (data ->> 'pay') from people), '1 30000');
select pg_temp.fails('select link_me(''E2'')', 'Only HR');
select pg_temp.fails('select may_try(''x'', 1)', 'permission denied');
select pg_temp.fails('select company_by_code(''x'')', 'permission denied');
-- Sales and documents: E1 sells, E2 doesn't
reset role; update people set data = data || '{"department":"Sales"}' where id = 'E1'; update people set data = data || '{"department":"Wholesalers"}' where id = 'E2'; set role authenticated;
select pg_temp.act(:'hr');
insert into sales_targets values (:'c1', '2026-12', 'E1', 500000), (:'c1', '2026-12', 'E2', 1);
insert into documents (company_id, id, person_id, title, file, size, path, ask) values
  (:'c1', 1, 'E1', 'Offer letter', 'a.pdf', 10, :'c1' || '/E1/a.pdf', true), (:'c1', 2, 'E2', 'Offer letter', 'b.pdf', 10, :'c1' || '/E2/b.pdf', true), (:'c1', 3, null, 'Leave rules', 'c.pdf', 10, :'c1' || '/company/c.pdf', false);
insert into storage.objects (bucket_id, name) values ('documents', :'c1' || '/E1/a.pdf'), ('documents', :'c1' || '/E2/b.pdf'), ('documents', :'c1' || '/company/c.pdf'), ('documents', :'c1' || '/E1/no-row.pdf');
select pg_temp.fails(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', :'c2' || '/x.pdf'), 'row-level security');
select pg_temp.fails(format('insert into documents (company_id, id, title, file, size, path) values (%L, 9, ''x'', ''x'', 1, %L)', :'c1', :'c2' || '/x.pdf'), 'check constraint');
select pg_temp.act(:'hr2'); select pg_temp.is('other hr sees none of it', (select count(*) from documents) + (select count(*) from storage.objects) + (select count(*) from sales_targets), 0::bigint);
select pg_temp.act(:'emp');
select add_sale((now() at time zone 'Asia/Kolkata')::date, 125000, ' Asha Traders ', '') as sale \gset
select pg_temp.fails('select add_sale((now() + interval ''3 days'')::date, 1, ''x'', '''')', 'Choose a day');
select pg_temp.fails('select add_sale((now() at time zone ''Asia/Kolkata'')::date, -5, ''x'', '''')', 'check constraint');
select pg_temp.fails('insert into sales (company_id, id, person_id, day, amount, customer) select company_id, 5, person_id, day, 1, ''x'' from sales', 'permission denied');
select pg_temp.is('sees targets', (select count(*) from sales_targets), 2::bigint);
with u as (update sales_targets set amount = 1 returning 1) select pg_temp.is('can’t change a target', (select count(*) from u), 0::bigint);
select pg_temp.is('team is names only', sales_team(), '[{"id":"E1","name":"Ravi","role":null}]'::jsonb);
select pg_temp.is('own and company documents', (select string_agg(id::text, ',' order by id) from documents), '1,3');
select pg_temp.is('and their files', (select count(*) from storage.objects), 2::bigint);
select pg_temp.fails(format('insert into storage.objects (bucket_id, name) values (''documents'', %L)', :'c1' || '/E1/z.pdf'), 'row-level security');
with u as (delete from documents returning 1) select pg_temp.is('can’t delete documents', (select count(*) from u), 0::bigint);
select agree_document(1); select pg_temp.fails('select agree_document(1)', 'waiting'); select pg_temp.fails('select agree_document(2)', 'waiting'); select pg_temp.fails('select agree_document(3)', 'waiting');
select pg_temp.act(:'emp2');
select pg_temp.is('outside Sales sees no sales', (select count(*) from sales) + (select count(*) from sales_targets), 0::bigint);
select pg_temp.is('nor the team', sales_team(), '[]'::jsonb);
select pg_temp.fails('select add_sale(current_date, 1, ''x'', '''')', 'Only the Sales');
select pg_temp.fails(format('select remove_sale(%s)', :'sale'), 'only remove your own');
select pg_temp.act(:'hr'); select pg_temp.is('hr sees the sale', (select customer from sales), 'Asha Traders'); select pg_temp.is('agreed', (select count(*) from documents where agreed_at is not null), 1::bigint);
select pg_temp.act(:'emp'); select remove_sale(:sale); select pg_temp.is('removed', (select count(*) from sales), 0::bigint);
-- Who reports to whom: E2 reports to E1
select pg_temp.act(:'hr'); update people set data = data || '{"reportsTo":"E1"}' where id = 'E2';
select pg_temp.act(:'emp'); select pg_temp.is('sees the team, names only', my_line(), '{"manager":null,"team":[{"id":"E2","name":"Sana","role":null}]}'::jsonb);
with u as (update people set data = data || '{"reportsTo":"E2"}' returning 1) select pg_temp.is('can’t choose a manager', (select count(*) from u), 0::bigint);
select pg_temp.act(:'emp2'); select pg_temp.is('sees the manager, names only', my_line(), '{"manager":{"id":"E1","name":"Ravi","role":null},"team":[]}'::jsonb);
select pg_temp.act(:'hr'); update people set data = data || '{"lastDay":"2020-01-01"}' where id = 'E1';
select pg_temp.act(:'emp2'); select pg_temp.is('not someone who left', my_line() ->> 'manager', null::text);
select pg_temp.act(:'hr2'); select pg_temp.is('nothing from another company', my_line(), '{"manager":null,"team":[]}'::jsonb);
-- Someone signed in with no company, guessing codes, and someone not signed in
select pg_temp.act(:'stranger');
select pg_temp.is('stranger sees nothing', (select count(*) from people) + (select count(*) from companies) + (select count(*) from payslips), 0::bigint);
select send_join('BAD' || n, '{}') from generate_series(1, 5) n;
select pg_temp.fails(format('select send_join(%L, ''{}'')', :'code'), 'Too many');
reset role; set role anon;
select pg_temp.fails('select * from public.people', 'permission denied');
select pg_temp.fails('select public.new_join_code()', 'permission denied');
select pg_temp.fails('select public.my_join()', 'permission denied');
select pg_temp.fails('select public.my_line()', 'permission denied');
reset role; set role service_role;
select pg_temp.is('tries run out', (select string_agg(may_try('ip', 2)::text, ',') from generate_series(1, 3)), 'true,true,false');
select pg_temp.is('code finds the company', company_by_code(lower(:'code')) ->> 'name', 'Kaveri Works');
reset role; select pg_temp.act('00000000-0000-0000-0000-000000000006'); insert into auth.users values ('00000000-0000-0000-0000-000000000006'); set role authenticated;
select send_join(:'code', '{"name":"Isha"}'); select pg_temp.act(:'hr'); update joiners set note = 'Check PAN';
select pg_temp.act('00000000-0000-0000-0000-000000000006'); select pg_temp.is('sees the note', my_join() ->> 'note', 'Check PAN');
select fix_join('{"name":"Isha K"}'); select pg_temp.is('sent again', my_join() -> 'data' ->> 'name', 'Isha K'); select pg_temp.is('note gone', my_join() ->> 'note', null::text);
reset role; select 'ALL PASSED';
