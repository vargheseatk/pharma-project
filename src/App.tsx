import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { StoreProvider, clearLocalData, useStore } from './store'
import { TasksPanel } from './views/Tasks'
import { Errands } from './views/Errands'
import { Questions } from './views/Questions'
import { Problems } from './views/Problems'
import { Ideas, unsortedIdeas } from './views/Ideas'
import { NewTrack, TrackDetails } from './views/Tracks'
import { Settings } from './views/Settings'
import { Login } from './views/Login'
import { Icon, type IconName } from './components/icons'
import { Menu, Sheet, UICtx, openTasks, sortedTracks } from './components/ui'
import type { Track } from './types'
import { TaskDetail } from './components/TaskDetail'
import { goPage, goPanel, goTrack, readHash, type Panel } from './nav'

const VIEWS: { panel: Panel; label: string; icon: IconName }[] = [
  { panel: 'errands', label: 'Errands', icon: 'check' },
  { panel: 'tasks', label: 'Projects', icon: 'list' },
  { panel: 'questions', label: 'Questions', icon: 'quote' },
  { panel: 'problems', label: 'Problems', icon: 'flag' },
  { panel: 'ideas', label: 'Ideas', icon: 'ideas' },
]

// A saved login on this device: open straight away instead of waiting for the network.
function hasSavedLogin() {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
  } catch {
    return false
  }
}

