-- Ideas: one-liners kept in buckets, like My Planner's Ideas tab. Not tasks until "Make task".
create table public.pharma_idea_groups (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  color       text not null default '#8a7f72',
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.pharma_ideas (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body        text not null,
  group_id    uuid references public.pharma_idea_groups(id) on delete set null,
  track_id    uuid references public.pharma_tracks(id) on delete set null,
  status      text not null default 'inbox' check (status in ('inbox','kept','parked','converted','dropped')),
  source      text not null default 'portal' check (source in ('portal','claude')),
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['pharma_idea_groups','pharma_ideas'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid())', t);
    execute format('create index %I_owner_idx on public.%I (owner)', t, t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;
