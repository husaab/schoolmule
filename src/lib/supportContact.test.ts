import { describe, expect, it } from 'vitest'
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEXT_HREF, SUPPORT_TOPICS, SUPPORT_WHATSAPP_HREF, showsSupportPhone } from './supportContact'

describe('support contact', () => {
  it('shows the phone number to teachers and the office only', () => {
    expect(['ADMIN', 'TEACHER'].map(showsSupportPhone)).toEqual([true, true])
    expect(['PARENT', 'STUDENT', 'STAFF', '', null, undefined].map(showsSupportPhone)).toEqual([false, false, false, false, false, false])
  })

  it('texts and messages the number it shows', () => {
    const digits = `1${SUPPORT_PHONE.replace(/\D/g, '')}`
    expect(SUPPORT_TEXT_HREF).toBe(`sms:+${digits}`)
    expect(SUPPORT_WHATSAPP_HREF).toBe(`https://wa.me/${digits}`)
    expect(SUPPORT_EMAIL).toBe('info@schoolmule.ca')
  })

  it('sends topics the backend writes out in words', () => {
    // schoolmule-backend controllers/email.controller.js TOPICS.
    expect(SUPPORT_TOPICS.map((t) => t.value)).toEqual(['bug_report', 'question', 'account_issue', 'feature_request'])
  })
})