export function App() {
  const [session, setSession] = useState<Session | 'saved' | null | undefined>(() => (hasSavedLogin() ? 'saved' : undefined))

  useEffect(() => {
    // Offline, refreshing an old login fails with an error: keep the saved login rather than showing sign-in.
    supabase.auth.getSession().then(({ data, error }) => setSession((s) => data.session ?? (error && s === 'saved' ? s : null)))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        clearLocalData()
        setSession(null)
      } else if (s) setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null
  if (!session) return <Login />
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}

function Shell() {
  const { data, loading, error, clearError, pending } = useStore()
  const [route, setRoute] = useState(readHash)
  const [panel, setPanel] = useState<Panel>('errands')
  const [taskId, setTaskId] = useState<string | null>(null)
  // Project sheet: a project id for its details, 'new' to create one.
  const [trackSheet, setTrackSheet] = useState<string | null>(null)

  useEffect(() => {
    const on = () => {
      setRoute(readHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const trackId = route.page === 'board' ? route.trackId : null
  const bucket = route.page === 'board' ? route.bucket : undefined

  // The URL can pick the view: a project opens Projects, #v/<panel> opens that panel.
  useEffect(() => {
    if (route.page !== 'board') return
    if (route.bucket !== undefined) setPanel('ideas')
    else if (route.trackId) setPanel('tasks')
    else if (route.panel) setPanel(route.panel)
  }, [route])

  const ui = useMemo(
    () => ({
      openTask: setTaskId,
      openTrack: (id: string | null) => setTrackSheet(id ?? 'new'),
    }),
    [],
  )
  // + adds on the page you're on: it focuses that page's own add box.
  const addHere = useCallback(() => {
    const el = document.querySelector<HTMLElement>('[data-primary-add]')
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.focus({ preventScroll: true })
  }, [])
  const closeTask = useCallback(() => setTaskId(null), [])
  const closeTrack = useCallback(() => setTrackSheet(null), [])
  const task = data.tasks.find((t) => t.id === taskId)
  const taskTrack = data.tracks.find((t) => t.id === task?.track_id)
  const sheetTrack = data.tracks.find((t) => t.id === trackSheet)
  const counts: Record<Panel, number> = {
    errands: openTasks(data.tasks).filter((t) => !t.track_id).length,
    tasks: 0,
    questions: data.questions.filter((q) => q.status === 'open').length,
    problems: data.problems.filter((p) => p.status === 'picked').length,
    ideas: unsortedIdeas(data.ideas).length,
  }
  const showPanel = (p: Panel) => {
    setPanel(p)
    if (route.page !== 'board' || route.panel || bucket !== undefined || (trackId && p !== 'tasks')) goTrack(null)
    window.scrollTo(0, 0)
  }
  const on = (p: Panel) => route.page === 'board' && panel === p

  return (
    <UICtx.Provider value={ui}>
      <div className="app">
        <header className="top">
          <button className="brand" aria-label="Home: Errands" onClick={() => goPanel('errands')}>
            <span className="brand-mark" />
          </button>
          {pending > 0 && (
            <span className="sync-pill" title="Saved on this device. It will sync when the connection is back.">
              {pending} to sync
            </span>
          )}
          <ProjectMenu current={route.page === 'board' ? trackId : undefined} onNew={() => setTrackSheet('new')} />
          <span className="spacer" />
          <div className="view-seg" role="tablist">
            {VIEWS.map((v) => (
              <button key={v.panel} role="tab" aria-selected={on(v.panel)} className={on(v.panel) ? 'on' : ''} onClick={() => showPanel(v.panel)}>
                {v.label}
                {counts[v.panel] > 0 && <span className="n">{counts[v.panel]}</span>}
              </button>
            ))}
          </div>
          <span className="spacer" />
          <button className={`icon-btn ${route.page === 'settings' ? 'on' : ''}`} aria-label="Settings" onClick={() => goPage('settings')}>
            <Icon name="settings" />
          </button>
        </header>

        <main className="main">
          {error && (
            <div className="error-bar" onClick={clearError}>
              {error} <span>Tap to dismiss</span>
            </div>
          )}
          {loading ? (
            <p className="empty">Loading…</p>
          ) : route.page === 'board' ? (
            <div className={`board show-${panel}`}>
              {panel === 'tasks' ? <TasksPanel trackId={trackId} /> : panel === 'questions' ? <Questions /> : panel === 'problems' ? <Problems /> : panel === 'ideas' ? <Ideas bucket={bucket ?? null} /> : <Errands />}
            </div>
          ) : (
            <Settings />
          )}
        </main>

        <nav className="tabbar">
          {VIEWS.map((v) => (
            <button key={v.panel} className={on(v.panel) ? 'on' : ''} onClick={() => showPanel(v.panel)}>
              <Icon name={v.icon} />
              <span>{v.label}</span>
              {counts[v.panel] > 0 && <span className="badge">{counts[v.panel]}</span>}
            </button>
          ))}
        </nav>
        <button className="fab" aria-label="Add" onClick={addHere}>
          <Icon name="plus" size={26} />
        </button>

        <Sheet
          open={!!task}
          onClose={closeTask}
          title={
            taskTrack ? (
              <button className="sheet-crumb" style={{ '--c': taskTrack.color } as React.CSSProperties} onClick={() => (closeTask(), goTrack(taskTrack.id))}>
                <span className="dot" />
                {taskTrack.name}
              </button>
            ) : (
              'Errand'
            )
          }
        >
          {task && <TaskDetail key={task.id} task={task} onClose={closeTask} />}
        </Sheet>
        <Sheet open={trackSheet !== null} onClose={closeTrack} title={trackSheet === 'new' ? 'New project' : 'Project details'}>
          {trackSheet === 'new' ? <NewTrack onDone={closeTrack} /> : sheetTrack && <TrackDetails key={sheetTrack.id} track={sheetTrack} />}
        </Sheet>
      </div>
    </UICtx.Provider>
  )
}

// Project switcher. current: project id, null = all projects, undefined = another page.
function ProjectMenu({ current, onNew }: { current: string | null | undefined; onNew: () => void }) {
  const { data } = useStore()
  const tracks = sortedTracks(data.tracks).filter((t) => t.status !== 'done')
  const open = openTasks(data.tasks)
  const sel = tracks.find((t) => t.id === current)
  const item = (t: Track, close: () => void) => {
    const n = open.filter((x) => x.track_id === t.id && x.lane === 'now').length
    return (
      <button key={t.id} role="menuitem" className={`s-${t.status} ${current === t.id ? 'on' : ''}`} style={{ '--c': t.color } as React.CSSProperties} onClick={() => (close(), goTrack(t.id))}>
        <span className="dot" />
        {t.name}
        {n > 0 && <span className="n">{n}</span>}
      </button>
    )
  }
  return (
    <Menu
      className="track-switch"
      label={
        <>
          <span className="dot" style={{ '--c': sel?.color ?? 'var(--accent)' } as React.CSSProperties} />
          <span className="ts-name">{sel ? sel.name : 'Projects'}</span>
          <Icon name="down" size={16} />
        </>
      }
    >
      {(close) => (
        <>
          <button role="menuitem" className={current === null ? 'on' : ''} onClick={() => (close(), goPanel('tasks'))}>
            <span className="dot" style={{ '--c': 'var(--accent)' } as React.CSSProperties} />
            All projects
          </button>
          {tracks.length > 0 && <div className="menu-group">{tracks.map((t) => item(t, close))}</div>}
          <div className="menu-group">
            <button role="menuitem" className="muted" onClick={() => (close(), onNew())}>
              <Icon name="plus" size={16} />
              New project
            </button>
          </div>
        </>
      )}
    </Menu>
  )
}
