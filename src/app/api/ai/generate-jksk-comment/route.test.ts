import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/server/aiSession', () => ({
  requireStaffSession: vi.fn(async () => ({ ok: true, session: { userId: 'u1', role: 'TEACHER', school: 'PLAYGROUND' } })),
}))

import { POST } from './route'

let prompt = ''

beforeEach(() => {
  prompt = ''
  process.env.OPENAI_API_KEY = 'test-key'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: { body: string }) => {
      prompt = JSON.parse(init.body).messages.find((m: { role: string }) => m.role === 'user').content
      return new Response(JSON.stringify({ choices: [{ message: { content: 'A comment.' } }] }), { status: 200 })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const post = (ratingScale: string, ratings: string[], gradeLevel = 'SK') =>
  POST(
    new Request('http://localhost/api/ai/generate-jksk-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' },
      body: JSON.stringify({
        studentName: 'Layla Haddad',
        gender: 'female',
        domainName: 'Mathematics',
        skills: ratings.map((rating, i) => ({ name: `Skill ${i + 1}`, rating })),
        ratingScale,
        gradeLevel,
        documentType: 'progress_report',
        term: 'Term 1',
      }),
    }) as never,
  )

const promptFor = async (...args: Parameters<typeof post>) => {
  expect((await post(...args)).status).toBe(200)
  return prompt
}

const DOING_WELL = 'The student is progressing well in this area.'
const MIXED = 'The student shows mixed progress in this area.'
const NEEDS_SUPPORT = 'The student needs additional support in this area.'
const EARLY = 'The student is making early progress in this area.'
const NOT_ASSESSED = 'The student has not yet been assessed in most areas.'

describe('generate-jksk-comment', () => {
  describe('the SK progress report (E, G, S, NI, NA)', () => {
    it('tells the model what each letter means', async () => {
      const sent = await promptFor('EGSNINA', ['E', 'G', 'S', 'NI', 'NA'])
      expect(sent).toContain('- Rating Scale: E (Excellent), G (Good), S (Satisfactory), NI (Needs Improvement), NA (Not Applicable)')
      expect(sent).toContain('Skill 1: Excellent\n  - Skill 2: Good\n  - Skill 3: Satisfactory\n  - Skill 4: Needs Improvement\n  - Skill 5: Not Applicable')
      expect(sent).toContain('Do NOT include the rating codes (E, G, S, NI, NA)')
    })

    it.each([
      [['E', 'E', 'G'], DOING_WELL],
      [['E', 'NI'], MIXED],
      [['S', 'S', 'S'], MIXED],
      [['NI', 'NI', 'S'], NEEDS_SUPPORT],
      [['NA', 'NA'], NOT_ASSESSED],
      // What wasn't taught says nothing about the child.
      [['E', 'NA', 'NA', 'NA'], DOING_WELL],
    ])('%j sets the tone: %s', async (ratings, tone) => {
      expect(await promptFor('EGSNINA', ratings)).toContain(tone)
    })
  })

  describe('the SK report card (E, P, DV, EM, NI, N/A)', () => {
    it('tells the model what each letter means', async () => {
      const sent = await promptFor('EPDVEMNI', ['E', 'P', 'DV', 'EM', 'NI', 'N/A'])
      expect(sent).toContain('- Rating Scale: E (Exemplary), P (Proficient), DV (Developing), EM (Emerging), NI (Needs Improvement), N/A (Not Assessed)')
      expect(sent).toContain('Skill 1: Exemplary\n  - Skill 2: Proficient\n  - Skill 3: Developing\n  - Skill 4: Emerging\n  - Skill 5: Needs Improvement\n  - Skill 6: Not Assessed')
      expect(sent).toContain('Do NOT include the rating codes (E, P, DV, EM, NI, N/A)')
    })

    it.each([
      [['E', 'P', 'P'], DOING_WELL],
      [['DV', 'DV'], MIXED],
      [['EM', 'EM', 'EM'], EARLY],
      [['NI', 'NI', 'DV'], NEEDS_SUPPORT],
      [['N/A'], NOT_ASSESSED],
    ])('%j sets the tone: %s', async (ratings, tone) => {
      expect(await promptFor('EPDVEMNI', ratings)).toContain(tone)
    })
  })

  describe('Junior Kindergarten reads as it did', () => {
    it.each([
      ['DBIN', ['D', 'D', 'D'], DOING_WELL],
      ['DBIN', ['D', 'I'], MIXED],
      ['DBIN', ['B', 'B'], EARLY],
      ['DBIN', ['I', 'I', 'B'], NEEDS_SUPPORT],
      ['DBIN', ['N'], NOT_ASSESSED],
      ['BGDVNI', ['DV', 'DV'], DOING_WELL],
      ['BGDVNI', ['BG', 'BG'], EARLY],
      ['BGDVNI', ['NI', 'NI'], NEEDS_SUPPORT],
    ])('%s %j', async (scale, ratings, tone) => {
      expect(await promptFor(scale, ratings, 'JK')).toContain(tone)
    })

    it('names its own letters', async () => {
      expect(await promptFor('DBIN', ['D', 'I'], 'JK')).toContain('- Rating Scale: D (Developing), B (Beginning), I (Improvement needed), N (Not Assessed)')
      expect(await promptFor('BGDVNI', ['DV'], 'JK')).toContain('- Rating Scale: BG (Beginning), DV (Developing), NI (Needs Improvement)')
    })
  })

  it('refuses a scale it does not know instead of guessing', async () => {
    expect((await post('ABC', ['A'])).status).toBe(400)
    expect(prompt).toBe('')
  })
})
