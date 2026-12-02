// Hash routes: #  (board), #t/<project id>, #v/<panel>, #settings.
// Anything else (e.g. an auth callback) falls back to the board.
export type Page = 'settings'
export type Panel = 'errands' | 'tasks' | 'questions' | 'problems' | 'ideas'
export type Route = { page: 'board'; trackId: string | null; panel?: Panel } | { page: Page }

const PANELS: Panel[] = ['errands', 'tasks', 'questions', 'problems', 'ideas']

export function readHash(): Route {
  const [a, b] = location.hash.slice(1).split('/')
  if (a === 't' && b) return { page: 'board', trackId: b }
  if (a === 'v' && PANELS.includes(b as Panel)) return { page: 'board', trackId: null, panel: b as Panel }
  if (a === 'settings') return { page: 'settings' }
  return { page: 'board', trackId: null }
}

// Back button: opening something (a project, settings) adds a step to the phone's history;
// going back out and switching tabs replace the current step, so back always ends up leaving the app.
const push = (hash: string) => {
  location.hash = hash
  history.replaceState({ inApp: true }, '')
}
const replace = (hash: string) => location.replace(`#${hash}`)

export const goTrack = (id: string | null) => (id ? push(`t/${id}`) : replace(''))
export const goPanel = (panel: Panel) => replace(`v/${panel}`)
export const goPage = (page: Page) => push(page)
