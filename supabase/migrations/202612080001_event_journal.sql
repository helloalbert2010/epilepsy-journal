create table public.journal_events (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('seizure', 'suspected_seizure', 'discomfort', 'unknown')),
  occurrence_date date,
  occurrence_local timestamp,
  occurrence_timezone text,
  duration_seconds integer check (duration_seconds >= 0),
  title text not null,
  summary text not null default '',
  raw_text text,
  observations jsonb not null default '{}',
  follow_up_answers jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (id, patient_id)
);

create index journal_events_patient_date_idx
  on public.journal_events (patient_id, occurrence_date desc);

create table public.journal_readers (
  patient_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  reader_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (patient_id, reader_id)
);

create index journal_readers_reader_idx on public.journal_readers (reader_id);

create table public.journal_attachments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  patient_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  object_name text not null check (split_part(object_name, '/', 1) = patient_id::text),
  visual_description text,
  created_at timestamptz not null default now(),
  unique (object_name),
  foreign key (event_id, patient_id) references public.journal_events (id, patient_id) on delete cascade
);

create index journal_attachments_event_idx on public.journal_attachments (event_id);

alter table public.journal_events enable row level security;
alter table public.journal_readers enable row level security;
alter table public.journal_attachments enable row level security;

grant select, insert, update, delete on public.journal_events, public.journal_attachments, public.journal_readers to authenticated;
revoke all on public.journal_events, public.journal_attachments, public.journal_readers from anon;

create policy "patients manage their own events" on public.journal_events
  for all to authenticated using (patient_id = (select auth.uid()))
  with check (patient_id = (select auth.uid()));
create policy "patients manage their own reader grants" on public.journal_readers
  for all to authenticated using (patient_id = (select auth.uid()))
  with check (patient_id = (select auth.uid()));
create policy "readers see their own grants" on public.journal_readers
  for select to authenticated using (reader_id = (select auth.uid()));
create policy "authorized readers see patient events" on public.journal_events
  for select to authenticated using (exists (
    select 1 from public.journal_readers as access
    where access.patient_id = journal_events.patient_id and access.reader_id = (select auth.uid())
  ));
create policy "patients manage their own attachments" on public.journal_attachments
  for all to authenticated using (patient_id = (select auth.uid()))
  with check (patient_id = (select auth.uid()));
create policy "authorized readers see attachment metadata" on public.journal_attachments
  for select to authenticated using (exists (
    select 1 from public.journal_readers as access
    where access.patient_id = journal_attachments.patient_id and access.reader_id = (select auth.uid())
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-attachments', 'journal-attachments', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']);

create policy "patients manage their own image objects" on storage.objects
  for all to authenticated
  using (bucket_id = 'journal-attachments' and split_part(name, '/', 1) = (select auth.uid())::text)
  with check (bucket_id = 'journal-attachments' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "authorized readers see shared image objects" on storage.objects
  for select to authenticated using (
    bucket_id = 'journal-attachments' and exists (
      select 1 from public.journal_attachments as attachment where attachment.object_name = objects.name
    )
  );
