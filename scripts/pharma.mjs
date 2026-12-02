// Local CLI Claude uses to read and write Pharma Project. Uses the secret key from .env,
// which bypasses RLS, so every write sets owner explicitly.
//
//   npm run pharma -- snapshot                                 open errands, projects + tasks, questions, problems
//   npm run pharma -- errand "text" [--due 2026-12-05]
//   npm run pharma -- task "title" --project slug [--lane now|later] [--due ...] [--check "a|b"] [--notes "..."]
//   npm run pharma -- question "text" [--project slug] [--who "Sameer"]
//   npm run pharma -- problem "title" [--project slug] [--detail "..."] [--status backlog|picked]
//   npm run pharma -- project "Name" [--purpose "..."]
//   npm run pharma -- idea "text" [--bucket "Bucket name"]   (bucket created if new; none = Unsorted)
//   npm run pharma -- done <task id or prefix>
//   npm run pharma -- insert <table> <json | @file.json>       tables: tracks, tasks, questions, problems
//   npm run pharma -- update <table> <id> <json | @file.json>
//   npm run pharma -- delete <table> <id>
//
// In JSON, "project": "<slug>" is translated to track_id. Table names get the pharma_ prefix here.
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const TABLES = ['tracks', 'tasks', 'questions', 'problems', 'ideas', 'idea_groups']
const db_ = (t) => `pharma_${t}`

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) fail('SUPABASE_URL / SUPABASE_SECRET_KEY missing from .env')
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

function fail(msg) {
  console.error(msg)
  process.exit(1)
}

function parseArgs(argv) {
  const pos = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i] ?? true
    else pos.push(argv[i])
  }
  return { pos, flags }
}

const readJson = (arg) => JSON.parse(arg?.startsWith('@') ? readFileSync(arg.slice(1), 'utf8') : arg ?? fail('missing JSON'))

function check(res) {
  if (res.error) fail(res.error.message)
  return res.data
}

let ownerId
async function owner() {
  if (ownerId) return ownerId
  if (process.env.PLANNER_OWNER_ID) return (ownerId = process.env.PLANNER_OWNER_ID)
  const { data, error } = await db.auth.admin.listUsers({ perPage: 2 })
  if (error) fail(error.message)
  if (data.users.length !== 1) fail(`expected exactly 1 user, found ${data.users.length}; set PLANNER_OWNER_ID in .env`)
  return (ownerId = data.users[0].id)
}

let projectMap
async function projectId(slug) {
  if (!projectMap) {
    const rows = check(await db.from(db_('tracks')).select('id, slug').eq('owner', await owner()))
    projectMap = Object.fromEntries(rows.map((r) => [r.slug, r.id]))
  }
  if (!(slug in projectMap)) fail(`unknown project "${slug}". Known: ${Object.keys(projectMap).join(', ') || '(none yet)'}`)
  return projectMap[slug]
}

// Translate { project: slug } to { track_id } and stamp owner.
async function prepare(row, { stampOwner = true } = {}) {
  const out = { ...row }
  if ('project' in out) {
    out.track_id = out.project ? await projectId(out.project) : null
    delete out.project
  }
  if (stampOwner) out.owner = await owner()
  return out
}

function table(name) {
  if (!TABLES.includes(name)) fail(`unknown table "${name}". Tables: ${TABLES.join(', ')}`)
  return db_(name)
}

async function resolveId(tbl, idOrPrefix) {
  if (/^[0-9a-f-]{36}$/i.test(idOrPrefix)) return idOrPrefix
  const rows = check(await db.from(tbl).select('id').eq('owner', await owner()))
  const hits = rows.filter((r) => r.id.startsWith(idOrPrefix))
  if (hits.length !== 1) fail(`id prefix "${idOrPrefix}" matched ${hits.length} rows in ${tbl}`)
  return hits[0].id
}

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const today = () => new Date().toLocaleDateString('en-CA')
// New rows go on top of their list.
const top = async (tbl, filter = {}) => {
  let q = db.from(tbl).select('sort').eq('owner', await owner()).order('sort').limit(1)
  for (const [k, v] of Object.entries(filter)) q = v === null ? q.is(k, null) : q.eq(k, v)
  const rows = check(await q)
  return Math.min(0, rows[0]?.sort ?? 0) - 1
}
async function add(t, row) {
  const out = check(await db.from(db_(t)).insert(await prepare(row)).select('id').single())
  console.log(`${t} ${out.id}`)
}

