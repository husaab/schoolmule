import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cameFrom, fromWord, rememberFrom } from './cameFrom'

describe('where a visitor came from', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('window', { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } })
  })
  afterAll(() => vi.unstubAllGlobals())

  it('reads the word of a link we made, and nothing else', () => {
    expect(fromWord('?from=ofis')).toBe('ofis')
    expect(fromWord('?a=1&from=%20OFIS-News ')).toBe('ofis-news')
    for (const s of ['', '?from=', '?from=a b', '?from=<b>', '?from=https://x.test', `?from=${'a'.repeat(41)}`, '?form=ofis']) expect(fromWord(s)).toBeNull()
  })

  it('is still known on a later page, and the newest link counts', () => {
    expect(cameFrom()).toBeNull()
    rememberFrom('?from=letter')
    rememberFrom('')
    expect(cameFrom()).toBe('letter')
    rememberFrom('?from=ofis')
    expect(cameFrom()).toBe('ofis')
  })

  it('a browser that blocks storage just does not know', () => {
    vi.stubGlobal('window', { get sessionStorage() { throw new Error('blocked') } })
    expect(() => rememberFrom('?from=ofis')).not.toThrow()
    expect(cameFrom()).toBeNull()
  })
})
