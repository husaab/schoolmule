// Changing an assessment's maximum after marks are in. The server refuses the
// first save with what would change (CONFIRM_MAX_CHANGE), the form asks the
// teacher in these words, and only a yes sends it again as 'confirmed'.
// The app copies this file.

/** The server's code when a maximum would change under marks already given. */
export const CONFIRM_MAX_CHANGE = 'CONFIRM_MAX_CHANGE'

/** How a save stands on that: ask first, or the teacher said yes. */
export type MaxChangeMode = 'ask' | 'confirmed'

export interface MaxChange {
  assessmentId: string
  name: string
  /** Inside a category a mark stops at 100%; on its own it goes past it. */
  inCategory: boolean
  oldMax: number
  newMax: number
  /** Students with a mark on it. */
  marks: number
  /** How many of those marks are above the new maximum. */
  above: number
  highest: number
}

export interface MaxChangeQuestion {
  title: string
  /** The assessment it is about, when there is one. */
  subtitle: string | null
  lines: string[]
  /** One line per assessment, when several change at once. */
  items: string[]
  tip: string
  keep: string
  go: string
  /** Marks would end up above their maximum. */
  serious: boolean
}

/** What the server sent with its refusal, or null when it isn't that one. */
export const maxChangesOf = (err: { code: string | null; data: unknown }): MaxChange[] | null => {
  if (err.code !== CONFIRM_MAX_CHANGE) return null
  const changes = (err.data as { changes?: MaxChange[] } | null)?.changes
  return Array.isArray(changes) && changes.length > 0 ? changes : null
}

const percent = (score: number, max: number) => `${Math.round((score / max) * 1000) / 10}%`

const TIP = 'To change how much it counts, change its points toward the final grade instead.'

export function maxChangeQuestion(changes: MaxChange[]): MaxChangeQuestion {
  const serious = changes.some((c) => c.above > 0)
  if (changes.length > 1) {
    return {
      title: 'Change these maximum scores?',
      subtitle: null,
      lines: ['Students already have marks on these.'],
      items: changes.map((c) => {
        const marks = `${c.marks} ${c.marks === 1 ? 'mark' : 'marks'}`
        return `${c.name}: out of ${c.oldMax} to out of ${c.newMax}. ${c.above > 0 ? `${c.above} of ${marks} would be above it (the highest is ${c.highest}).` : `${marks}, the highest is ${c.highest}.`}`
      }),
      tip: 'To change how much something counts, change its points instead.',
      keep: 'Keep as they were',
      go: 'Change anyway',
      serious,
    }
  }
  const c = changes[0]
  const have = c.marks === 1 ? `1 student already has a mark out of ${c.oldMax}: ${c.highest}.` : `${c.marks} students already have marks out of ${c.oldMax}. The highest is ${c.highest}.`
  const now = percent(c.highest, c.newMax)
  const effect =
    c.above === 0
      ? `Their marks stay the same but their grades change: ${c.highest} goes from ${percent(c.highest, c.oldMax)} to ${now}.`
      : `${c.marks === 1 ? 'That mark' : c.above === c.marks ? 'Every one of those marks' : `${c.above} of those marks`} would be above the new maximum. ${c.inCategory ? 'A mark above the maximum counts as full marks.' : `${c.highest} out of ${c.newMax} is ${now}, so totals and the class average would be too high.`}`
  return {
    title: `Change the maximum to ${c.newMax}?`,
    subtitle: c.name,
    lines: [have, effect],
    items: [],
    tip: TIP,
    keep: `Keep it out of ${c.oldMax}`,
    go: 'Change anyway',
    serious,
  }
}
