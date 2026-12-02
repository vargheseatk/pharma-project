# Pharma Project

Varghese's planner for the MPC Pharma work: errands, projects (with Priority / Later tasks), questions, problem statements.
Static React app (Vite) on GitHub Pages; data in the **same Supabase project as My Planner** (`rinthtydynzlmmvoeqpi`,
same login), in its own tables prefixed `pharma_`. Built from My Planner's code (`../My-planner`).
No AI API anywhere: Claude reads and writes it from chat via the local CLI below.

## Pushing from chat

Only push when Varghese asks. Always run `snapshot` first so you work from current state (he also edits in the app).

```bash
npm run pharma -- snapshot                                       # projects, errands, project tasks, open questions, problems
npm run pharma -- errand "Call the C-Square vendor" --due 2026-12-05
npm run pharma -- project "Stock-out portal" --purpose "..."     # slug = lowercased name with dashes
npm run pharma -- task "Map the 15 input files" --project stock-out-portal --lane now --check "a|b"
npm run pharma -- question "Which files change daily?" --project stock-out-portal --who "Sameer"
npm run pharma -- problem "Stock-outs are found too late" --project stock-out-portal --detail "..." [--status picked]
npm run pharma -- idea "Use WhatsApp for stock alerts" --bucket "Portal ideas"   # no --bucket = Unsorted
npm run pharma -- done <task id or prefix>
npm run pharma -- update questions <id> '{"answer":"...","status":"answered"}'
npm run pharma -- insert problems '{"project":"stock-out-portal","title":"..."}'
```

- Tables (CLI names → DB): tracks, tasks, questions, problems, ideas, idea_groups → `pharma_<name>`. In JSON, `"project": "<slug>"` becomes `track_id`.
- Projects are `tracks` in code. Tasks with no project are errands. Task lanes: `now` (Priority; top = next step) or `later`.
- Questions: `question`, `ask_who`, `answer`, status open | answered | dropped.
- Problems: `title`, `detail`, status backlog | picked (solving now) | solved | parked.
- Ideas: one-liners in buckets (`idea_groups`), `group_id` null = Unsorted; live statuses inbox/kept/parked, `dropped` = Let go.
- Lower `sort` shows first; the CLI puts new questions, problems and errands on top.
- After writing, tell him in plain words what changed. The app updates live.

## Data model

`supabase/migrations/*.sql` is the source of truth. Every row has `owner`; RLS restricts access to `owner = auth.uid()`.
`pharma_tasks` reuses My Planner's `tasks_done_at()` trigger function.

## Things that must not clash with My Planner

Both sites live on `vargheseatk.github.io`, so they share browser storage:
- localStorage keys are `pharma.*` (My Planner uses `planner.*`); the Supabase login token is shared on purpose.
- The service worker's caches are `pharma-v<N>` and it only ever deletes caches starting with `pharma-`.
- The manifest `id` is `/pharma-project/`. Chrome resolves `id` against the site root, so `./` would make it the
  same installed app as My Planner (whose id `./` resolves to `/`). Never change either id: installs would break.

## Secrets

- `src/config.ts`: URL + **publishable** key, public by design. `.env` (gitignored, copied from My Planner): secret key + DB URL.
  Never commit, print or paste these.

## Dev

- `npm run dev` (launch config `pharma`, port 5182), `npm run build` to type-check and build.
- Migrations: `npm run migrate -- supabase/migrations/000N_name.sql`.
- Local-first (`src/store.tsx`): opens from a saved copy, writes go through an outbox. New columns with defaults need a
  matching entry in `DEFAULTS`; new tables go in `TABLES`.
- Deploys: GitHub Actions publishes to Pages on push to `main`. Build and verify locally, commit locally,
  push only when Varghese says so.
