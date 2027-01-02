import { describe, expect, it } from 'vitest'
import { FREE_RUNS, nextPick, replyApplies, runsLeftLabel, toneStyle, uncheckedSwapText } from './swapUi'

describe('runsLeftLabel', () => {
  it('says how many of the 3 free timetables are left', () => {
    expect(FREE_RUNS).toBe(3)
    expect(runsLeftLabel(3)).toBe('3 of 3 free timetables left')
    expect(runsLeftLabel(2)).toBe('2 of 3 free timetables left')
    expect(runsLeftLabel(1)).toBe('1 of 3 free timetables left')
    expect(runsLeftLabel(0)).toBe('0 of 3 free timetables left')
  })

  it('says "Still" after a try that did not count', () => {
    expect(runsLeftLabel(2, { still: true })).toBe('Still 2 of 3 free timetables left')
  })

  it('never shows a count outside 0 to 3', () => {
    expect(runsLeftLabel(-1)).toBe('0 of 3 free timetables left')
    expect(runsLeftLabel(7)).toBe('3 of 3 free timetables left')
    expect(runsLeftLabel(1.6)).toBe('1 of 3 free timetables left')
    expect(runsLeftLabel(Number.NaN)).toBe('3 of 3 free timetables left')
  })
})

describe('toneStyle', () => {
  it('gives each tone of the swap line its own colours', () => {
    const styles = (['info', 'ok', 'warn', 'error'] as const).map(toneStyle)
    expect(new Set(styles).size).toBe(4)
    expect(toneStyle('info')).toMatch(/slate/)
    expect(toneStyle('ok')).toMatch(/cyan/)
    expect(toneStyle('warn')).toMatch(/amber/)
    expect(toneStyle('error')).toMatch(/rose/)
  })

  it('falls back to the quiet info look for a tone it does not know', () => {
    expect(toneStyle('loud' as never)).toBe(toneStyle('info'))
  })
})

describe('nextPick: click (or Enter) one lesson, then the other', () => {
  it('picks a first lesson', () => {
    expect(nextPick(null, { type: 'pick', key: 'math:0' })).toEqual({ selected: 'math:0', swap: null })
  })

  it('swaps when a second lesson is picked, then starts over', () => {
    expect(nextPick('math:0', { type: 'pick', key: 'pe:0' })).toEqual({ selected: null, swap: ['math:0', 'pe:0'] })
  })

  it('lets go when the same lesson is picked again', () => {
    expect(nextPick('math:0', { type: 'pick', key: 'math:0' })).toEqual({ selected: null, swap: null })
  })

  it('Escape cancels, picked or not', () => {
    expect(nextPick('math:0', { type: 'cancel' })).toEqual({ selected: null, swap: null })
    expect(nextPick(null, { type: 'cancel' })).toEqual({ selected: null, swap: null })
  })

  it('a drop swaps the dragged lesson with the one under it', () => {
    expect(nextPick(null, { type: 'drop', from: 'math:0', to: 'pe:0' })).toEqual({ selected: null, swap: ['math:0', 'pe:0'] })
    expect(nextPick('pe:0', { type: 'drop', from: 'math:0', to: 'math:1' })).toEqual({ selected: null, swap: ['math:0', 'math:1'] })
  })

  it('a lesson dropped on itself does nothing', () => {
    expect(nextPick(null, { type: 'drop', from: 'math:0', to: 'math:0' })).toEqual({ selected: null, swap: null })
  })

  it('waits while the last swap is being checked', () => {
    expect(nextPick(null, { type: 'pick', key: 'math:0' }, { busy: true })).toEqual({ selected: null, swap: null })
    expect(nextPick('math:0', { type: 'pick', key: 'pe:0' }, { busy: true })).toEqual({ selected: 'math:0', swap: null })
    expect(nextPick(null, { type: 'drop', from: 'math:0', to: 'pe:0' }, { busy: true })).toEqual({ selected: null, swap: null })
    expect(nextPick('math:0', { type: 'cancel' }, { busy: true })).toEqual({ selected: null, swap: null })
  })
})

describe('replyApplies', () => {
  const sessions = [{}]
  const run = { id: 'r1' }
  const sent = { sessions, depth: 2, run, option: 0 }

  it('applies a swap check reply only to the screen it was asked about', () => {
    expect(replyApplies(sent, { ...sent, live: true })).toBe(true)
  })

  it('drops it when the lessons, the undo stack, the run or the option changed, or the screen closed', () => {
    expect(replyApplies(sent, { ...sent, sessions: [{}], live: true })).toBe(false)
    expect(replyApplies(sent, { ...sent, depth: 1, live: true })).toBe(false)
    expect(replyApplies(sent, { ...sent, depth: 3, live: true })).toBe(false)
    expect(replyApplies(sent, { ...sent, run: { id: 'r1' }, live: true })).toBe(false)
    expect(replyApplies(sent, { ...sent, option: 1, live: true })).toBe(false)
    expect(replyApplies(sent, { ...sent, live: false })).toBe(false)
  })
})

describe('uncheckedSwapText: a swap that could not be checked', () => {
  const plain = "Couldn't check that swap, so it was put back. Try again."

  it('says a limit in its own words', () => {
    expect(uncheckedSwapText({ rateLimited: true, message: 'Too many swaps at once. Wait a minute.' }, plain)).toBe('Too many swaps at once. Wait a minute.')
  })

  it("says a read-only school's refusal in its own words", () => {
    const readOnly = "SchoolMule is read-only for your school right now, so this wasn't saved."
    expect(uncheckedSwapText({ paused: true, message: readOnly }, plain)).toBe(readOnly)
  })

  it('says anything else plainly', () => {
    expect(uncheckedSwapText({ message: "That didn't work. Check your connection and try again." }, plain)).toBe(plain)
    expect(uncheckedSwapText({ rateLimited: true, message: '' }, plain)).toBe(plain)
  })
})
