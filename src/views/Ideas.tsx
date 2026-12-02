import { useRef, useState } from 'react'
import { useStore } from '../store'
import type { Idea } from '../types'
import { Icon } from '../components/icons'
import { EditText, useUI } from '../components/ui'
import { SortableList, sortPatches } from '../components/Sortable'
import { Fold } from './Tasks'

// Ideas: one flat list of one-liners. Not tasks: an idea only becomes work when he taps "Make task".
const LIVE = new Set(['inbox', 'kept', 'parked'])
const bySort = (a: Idea, b: Idea) => a.sort - b.sort || b.created_at.localeCompare(a.created_at)

export function Ideas() {
  const { data, insert, updateMany } = useStore()
  const ideas = data.ideas.filter((i) => LIVE.has(i.status)).sort(bySort)
  const gone = data.ideas.filter((i) => i.status === 'dropped').sort((a, b) => b.created_at.localeCompare(a.created_at))
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)

  // New ideas go on top.
  const save = () => {
    const body = text.trim()
    if (!body) return
    insert('ideas', { body, sort: Math.min(0, ...ideas.map((i) => i.sort)) - 1 })
    setText('')
    box.current?.focus()
  }

  return (
    <div className="panel ideas-panel">
      <div className="panel-head">
        <h2>
          Ideas <span className="count">{ideas.length}</span>
        </h2>
      </div>
      <form
        className="idea-add"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <textarea
          ref={box}
          data-primary-add
          rows={1}
          placeholder="Jot an idea…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              save()
            }
          }}
        />
        <button className="btn small primary" disabled={!text.trim()}>
          Save
        </button>
      </form>

      <SortableList className="idea-list" items={ideas} id={(i) => i.id} onReorder={(next) => updateMany('ideas', sortPatches(next))}>
        {(i, grip) => <IdeaRow idea={i} grip={grip} />}
      </SortableList>
      {ideas.length === 0 && <p className="lane-empty">No ideas yet.</p>}

      {gone.length > 0 && (
        <Fold title="Let go" count={gone.length}>
          <div className="idea-list">
            {gone.map((i) => (
              <IdeaRow key={i.id} idea={i} />
            ))}
          </div>
        </Fold>
      )}
    </div>
  )
}

function IdeaRow({ idea, grip }: { idea: Idea; grip?: React.ReactNode }) {
  const { insert, update, remove } = useStore()
  const { openTask } = useUI()
  const [actions, setActions] = useState(false)
  const dropped = idea.status === 'dropped'

  const toTask = async () => {
    const created = await insert('tasks', { title: idea.body.slice(0, 140), notes: idea.body.length > 140 ? idea.body : null, track_id: idea.track_id })
    if (created) {
      update('ideas', idea.id, { status: 'converted' })
      openTask(created.id)
    }
  }

  return (
    <div className={`idea-row ${dropped ? 'dropped' : ''}`}>
      <div className="idea-line">
        {grip}
        <EditText multiline className="idea-text" value={idea.body} onSave={(body) => body.trim() && update('ideas', idea.id, { body: body.trim() })} />
        <button className="icon-btn ghost small" aria-label="Idea actions" aria-expanded={actions} onClick={() => setActions(!actions)}>
          <Icon name="more" size={16} />
        </button>
      </div>
      {actions && (
        <div className="idea-actions-row">
          {dropped ? (
            <>
              <button className="btn small" onClick={() => update('ideas', idea.id, { status: 'inbox' })}>
                Bring back
              </button>
              <button className="btn small ghost" onClick={() => confirm('Delete forever?') && remove('ideas', idea.id)}>
                <Icon name="trash" size={14} /> Delete
              </button>
            </>
          ) : (
            <>
              <button className="btn small" onClick={toTask}>
                Make task
              </button>
              <button className="btn small ghost" onClick={() => update('ideas', idea.id, { status: 'dropped' })}>
                Let go
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
