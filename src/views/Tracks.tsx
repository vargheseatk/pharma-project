import { useState } from 'react'
import { goTrack } from '../nav'
import { useStore } from '../store'
import type { Track, TrackStatus } from '../types'
import { Icon } from '../components/icons'
import { EditText, Segmented } from '../components/ui'

const STATUS: { value: TrackStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'done', label: 'Done' },
]
export const COLORS = ['#2f8a8a', '#2f6fa3', '#6b4fa0', '#3f7d4e', '#b4532a', '#8a6d1f', '#a33f6b', '#5a5a5a']
export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Everything about a project except its tasks: shown in the details sheet.
export function TrackDetails({ track }: { track: Track }) {
  const { data, update, remove } = useStore()
  const questions = data.questions.filter((q) => q.track_id === track.id && q.status === 'open')
  const problems = data.problems.filter((p) => p.track_id === track.id && (p.status === 'picked' || p.status === 'backlog'))
  const set = (patch: Partial<Track>) => update('tracks', track.id, patch)

  return (
    <div className="detail" style={{ '--c': track.color } as React.CSSProperties}>
      <div className="track-hero">
        <label className="swatch" title="Change colour">
          <input type="color" value={track.color} onChange={(e) => set({ color: e.target.value })} aria-label="Project colour" />
        </label>
        <EditText className="detail-title" value={track.name} onSave={(name) => name.trim() && set({ name: name.trim() })} />
      </div>
      <div className="field">
        <label>Status</label>
        <Segmented small value={track.status} options={STATUS} onChange={(status) => set({ status })} />
      </div>
      <div className="field">
        <label>Purpose</label>
        <EditText multiline className="boxed" value={track.purpose} placeholder="What is this project for?" onSave={(purpose) => set({ purpose: purpose || null })} />
      </div>
      <div className="field">
        <label>Notes</label>
        <EditText multiline className="boxed notes" value={track.notes} placeholder="Context, people, links" onSave={(notes) => set({ notes: notes || null })} />
      </div>
      {questions.length > 0 && (
        <div className="field">
          <label>Open questions</label>
          <ul className="plain-list">
            {questions.map((q) => (
              <li key={q.id}>{q.question}</li>
            ))}
          </ul>
        </div>
      )}
      {problems.length > 0 && (
        <div className="field">
          <label>Problems</label>
          <ul className="plain-list">
            {problems.map((p) => (
              <li key={p.id}>
                {p.title} {p.status === 'picked' && <span className="pill doing">Picked</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="detail-foot">
        <span className="spacer" />
        <button className="btn ghost danger" onClick={() => confirm(`Delete ${track.name}? Its tasks become errands; questions and problems stay.`) && (remove('tracks', track.id), goTrack(null))}>
          <Icon name="trash" size={16} /> Delete project
        </button>
      </div>
    </div>
  )
}

export function NewTrack({ onDone }: { onDone: () => void }) {
  const { data, insert } = useStore()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[data.tracks.length % COLORS.length])
  return (
    <form
      className="detail"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        const t = await insert('tracks', { name: name.trim(), slug: slugify(name), color, sort: data.tracks.length })
        if (t) {
          onDone()
          goTrack(t.id)
        }
      }}
    >
      <div className="field">
        <label>Name</label>
        <input className="boxed" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Stock-out portal" />
      </div>
      <div className="field">
        <label>Colour</label>
        <div className="chips">
          {COLORS.map((c) => (
            <button key={c} type="button" className={`color-dot ${c === color ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <button className="btn primary wide" disabled={!name.trim()}>
        Create project
      </button>
    </form>
  )
}
