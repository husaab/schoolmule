import { describe, expect, it } from 'vitest'
import {
  adminInviteError, adminSummary, adminsToSend, blankAdmin, codeFromName, hiddenSchoolNote, logoFileError, schoolNameError, signupCountsLine, signupSource, signupStateLabel,
} from './observeSchools'

describe('observeSchools', () => {
  it('says where a new school came from, as far as it is known', () => {
    expect(signupSource({ heardFrom: 'search', cameFrom: 'ofis' })).toBe('Google or another search · link: ofis')
    expect(signupSource({ heardFrom: null, cameFrom: 'letter' })).toBe('link: letter')
    for (const none of [{}, { heardFrom: null, cameFrom: null }, { heardFrom: 'a word from a newer server' }]) expect(signupSource(none)).toBeNull()
  })

  it('previews the same code the server makes', () => {
    expect(codeFromName('Greenhill Islamic School')).toBe('GREENHILLISLAMICSCHOOL')
    expect(codeFromName('École Sainte-Thérèse')).toBe('ECOLESAINTETHERESE')
    expect(codeFromName('Al-Zahra Institute')).toBe('ALZAHRAINSTITUTE')
  })

  it('checks names', () => {
    expect(schoolNameError('Greenhill Islamic School')).toBeNull()
    expect(schoolNameError(' x ')).toMatch(/2 to 120/)
    expect(schoolNameError('12 Oaks')).toMatch(/starting with a letter/)
  })

  it('skips blank admin rows and cleans the rest', () => {
    const rows = [blankAdmin(), { honorific: 'Mrs.' as const, firstName: ' Pat ', lastName: 'Principal', email: ' Pat@Example.COM ' }]
    expect(adminsToSend(rows)).toEqual([{ honorific: 'Mrs.', firstName: 'Pat', lastName: 'Principal', email: 'pat@example.com' }])
    expect(adminInviteError({ ...blankAdmin(), firstName: 'Pat', lastName: 'P', email: 'nope' })).toBe('Enter a valid email address.')
  })

  it('checks logo files and sums up admins', () => {
    expect(logoFileError({ type: 'image/gif', size: 10 })).toBe('Choose a PNG, JPEG or WebP image.')
    expect(logoFileError({ type: 'image/png', size: 6 * 1024 * 1024 })).toBe('That image is over 5 MB.')
    expect(logoFileError({ type: 'image/webp', size: 1000 })).toBeNull()
    expect(adminSummary(0, 0)).toBe('No administrator yet')
    expect(adminSummary(1, 2)).toBe('1 joined · 2 invited')
  })

  it('says what hiding a school does: a school that made itself keeps its own link', () => {
    expect(hiddenSchoolNote('founder')).toBe("A hidden school can't be signed up for; its administrators still invite people.")
    expect(hiddenSchoolNote('self_serve')).toBe('Hidden, this school can still be reached by its own link and by search.')
  })

  it('puts sign-ups into words', () => {
    expect((['code_sent', 'has_account', 'proven', 'created'] as const).map(signupStateLabel)).toEqual(['Code sent', 'Already had an account', 'Email proven', 'School created'])
    expect(signupCountsLine({ started: 12, proven: 8, created: 1 })).toBe('Last 7 days: 12 started, 8 proved their email, 1 made a school')
    expect(signupCountsLine({ started: 0, proven: 0, created: 0 })).toBe('Last 7 days: nobody')
  })
})
