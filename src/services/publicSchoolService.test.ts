// The public school lookups: one school by its link, and the search.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findSchoolBySlug, searchSchools } from './publicSchoolService'

const row = { code: 'MAPLEGROVE', slug: 'maplegrove', name: 'Maple Grove Academy', logoUrl: null }
const maple = { schoolCode: 'MAPLEGROVE', name: 'Maple Grove Academy', logoUrl: null, topGrade: null }
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })
const fetchMock = vi.fn()

describe('public school lookups', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('finds a school by its link', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'success', data: row }))
    expect(await findSchoolBySlug('maplegrove')).toEqual(maple)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/public\/schools\/by-slug\/maplegrove$/)
  })

  it('is null for a link no school has, and throws when it can’t tell', async () => {
    fetchMock.mockResolvedValue(answer(404, { status: 'failed', code: 'SCHOOL_NOT_FOUND' }))
    expect(await findSchoolBySlug('nosuchschool')).toBeNull()
    fetchMock.mockResolvedValue(answer(500, {}))
    await expect(findSchoolBySlug('maplegrove')).rejects.toThrow('500')
    fetchMock.mockResolvedValue(answer(200, {}))
    await expect(findSchoolBySlug('maplegrove')).rejects.toThrow()
  })

  it('keeps what was typed inside its own part of the address', async () => {
    fetchMock.mockResolvedValue(answer(404, {}))
    await findSchoolBySlug('../schools?x=1')
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/by-slug\/\.\.%2Fschools%3Fx%3D1$/)
    fetchMock.mockResolvedValue(answer(200, { data: [row] }))
    expect(await searchSchools('Maple & Grove')).toEqual([maple])
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/public\/schools\/find\?q=Maple%20%26%20Grove$/)
  })
})
