import { describe, expect, it, vi } from 'vitest'
import {
  NO_LINKS, createShareFlow, shareFlowView, shareLinks, shareView, type ShareFlowDeps, type ShareLinkEvent, type ShareLinks,
} from './shareLink'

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

// The panel's steps with the backend in them: what SharePanel runs on each press.
describe('createShareFlow', () => {
  type Reply<T> = { ok: true; value: T } | { ok: false; message: string; expired?: true; rateLimited?: true }
  const later = <T,>() => {
    let settle!: (v: T) => void
    const promise = new Promise<T>((r) => { settle = r })
    return { promise, settle }
  }
  const setup = (overrides: Partial<ShareFlowDeps> = {}) => {
    const share = vi.fn(async (): Promise<Reply<{ url: string }>> => ({ ok: true, value: { url: OLD } }))
    const unshare = vi.fn(async (): Promise<Reply<unknown>> => ({ ok: true, value: { ok: true } }))
    const copy = vi.fn(async () => true)
    const onShared = vi.fn()
    const onExpired = vi.fn()
    const flow = createShareFlow({ share, unshare, copy, onShared, onExpired, failed: "Couldn't make a link. Try again.", ...overrides })
    return { flow, share, unshare, copy, onShared, onExpired }
  }
  const shared = async (overrides: Partial<ShareFlowDeps> = {}) => {
    const t = setup(overrides)
    await t.flow.start('s1')
    return t
  }

  it('makes a link once and copies it; pressing Share again only copies', async () => {
    const { flow, share, copy, onShared } = await shared()
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ open: true, url: OLD, copied: true, busy: null, error: null })
    await flow.start('s1')
    expect(share).toHaveBeenCalledTimes(1)
    expect(copy).toHaveBeenCalledTimes(2)
    expect(onShared).toHaveBeenCalledTimes(1)
  })

  it('says it is making a link while it waits, before anything else', async () => {
    const reply = later<Reply<{ url: string }>>()
    const { flow } = setup({ share: () => reply.promise })
    const pending = flow.start('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ busy: 'making', said: 'making' })
    reply.settle({ ok: true, value: { url: OLD } })
    await pending
    expect(shareFlowView(flow.getState(), 's1').said).toBe('copied')
  })

  it('asks before turning off, and sends the keyboard to Keep it, then back to Stop sharing', async () => {
    const { flow, unshare } = await shared()
    flow.stop('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ asking: true, url: OLD, said: 'asking' })
    expect(flow.getState().focus?.on).toBe('keep')
    flow.keep()
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ asking: false, url: OLD, said: 'copied' })
    expect(flow.getState().focus?.on).toBe('stop')
    expect(unshare).not.toHaveBeenCalled()
  })

  it('turns it off: busy while it waits, one request however often it is pressed, then Link turned off with the keyboard on Close', async () => {
    const reply = later<Reply<unknown>>()
    const unshare = vi.fn(() => reply.promise)
    const { flow } = await shared({ unshare })
    flow.stop('s1')
    const first = flow.turnOff('s1')
    void flow.turnOff('s1')
    void flow.turnOff('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ busy: 'stopping', asking: true, url: OLD })
    expect(unshare).toHaveBeenCalledTimes(1)
    reply.settle({ ok: true, value: { ok: true } })
    await first
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ busy: null, asking: false, url: null, turnedOff: true, said: 'turnedOff' })
    expect(flow.getState().focus?.on).toBe('close')
  })

  it("stays open while it turns a link off: Escape, a click outside, Keep it and Share wait for the answer", async () => {
    const reply = later<Reply<unknown>>()
    const { flow, share } = await shared({ unshare: () => reply.promise })
    flow.stop('s1')
    const pending = flow.turnOff('s1')
    flow.close(true)
    flow.close(false)
    flow.keep()
    await flow.start('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ open: true, asking: true, busy: 'stopping' })
    expect(share).toHaveBeenCalledTimes(1)
    reply.settle({ ok: false, message: 'Too many tries. Wait a minute.', rateLimited: true })
    await pending
    // The failure lands on a panel that is still open.
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ open: true, asking: true, url: OLD, error: 'Too many tries. Wait a minute.', busy: null })
  })

  it('keeps the question and the link when turning off fails, so it can be tried again', async () => {
    const unshare = vi.fn(async (): Promise<Reply<unknown>> => ({ ok: false, message: "Couldn't turn the link off. Try again." }))
    const { flow } = await shared({ unshare })
    flow.stop('s1')
    await flow.turnOff('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ asking: true, url: OLD, turnedOff: false, error: "Couldn't turn the link off. Try again." })
    unshare.mockResolvedValueOnce({ ok: true, value: { ok: true } })
    await flow.turnOff('s1')
    expect(unshare).toHaveBeenCalledTimes(2)
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ url: null, turnedOff: true, error: null })
  })

  it('a session that ended takes the sign-in path, for Stop sharing and for Share', async () => {
    const { flow, onExpired } = await shared({ unshare: async () => ({ ok: false, expired: true, message: 'Sign in again.' }) })
    flow.stop('s1')
    await flow.turnOff('s1')
    expect(onExpired).toHaveBeenCalledWith('Sign in again.')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ expired: true, error: 'Sign in again.' })

    const other = setup({ share: async () => ({ ok: false, expired: true, message: 'Sign in again.' }) })
    await other.flow.start('s1')
    expect(other.onExpired).toHaveBeenCalledWith('Sign in again.')
    expect(other.onShared).not.toHaveBeenCalled()
    expect(shareFlowView(other.flow.getState(), 's1')).toMatchObject({ url: null, expired: true })
  })

  it('sharing again after it is off makes a new link, and never says Link turned off while it does', async () => {
    const reply = later<Reply<{ url: string }>>()
    const share = vi.fn().mockResolvedValueOnce({ ok: true, value: { url: OLD } }).mockReturnValueOnce(reply.promise)
    const { flow } = await shared({ share })
    flow.stop('s1')
    await flow.turnOff('s1')
    const again = flow.start('s1')
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ busy: 'making', said: 'making', turnedOff: false })
    reply.settle({ ok: true, value: { url: NEW } })
    await again
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ url: NEW, said: 'copied' })
    expect(share).toHaveBeenCalledTimes(2)
  })

  it('a link with no url, or no unshare at all, is a plain failure', async () => {
    const { flow } = await shared({ share: async () => ({ ok: true, value: { url: '' } }) })
    expect(shareFlowView(flow.getState(), 's1')).toMatchObject({ url: null, error: "Couldn't make a link. Try again." })
    const none = await shared({ unshare: undefined })
    none.flow.stop('s1')
    expect(shareFlowView(none.flow.getState(), 's1').asking).toBe(false)
  })

  it('Close and Escape hand the keyboard back to Share with staff; a click elsewhere does not', async () => {
    const { flow } = await shared()
    flow.close(true)
    expect(flow.getState()).toMatchObject({ open: false, focus: { on: 'share' } })
    await flow.start('s1')
    const before = flow.getState().focus
    flow.close(false)
    expect(flow.getState().open).toBe(false)
    expect(flow.getState().focus).toBe(before)
  })

  it('uses the latest calls the screen gives it', async () => {
    const { flow, share } = setup({ unshare: undefined })
    const later = vi.fn(async (): Promise<Reply<{ url: string }>> => ({ ok: true, value: { url: NEW } }))
    const unshare = vi.fn(async (): Promise<Reply<unknown>> => ({ ok: true, value: { ok: true } }))
    flow.update({ share: later, unshare, copy: async () => true, failed: 'x' })
    await flow.start('s1')
    expect(share).not.toHaveBeenCalled()
    expect(shareFlowView(flow.getState(), 's1').url).toBe(NEW)
    flow.stop('s1')
    await flow.turnOff('s1')
    expect(unshare).toHaveBeenCalledWith('s1')
  })

  it('tells its listeners about every step', async () => {
    const { flow } = setup()
    const heard = vi.fn()
    const stop = flow.subscribe(heard)
    await flow.start('s1')
    expect(heard).toHaveBeenCalled()
    stop()
    heard.mockReset()
    flow.stop('s1')
    expect(heard).not.toHaveBeenCalled()
  })
})
