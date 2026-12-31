-- Sales targets, sales, and documents.

create table public.sales_targets (
  company_id uuid not null,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  person_id text not null,
  amount bigint not null check (amount between 1 and 100000000000),
  primary key (company_id, month, person_id),
  foreign key (company_id, person_id) references public.people on delete cascade
);
create table public.sales (
  company_id uuid not null,
  id bigint not null,
  person_id text not null,
  day date not null,
  amount bigint not null check (amount between 1 and 100000000000),
  customer text not null check (length(trim(customer)) between 1 and 120),
  note text not null default '' check (length(note) <= 300),
  primary key (company_id, id),
  foreign key (company_id, person_id) references public.people on delete cascade
);
create index on public.sales (company_id, day);
create index on public.sales (company_id, person_id);
create index on public.sales_targets (company_id, person_id);
-- A document without a person belongs to the whole company, and everyone in it may read it.
create table public.documents (
  company_id uuid not null references public.companies on delete cascade,
  id bigint not null,
  person_id text,
  title text not null check (length(trim(title)) between 1 and 120),
  file text not null check (length(file) between 1 and 200),
  size bigint not null check (size between 1 and 10485760),
  path text not null unique,
  ask boolean not null default false,
  added_at timestamptz not null default now(),
  agreed_at timestamptz,
  primary key (company_id, id),
  foreign key (company_id, person_id) references public.people on delete cascade,
  check (path like company_id::text || '/%'),
  check (person_id is not null or not ask)
);
create index on public.documents (company_id, person_id);

-- The company of someone in a sales department who has not left. Nobody else gets one.
create function private.sales_company() returns uuid language sql stable security definer set search_path = '' as $$
  select m.company_id from public.members m join public.people p on p.company_id = m.company_id and p.id = m.person_id
  where m.user_id = (select auth.uid()) and m.role <> 'joiner' and p.data ->> 'department' ~* '\msales\M'
    and coalesce((p.data ->> 'lastDay')::date, 'infinity') >= (now() at time zone 'Asia/Kolkata')::date
$$;
revoke all on function private.sales_company() from public;
grant execute on function private.sales_company() to authenticated;

alter table public.sales_targets enable row level security;
alter table public.sales enable row level security;
alter table public.documents enable row level security;
revoke all on public.sales_targets, public.sales, public.documents from anon, authenticated;
grant select, insert, update, delete on public.sales_targets to authenticated;
grant select, delete on public.sales to authenticated;
grant select, delete on public.documents to authenticated;
grant insert (company_id, id, person_id, title, file, size, path, ask) on public.documents to authenticated;

create policy "hr" on public.sales_targets for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "sales team" on public.sales_targets for select to authenticated using (company_id = (select private.sales_company()));
create policy "hr reads" on public.sales for select to authenticated using (company_id = (select private.hr_company()));
create policy "sales team" on public.sales for select to authenticated using (company_id = (select private.sales_company()));
create policy "hr removes" on public.sales for delete to authenticated using (company_id = (select private.hr_company()));
create policy "hr" on public.documents for all to authenticated using (company_id = (select private.hr_company())) with check (company_id = (select private.hr_company()));
create policy "own or company" on public.documents for select to authenticated using (company_id = (select private.my_company()) and (person_id is null or person_id = (select private.my_person())));

-- Names only. The rest of a colleague's record stays private.
create function public.sales_team() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', data ->> 'name', 'role', data ->> 'role') order by id), '[]')
  from public.people where company_id = private.sales_company() and data ->> 'department' ~* '\msales\M'
$$;
create function public.add_sale(p_day date, p_amount bigint, p_customer text, p_note text) returns bigint language plpgsql security definer set search_path = '' as $$
declare c uuid := private.sales_company(); n bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; today date := (now() at time zone 'Asia/Kolkata')::date; begin
  if c is null then raise exception 'Only the Sales team can do this.' using errcode = '42501'; end if;
  if p_day > today or p_day < (date_trunc('month', today) - interval '1 month')::date then raise exception 'Choose a day in this month or the last one.' using errcode = 'P0001'; end if;
  insert into public.sales (company_id, id, person_id, day, amount, customer, note) values (c, n, private.my_person(), p_day, p_amount, trim(p_customer), trim(coalesce(p_note, '')));
  return n;
end $$;
create function public.remove_sale(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from public.sales where company_id = private.sales_company() and person_id = private.my_person() and id = p_id;
  if not found then raise exception 'You can only remove your own sales.' using errcode = 'P0001'; end if;
end $$;
create function public.agree_document(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.documents set agreed_at = now() where company_id = private.my_company() and person_id = private.my_person() and id = p_id and ask and agreed_at is null;
  if not found then raise exception 'This document isn’t waiting for you.' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.sales_team(), public.add_sale(date, bigint, text, text), public.remove_sale(bigint), public.agree_document(bigint) from public, anon;
grant execute on function public.sales_team(), public.add_sale(date, bigint, text, text), public.remove_sale(bigint), public.agree_document(bigint) to authenticated;

-- The files themselves: a private bucket, one folder for each company. An employee can read a file only when they can read its row above.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
create function private.may_read_file(p_path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.path = p_path and d.company_id = private.my_company() and (d.person_id is null or d.person_id = private.my_person()))
$$;
revoke all on function private.may_read_file(text) from public;
grant execute on function private.may_read_file(text) to authenticated;
create policy "hrm hr adds files" on storage.objects for insert to authenticated with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select private.hr_company())::text);
create policy "hrm hr reads files" on storage.objects for select to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select private.hr_company())::text);
create policy "hrm hr removes files" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select private.hr_company())::text);
create policy "hrm own files" on storage.objects for select to authenticated using (bucket_id = 'documents' and private.may_read_file(name));
