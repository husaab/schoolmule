import { describe, expect, it } from 'vitest'
import { NO_LINKS, shareLinks, shareView, type ShareLinkEvent, type ShareLinks } from './shareLink'

const OLD = 'https://maple.example.test/timetable/old-link'
const NEW = 'https://maple.example.test/timetable/new-link'

const run = (...events: ShareLinkEvent[]): ShareLinks => events.reduce(shareLinks, NO_LINKS)

describe('shareLinks', () => {
  it('keeps the link made for each timetable this visit', () => {
    const state = run({ type: 'made', scheduleId: 's1', url: OLD })
    expect(shareView(state, 's1')).toEqual({ url: OLD, asking: false, turnedOff: false })
    expect(shareView(state, 's2')).toEqual({ url: null, asking: false, turnedOff: false })
  })

  it('asks before turning a link off, and Keep it keeps the link', () => {
    const asking = run({ type: 'made', scheduleId: 's1', url: OLD }, { type: 'stop', scheduleId: 's1' })
    expect(shareView(asking, 's1')).toEqual({ url: OLD, asking: true, turnedOff: false })
    const kept = shareLinks(asking, { type: 'keep' })
    expect(shareView(kept, 's1')).toEqual({ url: OLD, asking: false, turnedOff: false })
  })

  it('Turn it off clears the link and says so; sharing again shows the new link', () => {
    const off = run({ type: 'made', scheduleId: 's1', url: OLD }, { type: 'stop', scheduleId: 's1' }, { type: 'turnedOff', scheduleId: 's1' })
    expect(shareView(off, 's1')).toEqual({ url: null, asking: false, turnedOff: true })
    expect(off.links).toEqual({})
    // With no link kept, Share with staff asks the backend again, which makes a fresh one.
    const again = shareLinks(off, { type: 'made', scheduleId: 's1', url: NEW })
    expect(shareView(again, 's1')).toEqual({ url: NEW, asking: false, turnedOff: false })
  })

  it('only asks about a timetable that has a link', () => {
    expect(shareView(run({ type: 'stop', scheduleId: 's1' }), 's1').asking).toBe(false)
    const other = run({ type: 'made', scheduleId: 's1', url: OLD }, { type: 'stop', scheduleId: 's2' })
    expect(shareView(other, 's1').asking).toBe(false)
    expect(shareView(other, 's2').asking).toBe(false)
  })

  it("turning one timetable's link off leaves the others alone", () => {
    const state = run(
      { type: 'made', scheduleId: 's1', url: OLD },
      { type: 'made', scheduleId: 's2', url: NEW },
      { type: 'stop', scheduleId: 's1' },
      { type: 'turnedOff', scheduleId: 's1' },
    )
    expect(shareView(state, 's1')).toEqual({ url: null, asking: false, turnedOff: true })
    expect(shareView(state, 's2')).toEqual({ url: NEW, asking: false, turnedOff: false })
  })

  it('closing the panel drops the question and the note, never a link', () => {
    const asking = run({ type: 'made', scheduleId: 's1', url: OLD }, { type: 'stop', scheduleId: 's1' })
    expect(shareView(shareLinks(asking, { type: 'close' }), 's1')).toEqual({ url: OLD, asking: false, turnedOff: false })
    const off = run({ type: 'made', scheduleId: 's1', url: OLD }, { type: 'turnedOff', scheduleId: 's1' })
    expect(shareView(shareLinks(off, { type: 'close' }), 's1')).toEqual({ url: null, asking: false, turnedOff: false })
  })

  it('never changes the state it was given', () => {
    const state = run({ type: 'made', scheduleId: 's1', url: OLD })
    const copy = structuredClone(state)
    shareLinks(state, { type: 'turnedOff', scheduleId: 's1' })
    expect(state).toEqual(copy)
    expect(NO_LINKS).toEqual({ links: {}, asking: null, turnedOff: null })
  })
})
