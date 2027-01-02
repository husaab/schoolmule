import { describe, expect, it } from 'vitest'
import { causeBars } from './nothingFits'

describe('causeBars', () => {
  it('draws lessons needed against periods free, the bigger one nearly full width', () => {
    expect(causeBars({ needed: 24, available: 15, neededLabel: 'French lessons needed', availableLabel: 'Periods Test Teacher is in' })).toEqual([
      { label: 'French lessons needed', value: 24, percent: 96, tone: 'need' },
      { label: 'Periods Test Teacher is in', value: 15, percent: 60, tone: 'have' },
    ])
  })

  it("uses the template's words when the cause brings no labels", () => {
    const school = causeBars({ needed: 10, available: 12 })
    expect(school.map((b) => b.label)).toEqual(['Lessons needed', 'Periods free'])
    expect(school.map((b) => b.percent)).toEqual([80, 96])
    const camp = causeBars({ needed: 10, available: 12 }, { lessons: 'activities', slots: 'blocks' })
    expect(camp.map((b) => b.label)).toEqual(['Activities needed', 'Blocks free'])
  })

  it('also reads lessons and periods', () => {
    expect(causeBars({ lessons: 24, periods: 15 }).map((b) => [b.value, b.percent])).toEqual([[24, 96], [15, 60]])
  })

  it('reads a list of labelled numbers', () => {
    expect(causeBars([{ label: 'Games', value: 5 }, { label: 'Slots', value: 10 }])).toEqual([
      { label: 'Games', value: 5, percent: 48, tone: 'need' },
      { label: 'Slots', value: 10, percent: 96, tone: 'have' },
    ])
  })

  it('keeps a small number visible, and a zero empty', () => {
    expect(causeBars({ needed: 100, available: 1 })[1].percent).toBe(8)
    expect(causeBars({ needed: 5, available: 0 })[1].percent).toBe(0)
  })

  it('draws nothing it cannot read', () => {
    expect(causeBars(undefined)).toEqual([])
    expect(causeBars(null)).toEqual([])
    expect(causeBars(5)).toEqual([])
    expect(causeBars({})).toEqual([])
    expect(causeBars({ needed: 'lots', available: 3 })).toEqual([])
    expect(causeBars({ needed: -1, available: 3 })).toEqual([])
    expect(causeBars({ needed: 0, available: 0 })).toEqual([])
    expect(causeBars([{ label: 'Only one', value: 3 }])).toEqual([])
  })
})
