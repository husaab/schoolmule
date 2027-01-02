import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { TwoStepStatus } from '@/services/types/twoStep'
import * as t from './twoStep'
import { keepDevice, rememberedDevices } from './twoStepDevices'

const status = (over: Partial<TwoStepStatus> = {}): TwoStepStatus => ({
  available: true, method: null, turnedOnAt: null, askedBySchool: false, appAvailable: true,
  recoveryCodesLeft: null, email: 'nadia@school.test', rememberDays: 30, devices: [], ...over,
})
const changes = (over: Partial<TwoStepStatus>) => t.changesFor(status(over)).map((c) => c.change)

describe('two-step sign-in', () => {
  it('tells a session from a question', () => {
    expect(t.asksForCode({ twoStep: { ticket: 't', method: 'email', email: 'n•••@school.test', minutes: 10, rememberDays: 30 } })).toBe(true)
    for (const other of [{ token: 'x' }, {}, null, undefined, { twoStep: null }]) expect(t.asksForCode(other as object)).toBe(false)
  })

  it('offers only what can be changed from here', () => {
    expect(changes({})).toEqual(['email', 'app'])
    expect(changes({ appAvailable: false })).toEqual(['email'])
    expect(changes({ method: 'email' })).toEqual(['app', 'off'])
    expect(changes({ method: 'app' })).toEqual(['recovery', 'email', 'off'])
    // The school asks: another method, but never off.
    expect(changes({ askedBySchool: true })).toEqual(['app'])
    expect(changes({ askedBySchool: true, method: 'email' })).toEqual(['app'])
    expect(changes({ askedBySchool: true, method: 'app' })).toEqual(['recovery', 'email'])
  })

  it('says where things stand', () => {
    expect(t.statusText(status())).toBe(t.WHAT_IT_DOES)
    expect(t.statusText(status({ askedBySchool: true }))).toBe('On, because your school asks for it. We email the code to nadia@school.test.')
    expect(t.statusText(status({ askedBySchool: true, method: 'app' }))).toBe('On. The code comes from your authenticator app.')
    expect(t.recoveryText(10)).toEqual({ text: "10 recovery codes left, for when you don't have your phone.", few: false })
    expect(t.recoveryText(1)).toEqual({ text: "1 recovery code left, for when you don't have your phone.", few: true })
    expect(t.recoveryText(0).few).toBe(true)
    expect(t.methodWords(null)).toBe('Off')
  })

  it('knows when a question is over, and when nobody answered', () => {
    const refusal = (code: string) => new ApiError('Said by the server.', { status: 410, code })
    expect(['CODE_GONE', 'CODE_LOCKED', 'CODE_WRONG', 'CODE_LIMIT'].map((c) => t.questionIsOver(refusal(c)))).toEqual([true, true, false, false])
    expect(t.codeFailure(refusal('CODE_WRONG'))).toBe('Said by the server.')
    expect(t.codeFailure(new TypeError('Failed to fetch'))).toBe("SchoolMule didn't answer. Check your connection and try again.")
  })

  it('writes the key and the recovery codes so they can be read', () => {
    expect(t.spacedKey('ABCDEFGHIJ')).toBe('ABCD EFGH IJ')
    expect(t.recoveryFile(['AAAA-BBBB-CCCC'], 'nadia@school.test')).toContain('nadia@school.test\n\nAAAA-BBBB-CCCC\n')
  })
})

describe('remembered devices', () => {
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('window', { localStorage: storage })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the newest ten, once each', () => {
    expect(rememberedDevices()).toEqual([])
    for (let i = 1; i <= 12; i += 1) keepDevice(`secret-${i}`)
    keepDevice('secret-5')
    expect(rememberedDevices()).toEqual(['secret-5', 'secret-12', 'secret-11', 'secret-10', 'secret-9', 'secret-8', 'secret-7', 'secret-6', 'secret-4', 'secret-3'])
  })
  it('survives something else in its place', () => {
    for (const odd of ['not json', '{"a":1}', '[1,null,"fine"]']) {
      kept.set('sm.twoStepDevices', odd)
      expect(rememberedDevices()).toEqual(odd.includes('fine') ? ['fine'] : [])
    }
  })
})
