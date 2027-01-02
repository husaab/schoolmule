import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import WeeklyGrid, { pressesSession, type GridSession } from './WeeklyGrid'

const lessons: GridSession[] = [
  { id: 'math:0', day: 1, startMin: 510, endMin: 550, title: 'Math', subtitle: 'Test Teacher' },
  { id: 'pe:0', day: 1, startMin: 605, endMin: 645, title: 'PE', subtitle: 'Other Teacher' },
]

const grid = (props: Partial<Parameters<typeof WeeklyGrid>[0]> = {}) =>
  renderToStaticMarkup(createElement(WeeklyGrid, { sessions: lessons, days: [1], rangeStartMin: 480, rangeEndMin: 900, ...props }))

/** The opening tag of each lesson box, in order (its tooltip starts with the lesson's name). */
const boxes = (html: string) => [...html.matchAll(/<div[^>]*title="(?:Math|PE) ·[^>]*>/g)].map((m) => m[0])

describe('WeeklyGrid: swapping lessons from the keyboard', () => {
  it('makes each lesson a button you can reach with Tab, pressed when it is the one picked', () => {
    const html = grid({ onSessionClick: () => {}, selectedIds: new Set(['pe:0']) })
    const [math, pe] = boxes(html)
    expect(boxes(html)).toHaveLength(2)
    expect(math).toContain('role="button"')
    expect(math).toContain('tabindex="0"')
    expect(math).toContain('aria-pressed="false"')
    expect(pe).toContain('aria-pressed="true"')
  })

  it('presses a lesson with Enter or Space, nothing else', () => {
    expect(pressesSession('Enter')).toBe(true)
    expect(pressesSession(' ')).toBe(true)
    expect(pressesSession('Tab')).toBe(false)
    expect(pressesSession('Escape')).toBe(false)
    expect(pressesSession('a')).toBe(false)
  })

  it('a read-only grid has no buttons', () => {
    const html = grid()
    expect(html).not.toContain('role="button"')
    expect(html).not.toContain('tabindex')
    expect(html).not.toContain('aria-pressed')
  })
})
