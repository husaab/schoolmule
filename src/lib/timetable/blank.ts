// "Start from a blank form": the template's days and hours, and nothing else, so every card can be
// filled in by hand. Pure: the app copies this file.

import type { ReadResult, TimetableSetup } from './types'
import { slugId } from './edits'

export interface TemplateDefaults {
  /** Lesson length in minutes. */
  minutes: number
  startMin: number
  endMin: number
  days: { label: string; iso: number }[]
}

export function blankSetup(template: TimetableSetup['template'], defaults: TemplateDefaults): TimetableSetup {
  const taken = new Set<string>()
  const days = defaults.days.map(({ label, iso }) => {
    const id = slugId(label, taken, 'day')
    taken.add(id)
    return { id, label, iso, ranges: [{ startMin: defaults.startMin, endMin: defaults.endMin }], breaks: [] }
  })
  return {
    version: 1,
    template,
    defaultMinutes: defaults.minutes,
    days,
    groups: [],
    people: [],
    places: [],
    activities: [],
    rules: [],
  }
}

/** A read with nothing in it, so the blank form opens Check like any other read. */
export function blankReadResult(template: TimetableSetup['template'], defaults: TemplateDefaults): ReadResult {
  return {
    setup: blankSetup(template, defaults),
    questions: [],
    assumptions: [],
    unhandled: [],
    quickCheck: { fits: true, items: [] },
    summary: '',
  }
}
