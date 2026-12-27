create table public.klaro_patient_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.klaro_patient_state enable row level security;

grant select, insert, update
on table public.klaro_patient_state
to authenticated;

create policy "Patients can read their own Klaro state"
on public.klaro_patient_state
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Patients can create their own Klaro state"
on public.klaro_patient_state
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Patients can update their own Klaro state"
on public.klaro_patient_state
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'klaro-pill-photos',
  'klaro-pill-photos',
  false,
  5242880,
  array['image/jpeg']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

grant select, insert, update, delete
on table storage.objects
to authenticated;

create policy "Patients can read their Klaro pill photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'klaro-pill-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Patients can upload their Klaro pill photos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'klaro-pill-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Patients can replace their Klaro pill photos"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'klaro-pill-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'klaro-pill-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Patients can delete their Klaro pill photos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'klaro-pill-photos'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

alter publication supabase_realtime
add table public.klaro_patient_state;