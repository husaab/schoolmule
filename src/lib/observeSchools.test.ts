import { describe, expect, it } from 'vitest'
import {
  adminInviteError, adminSummary, adminsToSend, blankAdmin, codeFromName, logoFileError, schoolNameError,
} from './observeSchools'

describe('observeSchools', () => {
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
})
