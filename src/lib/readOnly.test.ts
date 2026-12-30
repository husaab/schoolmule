import { describe, expect, it } from 'vitest'
import { READ_ONLY_MESSAGE, isReadOnlyRefusal, refusalText, saysSchoolIsPaused } from './readOnly'

describe('a read-only school’s refusal', () => {
  const body = { code: 'SCHOOL_READ_ONLY', message: "Your school's plan has ended. An administrator can choose a plan." }

  it('is one status with one code', () => {
    expect(isReadOnlyRefusal(402, body)).toBe(true)
    expect(isReadOnlyRefusal(403, body)).toBe(false)
    expect(isReadOnlyRefusal(402, { code: 'CARD_DECLINED' })).toBe(false)
    for (const nothing of [null, undefined, {}]) expect(isReadOnlyRefusal(402, nothing)).toBe(false)
  })

  it('has the same words for a parent as for a principal, and never the server’s', () => {
    expect(refusalText(402, body)).toBe("SchoolMule is read-only for your school right now, so this wasn't saved.")
    // The app shows it too: no price, no plan, no way to pay.
    expect(READ_ONLY_MESSAGE).not.toMatch(/\$|card|pay|plan|trial|admin|—/i)
  })

  it('Muley and the AI features say it as a notice, not as something that broke', () => {
    for (const code of ['SCHOOL_READ_ONLY', 'AI_LIMIT_SCHOOL_PAUSED']) expect(saysSchoolIsPaused(code), code).toBe(true)
    for (const code of ['AI_LIMIT_USER_DAILY', 'offline', 'interrupted', '', undefined]) expect(saysSchoolIsPaused(code), String(code)).toBe(false)
  })

  it('any other failure keeps the server’s words', () => {
    expect(refusalText(409, { message: 'Already there' })).toBe('Already there')
    expect(refusalText(500, null)).toBeUndefined()
  })
})
