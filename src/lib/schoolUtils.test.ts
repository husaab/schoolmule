// The search on /signup: the grid's schools by name, then schools that are
// not in the grid but answer the search.
import { describe, expect, it } from 'vitest'
import { searchSignupSchools, type SignupSchool } from './schoolUtils'

const listed: SignupSchool[] = [
  { schoolCode: 'CEDARTESTSCHOOL', name: 'Cedar Test School' },
  { schoolCode: 'MAPLEHILL', name: 'Maple Hill School' },
]
const maple: SignupSchool = { schoolCode: 'MAPLEGROVE', name: 'Maple Grove Academy', logoUrl: null }

describe('searchSignupSchools', () => {
  it('shows the whole grid, and nothing else, before anything is typed', () => {
    expect(searchSignupSchools(listed, '  ', [maple])).toEqual(listed)
  })

  it('puts the grid’s schools first and adds the ones found', () => {
    expect(searchSignupSchools(listed, 'MAPLE', [maple])).toEqual([listed[1], maple])
  })

  it('shows a school once when it is in both', () => {
    expect(searchSignupSchools(listed, 'maple', [{ ...listed[1], logoUrl: 'https://files.test/logo.png' }, maple])).toEqual([listed[1], maple])
  })

  it('leaves out an earlier search’s schools that no longer match', () => {
    expect(searchSignupSchools(listed, 'maple h', [maple])).toEqual([listed[1]])
  })

  it('falls back to the built-in name for a school without one', () => {
    expect(searchSignupSchools([{ schoolCode: 'PLAYGROUND', name: '' }], 'playground', [])).toHaveLength(1)
  })
})
