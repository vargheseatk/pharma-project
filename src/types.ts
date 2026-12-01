export type TrackStatus = 'active' | 'paused' | 'done'
export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'done' | 'dropped'
export type Lane = 'now' | 'later'
export type QuestionStatus = 'open' | 'answered' | 'dropped'
export type ProblemStatus = 'backlog' | 'picked' | 'solved' | 'parked'

// A project. Called a track in code to match My Planner.
export interface Track {
  id: string
  slug: string
  name: string
  color: string
  status: TrackStatus
  purpose: string | null
  notes: string | null
  sort: number
}

export interface CheckItem {
  text: string
  done: boolean
}

export interface Task {
  id: string
  track_id: string | null
  title: string
  notes: string | null
  status: TaskStatus
  waiting_on: string | null
  start_on: string | null
  due_on: string | null
  priority: number
  lane: Lane
  checklist: CheckItem[]
  done_at: string | null
  sort: number
  created_at: string
}

export interface Question {
  id: string
  track_id: string | null
  question: string
  ask_who: string | null
  answer: string | null
  status: QuestionStatus
  sort: number
  created_at: string
}

export interface Problem {
  id: string
  track_id: string | null
  title: string
  detail: string | null
  status: ProblemStatus
  sort: number
  created_at: string
}

export interface Data {
  tracks: Track[]
  tasks: Task[]
  questions: Question[]
  problems: Problem[]
}

export type TableName = keyof Data
