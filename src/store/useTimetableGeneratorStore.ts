import { create } from 'zustand'
import { applyPatch as applySetupPatch } from '@/lib/timetable/patch'
import { swapSessions } from '@/lib/timetable/sessions'
import type {
  ReadResult, SetupPatch, TimetableSession, TimetableSetup, TimetableViewKind,
} from '@/lib/timetable/types'

export interface TimetableRun {
  id: string
  options: { index: number; scheduleId: string; title: string; sessions: TimetableSession[]; [key: string]: unknown }[]
}

/** What Undo brings back: the lessons and the setup as they were. */
interface Snapshot {
  sessions: TimetableSession[]
  setup: TimetableSetup | null
}

const UNDO_LIMIT = 50

interface TimetableGeneratorState {
  /** 'public' is the free page; 'app' is inside the Schedule Planner. */
  mode: 'public' | 'app'
  setup: TimetableSetup | null
  readResult: ReadResult | null
  /** Question id → index of the option the person chose. */
  answers: Record<string, number>
  runs: TimetableRun[]
  selectedOption: number
  view: TimetableViewKind
  /** The class, teacher, room or day being looked at. */
  pick: string | null
  sessions: TimetableSession[]
  undoStack: Snapshot[]

  setMode: (mode: 'public' | 'app') => void
  setSetup: (setup: TimetableSetup | null) => void
  loadReadResult: (result: ReadResult) => void
  /** Records the choice and applies that option's patch to the setup. */
  answer: (questionId: string, optionIndex: number) => void
  applyPatch: (patch: SetupPatch) => void
  addRun: (run: TimetableRun) => void
  selectOption: (index: number) => void
  loadSessions: (sessions: TimetableSession[]) => void
  swap: (aKey: string, bKey: string) => void
  undo: () => void
  setView: (view: TimetableViewKind, pick?: string | null) => void
  reset: () => void
}

const initialState = {
  mode: 'public' as 'public' | 'app',
  setup: null as TimetableSetup | null,
  readResult: null as ReadResult | null,
  answers: {} as Record<string, number>,
  runs: [] as TimetableRun[],
  selectedOption: 0,
  view: 'class' as TimetableViewKind,
  pick: null as string | null,
  sessions: [] as TimetableSession[],
  undoStack: [] as Snapshot[],
}

const pushed = (stack: Snapshot[], snap: Snapshot) => [...stack, snap].slice(-UNDO_LIMIT)

export const useTimetableGeneratorStore = create<TimetableGeneratorState>((set, get) => ({
  ...initialState,

  setMode: (mode) => set({ mode }),
  setSetup: (setup) => set({ setup }),

  loadReadResult: (result) => set({ readResult: result, setup: result.setup, answers: {}, undoStack: [] }),

  answer: (questionId, optionIndex) => {
    const { readResult } = get()
    const option = readResult?.questions.find((q) => q.id === questionId)?.options[optionIndex]
    if (!option) return
    set((s) => ({ answers: { ...s.answers, [questionId]: optionIndex } }))
    get().applyPatch(option.patch)
  },

  applyPatch: (patch) => {
    const { setup, sessions, undoStack } = get()
    if (!setup) return
    const next = applySetupPatch(setup, patch)
    set({ setup: next, undoStack: pushed(undoStack, { sessions, setup }) })
  },

  addRun: (run) => {
    set((s) => ({ runs: [...s.runs, run], selectedOption: 0, sessions: run.options[0]?.sessions ?? [], undoStack: [] }))
  },

  selectOption: (index) => {
    const run = get().runs.at(-1)
    const option = run?.options.find((o) => o.index === index)
    if (!option) return
    set({ selectedOption: index, sessions: option.sessions, undoStack: [] })
  },

  loadSessions: (sessions) => set({ sessions, undoStack: [] }),

  swap: (aKey, bKey) => {
    const { sessions, setup, undoStack } = get()
    set({ sessions: swapSessions(sessions, aKey, bKey), undoStack: pushed(undoStack, { sessions, setup }) })
  },

  undo: () => {
    const { undoStack } = get()
    const snap = undoStack.at(-1)
    if (!snap) return
    set({ sessions: snap.sessions, setup: snap.setup, undoStack: undoStack.slice(0, -1) })
  },

  setView: (view, pick = null) => set({ view, pick }),

  reset: () => set({ ...initialState, answers: {}, runs: [], undoStack: [], sessions: [] }),
}))
