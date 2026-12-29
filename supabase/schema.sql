-- The database behind accounts (see web/sync.js). It has been run on the live project; run it once on a new one.

-- What each player has done, one row for each kind of data. The page merges devices; `rev` goes up with every save,
-- so that a device can tell when another one saved in between.
create table public.progress (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('progress', 'games')),
  data       jsonb not null check (octet_length(data::text) <= 1000000),
  rev        bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;
create policy "players read their own" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "players add their own" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "players change their own" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Free projects are paused when nothing happens for a week. .github/workflows/keepalive.yml calls ping() to prevent that.
-- It can only set the time in this one row, so the public key is enough.
create table public.keepalive (
  id        smallint primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now()
);
insert into public.keepalive default values;
alter table public.keepalive enable row level security;
revoke all on public.keepalive from anon, authenticated;
create function public.ping() returns timestamptz language sql security definer set search_path = '' as
  $$ update public.keepalive set pinged_at = now() where id = 1 returning pinged_at $$;
revoke all on function public.ping() from public, anon, authenticated;
grant execute on function public.ping() to anon;

-- Players can delete their account. Their progress goes with it.
create function public.delete_account() returns void language sql security definer set search_path = '' as
  $$ delete from auth.users where id = (select auth.uid()) $$;
revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
