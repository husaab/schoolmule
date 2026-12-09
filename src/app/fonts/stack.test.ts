import { describe, expect, it } from 'vitest'
import { stack } from './stack'

const font = (fontFamily: string) => ({ style: { fontFamily } })

describe('stack', () => {
  it('lists every face before the first font’s fallback', () => {
    expect(stack(font("'robotoLatin', 'robotoLatin Fallback'"), font("'robotoLatinExt'"), font("'robotoGreek'"))).toBe(
      "'robotoLatin', 'robotoLatinExt', 'robotoGreek', 'robotoLatin Fallback'",
    )
  })

  it('takes a single face, with or without a fallback', () => {
    expect(stack(font("'a', 'a Fallback'"))).toBe("'a', 'a Fallback'")
    expect(stack(font("'a'"), font("'b'"))).toBe("'a', 'b'")
  })

  it('reads names spelled without spaces after the commas', () => {
    expect(stack(font("'a','a Fallback'"), font("'b'"))).toBe("'a', 'b', 'a Fallback'")
  })
})
