import { useState } from 'react'
import { useStore } from '../store'
import type { Problem, ProblemStatus } from '../types'
import { Icon } from '../components/icons'
import { EditText, ProjectSelect, Segmented, TrackTag } from '../components/ui'
import { SortableList, sortPatches } from '../components/Sortable'
import { Fold } from './Tasks'

const STATUS: { value: ProblemStatus; label: string }[] = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'picked', label: 'Picked' },
  { value: 'solved', label: 'Solved' },
  { value: 'parked', label: 'Parked' },
]
const bySort = (a: Problem, b: Problem) => a.sort - b.sort || b.created_at.localeCompare(a.created_at)

// Problem statements: problems worth solving. Picked ones are being solved now; the backlog waits.
export function Problems() {
  const { data, insert, updateMany } = useStore()
  const [text, setText] = useState('')
  const [trackId, setTrackId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const of = (s: ProblemStatus) => data.problems.filter((p) => p.status === s).sort(bySort)
  const picked = of('picked')
  const backlog = of('backlog')
  const solved = of('solved')
  const parked = of('parked')
  const toggle = (id: string) => setOpenId(openId === id ? null : id)
  const reorder = (next: Problem[]) => updateMany('problems', sortPatches(next))
  const row = (p: Problem, grip?: React.ReactNode) => <ProblemRow p={p} grip={grip} open={openId === p.id} onToggle={() => toggle(p.id)} />

  const add = () => {
    const title = text.trim()
    if (!title) return
    insert('problems', { title, track_id: trackId, sort: Math.min(0, ...backlog.map((p) => p.sort)) - 1 })
    setText('')
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>
          Problems <span className="count">{picked.length + backlog.length}</span>
        </h2>
      </div>
      <form
        className="errand-add"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <div className="errand-input">
          <Icon name="plus" size={16} />
          <input data-primary-add placeholder="A problem worth solving…" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {text.trim() && (
          <div className="add-extras">
            <ProjectSelect value={trackId} onChange={setTrackId} />
            <button className="btn small primary">Add to backlog</button>
          </div>
        )}
      </form>

      <section className="errand-group">
        <h3 className="mini-head">Picked: solving now</h3>
        <SortableList className="item-list" items={picked} id={(p) => p.id} onReorder={reorder}>
          {(p, grip) => row(p, grip)}
        </SortableList>
        {picked.length === 0 && <p className="lane-empty">Nothing picked yet. Pick one from the backlog.</p>}
      </section>

      <section className="errand-group">
        <h3 className="mini-head">Backlog</h3>
        <SortableList className="item-list" items={backlog} id={(p) => p.id} onReorder={reorder}>
          {(p, grip) => row(p, grip)}
        </SortableList>
        {backlog.length === 0 && <p className="lane-empty">Empty. Add a problem above.</p>}
      </section>

      {solved.length > 0 && (
        <Fold title="Solved" count={solved.length}>
          <div className="item-list">{solved.map((p) => <div key={p.id}>{row(p)}</div>)}</div>
        </Fold>
      )}
      {parked.length > 0 && (
        <Fold title="Parked" count={parked.length}>
          <div className="item-list">{parked.map((p) => <div key={p.id}>{row(p)}</div>)}</div>
        </Fold>
      )}
    </div>
  )
}

function ProblemRow({ p, grip, open, onToggle }: { p: Problem; grip?: React.ReactNode; open: boolean; onToggle: () => void }) {
  const { data, update, remove } = useStore()
  const track = data.tracks.find((t) => t.id === p.track_id)
  const set = (patch: Partial<Problem>) => update('problems', p.id, patch)
  return (
    <div className={`item ${open ? 'open' : ''} ${p.status}`}>
      <div className="item-top">
        {grip}
        <button className="item-head" aria-expanded={open} onClick={onToggle}>
          <span className="item-main">
            <span className="item-title">{p.title}</span>
            {(track || p.detail) && (
              <span className="item-meta">
                {track && <TrackTag track={track} />}
                {p.detail && <span className="item-answer">{p.detail}</span>}
              </span>
            )}
          </span>
          <Icon name="down" size={16} />
        </button>
        {p.status === 'backlog' && (
          <button className="btn small pick-up" onClick={() => set({ status: 'picked' })}>
            Pick up
          </button>
        )}
      </div>
      {open && (
        <div className="item-body">
          <EditText multiline className="boxed" value={p.title} onSave={(title) => title.trim() && set({ title: title.trim() })} />
          <div className="field">
            <label>Details</label>
            <EditText multiline className="boxed" value={p.detail} placeholder="What's wrong, who it hurts, what we know" onSave={(detail) => set({ detail: detail.trim() || null })} />
          </div>
          <ProjectSelect value={p.track_id} onChange={(track_id) => set({ track_id })} />
          <div className="item-actions">
            <Segmented small value={p.status} options={STATUS} onChange={(status) => set({ status })} />
            <span className="spacer" />
            <button className="icon-btn ghost small" aria-label="Delete problem" onClick={() => confirm('Delete this problem?') && remove('problems', p.id)}>
              <Icon name="trash" size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
