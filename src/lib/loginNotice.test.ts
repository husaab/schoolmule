import { describe, expect, it } from 'vitest'
import { LOGIN_NOTICE_APPROVED, LOGIN_NOTICE_LINK_EXPIRED, LOGIN_NOTICE_SCHOOL_READY, LOGIN_NOTICE_SCHOOL_READY_PASSWORD, LOGIN_NOTICE_SUSPENDED, loginNoticeFor } from './loginNotice'

describe('loginNoticeFor', () => {
  it('says why someone was sent to sign in again', () => {
    expect(loginNoticeFor(LOGIN_NOTICE_APPROVED)).toMatchObject({ tone: 'good', text: 'Your account has been approved. Please sign in again to continue.' })
    expect(loginNoticeFor(LOGIN_NOTICE_LINK_EXPIRED)?.text).toBe('That sign-in link has expired. Sign in to continue.')
  })

  it('says a suspended school’s account is paused, and who can restore it', () => {
    expect(LOGIN_NOTICE_SUSPENDED).toBe('suspended')
    expect(loginNoticeFor('suspended')).toEqual({
      tone: 'warning',
      text: "Your school's account is paused.",
      link: { href: '/contact', label: 'Contact SchoolMule to restore it' },
    })
  })

  it('sends a founder whose school was made, but who could not be signed in, to their email', () => {
    expect(loginNoticeFor(LOGIN_NOTICE_SCHOOL_READY)).toEqual({ tone: 'good', text: 'Your school is ready. Check your email to sign in.' })
  })

  it('or to the password they chose, when they chose one', () => {
    expect(loginNoticeFor(LOGIN_NOTICE_SCHOOL_READY_PASSWORD)).toEqual({ tone: 'good', text: 'Your school is ready. Sign in with your email and password.' })
  })

  it('is nothing for no notice, or one it doesn’t know', () => {
    for (const value of [null, '', 'hello', 'constructor']) expect(loginNoticeFor(value), String(value)).toBeNull()
  })
})
