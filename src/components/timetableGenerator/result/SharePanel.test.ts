import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createShareFlow, shareFlowView, type ShareFlowView } from '@/lib/timetable/shareLink'
import SharePanel, { SharePopover, type SharePopoverProps } from './SharePanel'

// "Share with staff" and "Stop sharing". The steps between are createShareFlow in shareLink.ts
// (tested there, with the backend in them); these pin what each step shows.

const LINK = 'https://maple.example.test/timetable/abc123'

type Shown = Partial<ShareFlowView> & Partial<Pick<SharePopoverProps, 'canStop' | 'thing'>>

/** The popover for a view; `said` is worked out the way shareFlowView does unless given. */
const popover = ({ canStop = true, thing = 'timetable', ...shown }: Shown = {}) => {
  const view: ShareFlowView = {
    open: true, url: LINK, asking: false, turnedOff: false, busy: null, copied: true, error: null, expired: false, said: null, ...shown,
  }
  if (!('said' in shown)) {
    view.said = view.asking ? 'asking' : view.busy === 'making' ? 'making' : view.url ? (view.copied ? 'copied' : 'copyThis') : view.turnedOff ? 'turnedOff' : null
  }
  return renderToStaticMarkup(createElement(SharePopover, {
    inputId: 'share-link', thing, view, canStop,
    onCopy: () => {}, onStop: () => {}, onKeep: () => {}, onTurnOff: () => {}, onClose: () => {},
  })).replace(/&#x27;/g, "'")
}

const button = (html: string, text: string) => new RegExp(`<button[^>]*>${text}</button>`).exec(html)?.[0] ?? null

describe('SharePopover', () => {
  it('with a link: the link, Copy link, Stop sharing and Close', () => {
    const html = popover()
    expect(html).toContain('Link copied. Anyone with it can see this timetable, but not change it.')
    expect(html).toContain(`value="${LINK}"`)
    for (const text of ['Copied', 'Stop sharing', 'Close']) expect(button(html, text), text).not.toBeNull()
    expect(html).not.toContain('Turn this link off?')
  })

  it('offers Stop sharing only once a link has been made, and only where links can be turned off', () => {
    expect(button(popover({ canStop: false }), 'Stop sharing')).toBeNull()
    expect(button(popover({ url: null, busy: 'making' }), 'Stop sharing')).toBeNull()
    expect(popover({ url: null, busy: 'making' })).toContain('Making a link')
    expect(button(popover({ url: null, error: "Couldn't make a link. Try again." }), 'Stop sharing')).toBeNull()
  })

  it('asks first, with Turn it off and Keep it, and the link still there', () => {
    const html = popover({ asking: true })
    expect(html).toContain("Turn this link off? Anyone who has it won't be able to open it.")
    expect(button(html, 'Turn it off')).not.toBeNull()
    expect(button(html, 'Keep it')).not.toBeNull()
    expect(html).toContain(`value="${LINK}"`)
    // Nothing else to press while it asks.
    for (const text of ['Copied', 'Copy link', 'Stop sharing']) expect(button(html, text), text).toBeNull()
  })

  it('says so while it turns the link off, and both buttons wait but keep the keyboard', () => {
    const html = popover({ asking: true, busy: 'stopping' })
    // aria-disabled, not disabled: a disabled button drops focus to the page.
    expect(button(html, 'Turning it off')).toContain('aria-disabled="true"')
    expect(button(html, 'Keep it')).toContain('aria-disabled="true"')
    expect(button(html, 'Turning it off')).not.toContain('disabled=""')
    expect(button(popover({ asking: true }), 'Turn it off')).not.toContain('aria-disabled="')
  })

  it("keeps the question, with the backend's words, when it couldn't turn the link off", () => {
    const html = popover({ asking: true, error: 'Too many tries. Wait a minute.' })
    expect(html).toContain('Turn this link off?')
    expect(html).toMatch(/role="alert"[^>]*>Too many tries\. Wait a minute\./)
    expect(button(html, 'Turn it off')).not.toBeNull()
  })

  it('after it is off: "Link turned off." and no link to copy', () => {
    const html = popover({ url: null, turnedOff: true, copied: false })
    expect(html).toContain('Link turned off.')
    expect(html).not.toContain(LINK)
    expect(html).not.toContain('<input')
    expect(button(html, 'Stop sharing')).toBeNull()
    expect(button(html, 'Close')).not.toBeNull()
  })

  it('a session that ended says so, not the backend words', () => {
    const html = popover({ asking: true, error: 'Workspace token expired', expired: true })
    expect(html).toMatch(/role="alert"[^>]*>Your session ended\. Enter your email again to keep going\./)
    expect(html).not.toContain('Workspace token expired')
  })

  it('making a new link after one was turned off says Making a link, not Link turned off', () => {
    const html = popover({ url: null, turnedOff: true, busy: 'making' })
    expect(html).toContain('Making a link')
    expect(html).not.toContain('Link turned off.')
  })

  it('draws each step the flow goes through', async () => {
    const flow = createShareFlow({
      share: async () => ({ ok: true, value: { url: LINK } }),
      unshare: async () => ({ ok: true, value: { ok: true } }),
      copy: async () => true,
      failed: "Couldn't make a link. Try again.",
    })
    const shown = () => popover(shareFlowView(flow.getState(), 's1'))
    await flow.start('s1')
    expect(shown()).toContain('Link copied.')
    flow.stop('s1')
    expect(shown()).toContain('Turn this link off?')
    await flow.turnOff('s1')
    expect(shown()).toContain('Link turned off.')
    expect(shown()).not.toContain(LINK)
  })
})

describe('SharePanel', () => {
  it('starts as the Share with staff button', () => {
    const html = renderToStaticMarkup(createElement(SharePanel, {
      scheduleId: 's1',
      template: 'school',
      lessons: 3,
      share: async () => ({ ok: true as const, value: { url: LINK } }),
      unshare: async () => ({ ok: true as const, value: { ok: true } }),
    }))
    expect(html).toContain('Share with staff')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('Stop sharing')
  })
})
