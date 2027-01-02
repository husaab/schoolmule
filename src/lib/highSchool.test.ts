import { describe, expect, it } from 'vitest'
import type { HighSchoolSettings } from '@/services/types/highSchool'
import { creditStanding, highSchoolInput, highSchoolProblem } from './highSchool'

const settings = (over: Partial<HighSchoolSettings> = {}): HighSchoolSettings => ({
  enabled: true, topGrade: '12', ministrySchoolNumber: '123456', boardName: null, boardNumber: null, familiesSee: 'emailed',
  credits: { granted: false, requestedAt: null, periods: [] }, ...over,
})

describe('School Settings → High school', () => {
  it('opens on Grade 12 for a school that never chose', () => {
    expect(highSchoolInput(settings({ enabled: false, topGrade: null, ministrySchoolNumber: null }))).toEqual({
      enabled: false, topGrade: '12', ministrySchoolNumber: '', boardName: '', boardNumber: '', familiesSee: 'emailed',
    })
  })

  it('checks the two numbers only when they are given', () => {
    const form = highSchoolInput(settings())
    expect(highSchoolProblem(form)).toBeNull()
    expect(highSchoolProblem({ ...form, ministrySchoolNumber: '', boardNumber: '' })).toBeNull()
    expect(highSchoolProblem({ ...form, ministrySchoolNumber: '12345' })).toMatch(/6 digits/)
    expect(highSchoolProblem({ ...form, boardNumber: 'B12' })).toMatch(/board number/)
  })

  it('offers to ask for credits only once there is a Ministry number, and only once', () => {
    expect(creditStanding(settings())).toMatchObject({ title: 'Ontario credits are off', canAsk: true })
    expect(creditStanding(settings({ ministrySchoolNumber: null })).canAsk).toBe(false)
    expect(creditStanding(settings({ credits: { granted: false, requestedAt: '2027-01-02T10:00:00Z', periods: [] } }))).toMatchObject({ title: 'Waiting for SchoolMule', canAsk: false })
  })

  it('says since when credits are on, and that earned ones stay after they end', () => {
    const on = creditStanding(settings({ credits: { granted: true, requestedAt: null, periods: [{ grantedOn: '2026-09-01', endedOn: null }] } }))
    expect(on).toMatchObject({ title: 'Ontario credits are on', canAsk: false })
    expect(on.text).toContain('September 1, 2026')
    const ended = creditStanding(settings({ credits: { granted: false, requestedAt: null, periods: [{ grantedOn: '2025-09-01', endedOn: '2026-06-30' }] } }))
    expect(ended.text).toMatch(/^Credits earned up to June 30, 2026 stay valid/)
  })
})
