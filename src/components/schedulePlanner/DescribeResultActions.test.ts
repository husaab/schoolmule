import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { mapleSessions } from '@/test/timetableFixtures'
import DescribeResultActions from './DescribeResultActions'

const option = { index: 0, scheduleId: '', title: 'Fewest gaps', sessions: mapleSessions() }

const actions = (busy: boolean) =>
  renderToStaticMarkup(createElement(DescribeResultActions, { option, sessions: mapleSessions(), onOpenInPlanner: () => {}, busy }))

/** Each button's opening tag, with its words. */
const buttons = (html: string) => [...html.matchAll(/<button([^>]*)>([^<]*)/g)].map((m) => ({ tag: m[1], text: m[2] }))

describe('the describe page’s timetable actions', () => {
  it('wait while a swap is being checked: nothing a refused swap could be saved with', () => {
    const shown = buttons(actions(true))
    expect(shown.map((b) => b.text)).toEqual(['Save as a draft', 'Open in Schedule Planner'])
    for (const b of shown) expect(b.tag).toContain('disabled=""')
  })

  it('work otherwise', () => {
    for (const b of buttons(actions(false))) expect(b.tag).not.toContain('disabled=""')
  })
})
