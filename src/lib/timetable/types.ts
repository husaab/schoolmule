// Shared shapes for the timetable generator. Pure types: the mobile app copies this file unchanged.

export type Strength = 'must' | 'prefer'

export interface SetupBreak {
  id: string
  label: string
  startMin: number
  endMin: number
  groupIds?: string[]
}

export interface SetupDay {
  id: string
  label: string
  iso: number
  ranges: { startMin: number; endMin: number }[]
  breaks: SetupBreak[]
}

export interface TimetableSetup {
  version: 1
  template: 'school' | 'camp' | 'event' | 'league'
  defaultMinutes: number
  days: SetupDay[]
  groups: { id: string; name: string }[]
  people: {
    id: string
    name: string
    role?: string
    maxPerDay?: number
    maxPerWeek?: number
    maxDaysPerWeek?: number
  }[]
  places: { id: string; name: string }[]
  activities: {
    id: string
    name: string
    groupIds: string[]
    peopleIds: string[]
    placeId?: string
    perWeek: number
    minutes?: number
    maxPerDay?: number
    parallelGroup?: string
  }[]
  rules: SetupRule[]
  pairings?: {
    mode: 'round_robin'
    groupIds: string[]
    perPair: number
    minutes: number
    placeIds: string[]
    name: string
    peopleIds: string[]
  }
}

export interface SetupRule {
  id: string
  kind: 'window' | 'availability' | 'spread' | 'consecutive' | 'load' | 'same_time' | 'order' | 'avoid_after'
  strength: Strength
  weight?: number
  target: { activityIds?: string[]; peopleIds?: string[]; groupIds?: string[]; placeIds?: string[] }
  params: Record<string, unknown>
  source: { quote: string; file?: string; page?: number } | { assumed: string }
  text: string
}

/** An RFC 6902 subset, with JSON-pointer paths into a TimetableSetup. */
export type SetupPatch = { op: 'add' | 'replace' | 'remove'; path: string; value?: unknown }[]

export interface QuickCheck {
  fits: boolean
  items: { ok: boolean; text: string }[]
}

export interface ReadResult {
  setup: TimetableSetup
  questions: {
    id: string
    text: string
    options: { label: string; patch: SetupPatch }[]
    /** What the question is about: that rule shows an "Answer" chip, these lessons a dashed outline. */
    ruleId?: string
    activityIds?: string[]
  }[]
  assumptions: { ruleId?: string; text: string }[]
  unhandled: { quote: string; reason: string }[]
  quickCheck: QuickCheck
  summary: string
}

/** One placed lesson. Same fields as the planner's ScheduleSession, so both flows key alike. */
export interface TimetableSession {
  courseId: string
  sessionIndex: number
  classGroupId: string
  courseName?: string
  day: number
  startMin: number
  endMin: number
  teacherId: string
  roomId?: string | null
  pinned?: boolean
}

export type TimetableViewKind = 'class' | 'teacher' | 'room' | 'day'

export type RibbonItem = { kind: 'lesson' | 'break'; label: string; minutes: number }
