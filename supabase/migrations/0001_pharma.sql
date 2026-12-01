-- Pharma Project: a separate planner in the same Supabase project as My Planner (same login).
-- Every table is prefixed pharma_ so it never touches the personal planner's tables.

-- Projects (tracks): the 2-3 things being worked on.
create table public.pharma_tracks (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug        text not null,
  name        text not null,
  color       text not null default '#2f8a8a',
  status      text not null default 'active' check (status in ('active','paused','done')),
  purpose     text,
  notes       text,
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner, slug)
);

-- Tasks: in a project (Priority / Later lanes) or, with no project, an errand.
create table public.pharma_tasks (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id    uuid references public.pharma_tracks(id) on delete set null,
  title       text not null,
  notes       text,
  status      text not null default 'todo' check (status in ('todo','doing','waiting','done','dropped')),
  waiting_on  text,
  start_on    date,
  due_on      date,
  priority    int  not null default 2 check (priority between 1 and 3),
  lane        text not null default 'later' check (lane in ('now','later')),
  checklist   jsonb not null default '[]'::jsonb,
  done_at     timestamptz,
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Questions: things to find out, who to ask, and the answer once known.
create table public.pharma_questions (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id    uuid references public.pharma_tracks(id) on delete set null,
  question    text not null,
  ask_who     text,
  answer      text,
  status      text not null default 'open' check (status in ('open','answered','dropped')),
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Problem statements: problems worth solving, picked up one at a time.
create table public.pharma_problems (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id    uuid references public.pharma_tracks(id) on delete set null,
  title       text not null,
  detail      text,              -- what's wrong, who it hurts, what we know
  status      text not null default 'backlog' check (status in ('backlog','picked','solved','parked')),
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['pharma_tracks','pharma_tasks','pharma_questions','pharma_problems'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid())', t);
    execute format('create index %I_owner_idx on public.%I (owner)', t, t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- Keep done_at in sync with status (same function My Planner's tasks use).
create trigger pharma_tasks_done_at before insert or update on public.pharma_tasks for each row execute function public.tasks_done_at();
