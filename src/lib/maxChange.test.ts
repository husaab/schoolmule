import { describe, expect, it } from 'vitest'
import { CONFIRM_MAX_CHANGE, maxChangeQuestion, maxChangesOf, type MaxChange } from './maxChange'

const change = (over: Partial<MaxChange> = {}): MaxChange => ({ assessmentId: 'a1', name: 'Project', inCategory: false, oldMax: 20, newMax: 10, marks: 18, above: 18, highest: 20, ...over })

describe('maxChangeQuestion', () => {
  it('says how many marks are in and what a lower maximum does to them', () => {
    expect(maxChangeQuestion([change()])).toEqual({
      title: 'Change the maximum to 10?',
      subtitle: 'Project',
      lines: ['18 students already have marks out of 20. The highest is 20.', 'Every one of those marks would be above the new maximum. 20 out of 10 is 200%, so totals and the class average would be too high.'],
      items: [],
      tip: 'To change how much it counts, change its points toward the final grade instead.',
      keep: 'Keep it out of 20',
      go: 'Change anyway',
      serious: true,
    })
  })

  it('counts only the marks that end up above', () => {
    expect(maxChangeQuestion([change({ above: 3, highest: 12 })]).lines[1]).toBe('3 of those marks would be above the new maximum. 12 out of 10 is 120%, so totals and the class average would be too high.')
  })

  it('knows a mark inside a category stops at full marks', () => {
    expect(maxChangeQuestion([change({ inCategory: true, marks: 1, above: 1, highest: 19 })]).lines).toEqual([
      '1 student already has a mark out of 20: 19.',
      'That mark would be above the new maximum. A mark above the maximum counts as full marks.',
    ])
  })

  it('is calmer when every mark still fits', () => {
    const q = maxChangeQuestion([change({ newMax: 25, above: 0, highest: 19 })])
    expect(q.serious).toBe(false)
    expect(q.lines[1]).toBe('Their marks stay the same but their grades change: 19 goes from 95% to 76%.')
  })

  it('lists each one when several change', () => {
    const q = maxChangeQuestion([change({ name: 'Quiz A', above: 2, marks: 9, highest: 14 }), change({ name: 'Quiz B', oldMax: 10, newMax: 12, above: 0, marks: 1, highest: 9 })])
    expect(q.title).toBe('Change these maximum scores?')
    expect(q.items).toEqual(['Quiz A: out of 20 to out of 10. 2 of 9 marks would be above it (the highest is 14).', 'Quiz B: out of 10 to out of 12. 1 mark, the highest is 9.'])
    expect(q.serious).toBe(true)
  })
})

describe('maxChangesOf', () => {
  it('reads the server’s refusal and nothing else', () => {
    expect(maxChangesOf({ code: CONFIRM_MAX_CHANGE, data: { changes: [change()] } })).toEqual([change()])
    expect(maxChangesOf({ code: CONFIRM_MAX_CHANGE, data: null })).toBeNull()
    expect(maxChangesOf({ code: 'STALE', data: { changes: [change()] } })).toBeNull()
  })
})
