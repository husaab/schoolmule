import { describe, expect, it } from 'vitest'
import { listText, parseWhole, plural } from './text'

describe('listText', () => {
  it('joins names the way people write them', () => {
    expect(listText([])).toBe('')
    expect(listText(['Math'])).toBe('Math')
    expect(listText(['Math', 'PE'])).toBe('Math and PE')
    expect(listText(['Math', 'PE', 'Art'])).toBe('Math, PE and Art')
  })

  it('counts', () => {
    expect(plural(1, 'day', 'days')).toBe('1 day')
    expect(plural(4, 'day', 'days')).toBe('4 days')
  })
})

describe('parseWhole', () => {
  it('reads a whole number from a field, blank meaning none', () => {
    expect(parseWhole('')).toEqual({ ok: true, value: undefined })
    expect(parseWhole('  ')).toEqual({ ok: true, value: undefined })
    expect(parseWhole('4')).toEqual({ ok: true, value: 4 })
    expect(parseWhole(' 12 ')).toEqual({ ok: true, value: 12 })
  })

  it('refuses anything else, and numbers under the minimum', () => {
    expect(parseWhole('1.5')).toEqual({ ok: false })
    expect(parseWhole('-2')).toEqual({ ok: false })
    expect(parseWhole('two')).toEqual({ ok: false })
    expect(parseWhole('0', 1)).toEqual({ ok: false })
    expect(parseWhole('0')).toEqual({ ok: true, value: 0 })
  })
})
