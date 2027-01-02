import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AccountColumn from '@/components/prefooter/AccountColumn'
import type { SignedInHome } from '@/components/marketing/signedInHome'
import NavBar from './Navbar'

// What the navbar and the footer's account column offer a visitor, signed out
// and signed in. The phone menu is in the markup too, hidden until opened.

const session = vi.hoisted(() => ({ home: null as SignedInHome | null }))
vi.mock('@/components/marketing/useSignedInHome', () => ({ useSignedInHome: () => session.home }))
vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

const links = (html: string) =>
  [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(([, href, inner]) => ({
    href,
    label: inner.replace(/<[^>]*>/g, ''),
  }))

const nav = () => {
  const [bar, menu] = renderToStaticMarkup(createElement(NavBar)).split('</nav>')
  return { bar: links(bar), menu: links(menu) }
}
const footer = () => links(renderToStaticMarkup(createElement(AccountColumn)))

describe('signed out', () => {
  beforeEach(() => {
    session.home = null
  })

  it('the bar ends with Log in, Sign up and Start your school', () => {
    expect(nav().bar.slice(-3)).toEqual([
      { href: '/login', label: 'Log in' },
      { href: '/signup', label: 'Sign up' },
      { href: '/start', label: 'Start your school' },
    ])
  })

  it('Book a demo is in the menu, second to Start your school, and not in the bar', () => {
    const { bar, menu } = nav()
    expect(bar.map((l) => l.href)).not.toContain('/demo')
    expect(menu.slice(0, 2)).toEqual([
      { href: '/start', label: 'Start your school' },
      { href: '/demo', label: 'Book a demo' },
    ])
  })

  it('the footer offers all three ways in', () => {
    expect(footer().map((l) => l.href)).toEqual(['/login', '/signup', '/start'])
  })
})

describe('signed in', () => {
  beforeEach(() => {
    session.home = { href: '/dashboard', label: 'Back to dashboard', short: 'Dashboard' }
  })

  it('offers only the way back: no Log in, Sign up, Start your school or Book a demo', () => {
    const { bar, menu } = nav()
    for (const list of [bar, menu, footer()]) {
      const hrefs = list.map((l) => l.href)
      expect(hrefs).toContain('/dashboard')
      for (const door of ['/login', '/signup', '/start', '/demo']) expect(hrefs).not.toContain(door)
    }
  })
})
