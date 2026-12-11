-- My Desk database. Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again.

-- 1. Your data: one row per section (tasks, cards, premiums, ...), per account.
create table if not exists public.docs (
  owner      uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  path       text   not null,
  v          jsonb,
  at         bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner, path)
);
alter table public.docs enable row level security;
drop policy if exists "docs: read own"   on public.docs;
drop policy if exists "docs: add own"    on public.docs;
drop policy if exists "docs: change own" on public.docs;
drop policy if exists "docs: delete own" on public.docs;
create policy "docs: read own"   on public.docs for select using (owner = auth.uid());
create policy "docs: add own"    on public.docs for insert with check (owner = auth.uid());
create policy "docs: change own" on public.docs for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy "docs: delete own" on public.docs for delete using (owner = auth.uid());

create or replace function public.docs_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before update on public.docs for each row execute function public.docs_touch();

-- Live updates between your devices.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;

-- 2. Devices that receive notifications.
create table if not exists public.push_subs (
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint   text not null,
  sub        jsonb not null,
  tz         text not null default 'Asia/Kolkata',
  ua         text,
  created_at timestamptz not null default now(),
  primary key (owner, endpoint)
);
alter table public.push_subs enable row level security;
drop policy if exists "push: read own"   on public.push_subs;
drop policy if exists "push: add own"    on public.push_subs;
drop policy if exists "push: change own" on public.push_subs;
drop policy if exists "push: delete own" on public.push_subs;
create policy "push: read own"   on public.push_subs for select using (owner = auth.uid());
create policy "push: add own"    on public.push_subs for insert with check (owner = auth.uid());
create policy "push: change own" on public.push_subs for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy "push: delete own" on public.push_subs for delete using (owner = auth.uid());

-- 3. Which reminders were already sent today (used only by the reminder function).
create table if not exists public.push_log (
  owner uuid not null references auth.users(id) on delete cascade,
  kind  text not null,
  day   date not null,
  primary key (owner, kind, day)
);
alter table public.push_log enable row level security;   -- no policies: only the server can use it
