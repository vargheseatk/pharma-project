import { useState } from 'react'
import { useStore } from '../store'
import type { Question } from '../types'
import { Icon } from '../components/icons'
import { EditText, ProjectSelect, TrackTag } from '../components/ui'
import { SortableList, sortPatches } from '../components/Sortable'
import { Fold } from './Tasks'

const bySort = (a: Question, b: Question) => a.sort - b.sort || b.created_at.localeCompare(a.created_at)

// Questions: things to find out, who to ask, and the answer once known.
export function Questions() {
  const { data, insert, updateMany } = useStore()
  const [text, setText] = useState('')
  const [trackId, setTrackId] = useState<string | null>(null)
  const [who, setWho] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const open = data.questions.filter((q) => q.status === 'open').sort(bySort)
  const answered = data.questions.filter((q) => q.status === 'answered').sort((a, b) => b.created_at.localeCompare(a.created_at))

  const add = () => {
    const question = text.trim()
    if (!question) return
    insert('questions', { question, track_id: trackId, ask_who: who.trim() || null, sort: Math.min(0, ...open.map((q) => q.sort)) - 1 })
    setText('')
    setWho('')
  }
  const toggle = (id: string) => setOpenId(openId === id ? null : id)

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>
          Questions <span className="count">{open.length}</span>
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
          <input data-primary-add placeholder="What do you need to find out?" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {text.trim() && (
          <div className="add-extras">
            <ProjectSelect value={trackId} onChange={setTrackId} />
            <label className="pick">
              Ask
              <input className="boxed small" placeholder="who?" value={who} onChange={(e) => setWho(e.target.value)} />
            </label>
            <button className="btn small primary">Add</button>
          </div>
        )}
      </form>

      <SortableList className="item-list" items={open} id={(q) => q.id} onReorder={(next) => updateMany('questions', sortPatches(next))}>
        {(q, grip) => <QuestionRow q={q} grip={grip} open={openId === q.id} onToggle={() => toggle(q.id)} />}
      </SortableList>
      {open.length === 0 && <p className="lane-empty">No open questions.</p>}

      {answered.length > 0 && (
        <Fold title="Answered" count={answered.length}>
          <div className="item-list">
            {answered.map((q) => (
              <QuestionRow key={q.id} q={q} open={openId === q.id} onToggle={() => toggle(q.id)} />
            ))}
          </div>
        </Fold>
      )}
    </div>
  )
}

function QuestionRow({ q, grip, open, onToggle }: { q: Question; grip?: React.ReactNode; open: boolean; onToggle: () => void }) {
  const { data, update, remove } = useStore()
  const track = data.tracks.find((t) => t.id === q.track_id)
  const set = (patch: Partial<Question>) => update('questions', q.id, patch)
  return (
    <div className={`item ${open ? 'open' : ''} ${q.status}`}>
      <div className="item-top">
        {grip}
        <button className="item-head" aria-expanded={open} onClick={onToggle}>
          <span className="item-main">
            <span className="item-title">{q.question}</span>
            <span className="item-meta">
              {track && <TrackTag track={track} />}
              {q.ask_who && <span>ask {q.ask_who}</span>}
              {q.status === 'answered' && q.answer && <span className="item-answer">{q.answer}</span>}
            </span>
          </span>
          <Icon name="down" size={16} />
        </button>
      </div>
      {open && (
        <div className="item-body">
          <EditText multiline className="boxed" value={q.question} onSave={(question) => question.trim() && set({ question: question.trim() })} />
          <div className="add-extras">
            <ProjectSelect value={q.track_id} onChange={(track_id) => set({ track_id })} />
            <label className="pick">
              Ask
              <EditText className="boxed small" value={q.ask_who} placeholder="who?" onSave={(v) => set({ ask_who: v.trim() || null })} />
            </label>
          </div>
          <div className="field">
            <label>Answer</label>
            <EditText multiline className="boxed" value={q.answer} placeholder="What you found out" onSave={(answer) => set({ answer: answer.trim() || null, ...(answer.trim() && q.status === 'open' ? { status: 'answered' as const } : {}) })} />
          </div>
          <div className="item-actions">
            {q.status === 'open' ? (
              <button className="btn small" onClick={() => set({ status: 'answered' })}>
                <Icon name="check" size={14} /> Answered
              </button>
            ) : (
              <button className="btn small" onClick={() => set({ status: 'open' })}>
                Reopen
              </button>
            )}
            <span className="spacer" />
            <button className="icon-btn ghost small" aria-label="Delete question" onClick={() => confirm('Delete this question?') && remove('questions', q.id)}>
              <Icon name="trash" size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
