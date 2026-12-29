import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StartLink from './StartLink'
import { trackEvent } from './film/filmEvents'

vi.mock('./film/filmEvents', () => ({ trackEvent: vi.fn() }))

const render = (props: Partial<Parameters<typeof StartLink>[0]> = {}) =>
  renderToStaticMarkup(createElement(StartLink, { from: 'test', ...props }))

const text = (html: string) => html.replace(/<[^>]*>/g, '')

describe('StartLink', () => {
  beforeEach(() => vi.mocked(trackEvent).mockClear())

  it('goes to /start and says "Start your school"', () => {
    const html = render()
    expect(html).toContain('href="/start"')
    expect(text(html)).toBe('Start your school')
  })

  it('takes other words, as in the hero', () => {
    expect(text(render({ children: 'Start your school free' }))).toBe('Start your school free')
  })

  it('is the filled button with its arrow unless it is plain', () => {
    expect(render()).toContain('bg-brand-ink')
    expect(render()).toContain('<svg')
    const plain = render({ variant: 'plain', className: 'font-semibold' })
    expect(plain).toContain('class="font-semibold"')
    expect(plain).not.toContain('<svg')
  })

  it('counts one click, with where it came from', () => {
    StartLink({ from: 'hero' }).props.onClick()
    expect(vi.mocked(trackEvent).mock.calls).toEqual([['start_click', { from: 'hero' }]])
  })
})
