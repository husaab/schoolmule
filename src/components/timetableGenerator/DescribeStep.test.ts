import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { DESCRIBE, TEMPLATE_COPY, templateChoices } from './copy'
import GeneratorFlow from './GeneratorFlow'

const page = (mode: 'public' | 'app') => renderToStaticMarkup(createElement(GeneratorFlow, { mode, initialTemplate: 'school' }))
const plain = (text: string) => text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

beforeEach(() => {
  useTimetableGeneratorStore.getState().reset()
})

describe('Describe inside SchoolMule', () => {
  it("has the page's own title only: no second heading, no lead and no marketing steps", () => {
    const html = plain(page('app'))
    expect(html).not.toContain(TEMPLATE_COPY.school.heading)
    expect(html).not.toContain(TEMPLATE_COPY.school.lead)
    expect(html).not.toContain('<h1')
    for (const s of DESCRIBE.steps) expect(html).not.toContain(s.title)
  })

  it('offers only the school timetable, the one the Schedule Planner can take', () => {
    const html = plain(page('app'))
    for (const t of ['camp', 'event', 'league'] as const) expect(html).not.toContain(TEMPLATE_COPY[t].title)
    expect(templateChoices('app')).toEqual(['school'])
  })
})

describe('Describe on the free page', () => {
  it('keeps the heading, the steps and all four templates', () => {
    const html = plain(page('public'))
    expect(html).toContain(TEMPLATE_COPY.school.heading)
    for (const s of DESCRIBE.steps) expect(html).toContain(s.title)
    for (const t of ['school', 'camp', 'event', 'league'] as const) expect(html).toContain(TEMPLATE_COPY[t].title)
    expect(templateChoices('public')).toEqual(['school', 'camp', 'event', 'league'])
  })
})
