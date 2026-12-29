import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Closest } from '@/lib/timetable/flow'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import ClosestTimetable, { type ClosestTimetableProps } from './ClosestTimetable'
import { TEMPLATE_COPY } from './copy'
import NothingFits, { type NothingFitsProps } from './NothingFits'

// The closest week when nothing fits: to look at only. It is never saved, never counted and never
// a run, so it has no swap, save, download, print, share or "Use this" on it.

const closest = (extra: Partial<Closest> = {}): Closest => ({
  sessions: mapleSessions(),
  unplaced: [
    { activityId: 'math', groupId: 'g5', count: 2, text: '2 Math lessons for Grade 5' },
    { activityId: 'pe', groupId: 'g5', count: 1, text: '1 PE lesson for Grade 5' },
  ],
  placedCount: 3,
  unplacedCount: 3,
  best: true,
  ...extra,
})

const render = (props: Partial<ClosestTimetableProps> = {}) =>
  renderToStaticMarkup(createElement(ClosestTimetable, { closest: closest(), setup: mapleSetup(), copy: TEMPLATE_COPY.school, ...props }))

const nothingFits = (props: Partial<NothingFitsProps> = {}) =>
  renderToStaticMarkup(createElement(NothingFits, {
    setup: mapleSetup(),
    copy: TEMPLATE_COPY.school,
    mode: 'public',
    explanation: { causes: [{ text: 'Math needs more periods than Test Teacher has.' }], fixes: [] },
    onUseFix: () => {},
    onSayDifferently: () => {},
    closest: createElement(ClosestTimetable, { closest: closest(), setup: mapleSetup(), copy: TEMPLATE_COPY.school }),
    ...props,
  }))

const toggle = (html: string) => /<button[^>]*aria-expanded[^>]*>[^<]*<\/button>/.exec(html)?.[0] ?? ''
const decoded = (html: string) => html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

beforeEach(() => useTimetableGeneratorStore.getState().reset())

describe('ClosestTimetable', () => {
  it('starts as a link that says how close it got, a button with aria-expanded', () => {
    const html = render()
    const button = toggle(html)
    expect(button).toContain('type="button"')
    expect(button).toContain('aria-expanded="false"')
    expect(button).toContain('See the closest timetable: everything placed except 3 lessons.')
    // Shut: no grid and no list yet.
    expect(html).not.toContain('Left out')
    expect(html).not.toContain('Test Teacher')
  })

  it('says the best we found when it is not proved the closest, and lesson for one', () => {
    expect(render({ closest: closest({ best: false }) })).toContain('See the best timetable we found: everything placed except 3 lessons.')
    expect(render({ closest: closest({ unplacedCount: 1 }) })).toContain('See the closest timetable: everything placed except 1 lesson.')
  })

  it("uses the template's word for a lesson", () => {
    const event = { ...mapleSetup(), template: 'event' as const }
    expect(render({ setup: event, copy: TEMPLATE_COPY.event })).toContain('See the closest schedule: everything placed except 3 sessions.')
    const league = { ...mapleSetup(), template: 'league' as const }
    expect(render({ setup: league, copy: TEMPLATE_COPY.league, closest: closest({ best: false, unplacedCount: 2 }) }))
      .toContain('See the best schedule we found: everything placed except 2 games.')
  })

  it('opens in place: the week by class, teacher or room, with what was left out under it and Hide', () => {
    const html = decoded(render({ defaultOpen: true }))
    const button = toggle(html)
    expect(button).toContain('aria-expanded="true"')
    const controls = /aria-controls="([^"]+)"/.exec(button)?.[1]
    expect(controls).toBeTruthy()
    expect(html).toContain(`id="${controls}"`)
    // The same views as the timetable screen, in the template's words.
    for (const label of ['Classes', 'Teachers', 'Rooms']) expect(html).toContain(`>${label}</button>`)
    expect(html).toContain('Grade 4')
    expect(html).toContain('Math')
    expect(html).toContain('Test Teacher')
    // Under the grid: "Left out", then each of the backend's own lines.
    const grid = html.indexOf('Math')
    const heading = html.indexOf('>Left out<')
    expect(heading).toBeGreaterThan(grid)
    expect(html.indexOf('2 Math lessons for Grade 5')).toBeGreaterThan(heading)
    expect(html.indexOf('1 PE lesson for Grade 5')).toBeGreaterThan(heading)
    expect(html).toMatch(/<button[^>]*>Hide<\/button>/)
  })

  it('is to look at only: nothing to swap, save, download, print, share or use', () => {
    const html = decoded(render({ defaultOpen: true }))
    // The lessons are not buttons, can't be dragged and can't be picked.
    expect(html).not.toContain('role="button"')
    expect(html).not.toContain('draggable')
    expect(html).toContain('aria-label="Math, Monday 8:30, Test Teacher" role="group"')
    for (const word of ['Swap', 'swap', 'Save', 'Download', 'Excel', 'PDF', 'Print', 'Share', 'Copy link', 'Use this', 'Lock what I moved', 'Undo', 'Redo']) {
      expect(html, word).not.toContain(word)
    }
  })

  it('never reaches the store: no run, no option, no lessons, no view', () => {
    const before = useTimetableGeneratorStore.getState()
    render({ defaultOpen: true })
    nothingFits()
    const after = useTimetableGeneratorStore.getState()
    expect(after.runs).toEqual([])
    expect(after.sessions).toEqual([])
    expect(after.selectedOption).toBe(0)
    expect(after.view).toBe(before.view)
    expect(after.pick).toBe(before.pick)
    expect(after.undoStack).toEqual([])
  })
})

describe('NothingFits with the closest timetable', () => {
  it('shows it on the free page, with the causes', () => {
    const html = nothingFits()
    expect(html).toContain('See the closest timetable: everything placed except 3 lessons.')
  })

  it('never shows it inside SchoolMule', () => {
    const html = nothingFits({ mode: 'app' })
    expect(html).not.toContain('See the closest')
    expect(html).not.toContain('everything placed except')
    // The rest of Nothing fits is still there.
    expect(html).toContain('Math needs more periods than Test Teacher has.')
  })

  it('shows nothing when there is no closest timetable', () => {
    expect(nothingFits({ closest: undefined })).not.toContain('everything placed except')
  })
})