const commands = {
  async snapshot() {
    const o = await owner()
    const q = (t) => db.from(db_(t)).select('*').eq('owner', o)
    const [tracks, tasks, questions, problems, ideas, groups] = await Promise.all([
      q('tracks').order('sort'),
      q('tasks').in('status', ['todo', 'doing', 'waiting']).order('sort'),
      q('questions').eq('status', 'open').order('sort'),
      q('problems').in('status', ['backlog', 'picked']).order('sort'),
      q('ideas').in('status', ['inbox', 'kept', 'parked']).order('sort'),
      q('idea_groups').order('sort'),
    ].map(async (p) => check(await p)))
    const slug = Object.fromEntries(tracks.map((t) => [t.id, t.slug]))
    const tag = (r) => ({ ...r, owner: undefined, project: slug[r.track_id] ?? null })
    console.log(JSON.stringify({
      today: today(),
      projects: tracks.map((t) => ({ ...t, owner: undefined })),
      errands: tasks.filter((t) => !t.track_id).map(tag),
      project_tasks: tasks.filter((t) => t.track_id).map(tag),
      open_questions: questions.map(tag),
      problems: problems.map(tag),
      ideas: ideas.map((i) => ({ id: i.id, body: i.body, bucket: groups.find((g) => g.id === i.group_id)?.name ?? 'Unsorted' })),
    }, null, 2))
  },

  async errand({ pos, flags }) {
    const title = pos.join(' ') || fail('errand text required')
    await add('tasks', { title, due_on: flags.due ?? null, sort: await top(db_('tasks'), { track_id: null }) })
  },

  async task({ pos, flags }) {
    const title = pos.join(' ') || fail('task title required')
    if (!flags.project) fail('--project required (no project = use "errand")')
    await add('tasks', {
      title,
      project: flags.project,
      lane: flags.lane ?? 'now',
      due_on: flags.due ?? null,
      notes: flags.notes ?? null,
      checklist: flags.check ? String(flags.check).split('|').map((text) => ({ text: text.trim(), done: false })) : [],
    })
  },

  async question({ pos, flags }) {
    const question = pos.join(' ') || fail('question text required')
    await add('questions', { question, ask_who: flags.who ?? null, ...(flags.project ? { project: flags.project } : {}), sort: await top(db_('questions')) })
  },

  async problem({ pos, flags }) {
    const title = pos.join(' ') || fail('problem title required')
    await add('problems', { title, detail: flags.detail ?? null, status: flags.status ?? 'backlog', ...(flags.project ? { project: flags.project } : {}), sort: await top(db_('problems')) })
  },

  async idea({ pos, flags }) {
    const body = pos.join(' ') || fail('idea text required')
    let group_id = null
    if (flags.bucket) {
      const o = await owner()
      const groups = check(await db.from(db_('idea_groups')).select('id, name').eq('owner', o))
      const g = groups.find((x) => x.name.toLowerCase() === String(flags.bucket).toLowerCase())
      group_id = g ? g.id : check(await db.from(db_('idea_groups')).insert({ owner: o, name: flags.bucket, sort: groups.length }).select('id').single()).id
    }
    await add('ideas', { body, group_id, source: 'claude', sort: await top(db_('ideas'), { group_id }) })
  },

  async project({ pos, flags }) {
    const name = pos.join(' ') || fail('project name required')
    const n = check(await db.from(db_('tracks')).select('id').eq('owner', await owner())).length
    await add('tracks', { name, slug: slugify(name), purpose: flags.purpose ?? null, sort: n })
  },

  async done({ pos }) {
    const tbl = db_('tasks')
    const id = await resolveId(tbl, pos[0] ?? fail('task id required'))
    check(await db.from(tbl).update({ status: 'done' }).eq('id', id).eq('owner', await owner()))
    console.log(`done ${id}`)
  },

  async insert({ pos }) {
    const tbl = table(pos[0])
    const data = readJson(pos[1])
    const rows = await Promise.all((Array.isArray(data) ? data : [data]).map((r) => prepare(r)))
    const out = check(await db.from(tbl).insert(rows, { defaultToNull: false }).select('id'))
    console.log(`inserted ${out.length} into ${tbl}: ${out.map((r) => r.id).join(', ')}`)
  },

  async update({ pos }) {
    const tbl = table(pos[0])
    const id = await resolveId(tbl, pos[1] ?? fail('id required'))
    check(await db.from(tbl).update(await prepare(readJson(pos[2]), { stampOwner: false })).eq('id', id).eq('owner', await owner()))
    console.log(`updated ${tbl} ${id}`)
  },

  async delete({ pos }) {
    const tbl = table(pos[0])
    const id = await resolveId(tbl, pos[1] ?? fail('id required'))
    check(await db.from(tbl).delete().eq('id', id).eq('owner', await owner()))
    console.log(`deleted ${tbl} ${id}`)
  },
}

const [cmd, ...rest] = process.argv.slice(2)
if (!commands[cmd]) fail(`commands: ${Object.keys(commands).join(', ')}`)
await commands[cmd](parseArgs(rest))
