import { createElement, isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { failureAfterBuild, normalizeBuild, type Closest } from '@/lib/timetable/flow'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import ClosestTimetable, { closestSlot, closestToggle, type ClosestTimetableProps } from './ClosestTimetable'
import { BUILD_MESSAGES, TEMPLATE_COPY } from './copy'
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

  it('shows it when the backend named no cause, and when it gave only its own words', () => {
    expect(nothingFits({ explanation: { causes: [], fixes: [] } })).toContain('See the closest timetable: everything placed except 3 lessons.')
    const words = nothingFits({ explanation: undefined, message: 'Nothing fits this week.' })
    expect(words).toContain('Nothing fits this week.')
    expect(words).toContain('See the closest timetable: everything placed except 3 lessons.')
  })
})

// What GeneratorFlow hands Nothing fits: closestSlot over the failure failureAfterBuild left.
describe('closestSlot', () => {
  const reply = (withClosest: boolean) => ({
    ok: false, reason: 'infeasible', explanation: { causes: [{ text: 'Math needs more periods.' }], fixes: [] },
    ...(withClosest ? { closest: closest() } : {}),
  })
  const ctx = (mode: 'public' | 'app') => ({ mode, undoable: false, base: mapleSetup() })
  const slot = (failure: ReturnType<typeof failureAfterBuild>, mode: 'public' | 'app') =>
    closestSlot(failure, mode, mapleSetup(), TEMPLATE_COPY.school)

  it('reaches Nothing fits on the free page', () => {
    const failure = failureAfterBuild(null, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('public'))
    expect(nothingFits({ closest: slot(failure, 'public') })).toContain('See the closest timetable: everything placed except 3 lessons.')
  })

  it('never inside SchoolMule, even if a failure carried one', () => {
    const failure = failureAfterBuild(null, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('public'))
    expect(slot(failure, 'app')).toBeUndefined()
    const inApp = failureAfterBuild(null, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('app'))
    expect(slot(inApp, 'app')).toBeUndefined()
    expect(slot(inApp, 'public')).toBeUndefined()
    expect(nothingFits({ mode: 'app', closest: slot(failure, 'app') })).not.toContain('everything placed except')
  })

  it('goes when a later build brings none', () => {
    const first = failureAfterBuild(null, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('public'))
    const second = failureAfterBuild(first, normalizeBuild(reply(false), BUILD_MESSAGES), ctx('public'))
    expect(slot(second, 'public')).toBeUndefined()
    expect(nothingFits({ closest: slot(second, 'public') })).not.toContain('everything placed except')
    expect(slot(null, 'public')).toBeUndefined()
  })

  it('is keyed on each Nothing fits, so open, view and pick start fresh', () => {
    const first = failureAfterBuild(null, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('public'))
    const again = failureAfterBuild(first, normalizeBuild(reply(true), BUILD_MESSAGES), ctx('public'))
    const a = slot(first, 'public')
    const b = slot(again, 'public')
    expect(isValidElement(a) && isValidElement(b)).toBe(true)
    expect(isValidElement(a) && a.key).toBe('1')
    expect(isValidElement(b) && b.key).toBe('2')
  })
})

describe('closestToggle: what each press does', () => {
  it('the link opens it, and pressed again closes it, leaving the keyboard on the link', () => {
    expect(closestToggle(false, 'link')).toEqual({ open: true, focusLink: false })
    expect(closestToggle(true, 'link')).toEqual({ open: false, focusLink: false })
  })

  it('Hide closes it and hands the keyboard back to the link', () => {
    expect(closestToggle(true, 'hide')).toEqual({ open: false, focusLink: true })
  })

  it('the link says whether it is open, and Hide controls the same region', () => {
    const shut = render({ defaultOpen: false })
    const open = render({ defaultOpen: true })
    expect(shut).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"/)
    const region = /aria-controls="([^"]+)"/.exec(open)?.[1]
    expect(open).toMatch(/<button[^>]*aria-expanded="true"/)
    expect(open).toContain(`<div id="${region}">`)
    expect(open).toMatch(new RegExp(`<button type="button" aria-controls="${region}"[^>]*>Hide</button>`))
    expect(shut).toContain(`<div id="${/aria-controls="([^"]+)"/.exec(shut)?.[1]}" hidden="">`)
  })
})
