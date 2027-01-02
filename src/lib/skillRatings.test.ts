import { describe, expect, it } from 'vitest'
import { startingGrading } from '@/reportkit/grading'
import { isOffScale, ratingWords, ratingsLegend, ratingsToLeaveOut, requestedRatings, skillRatingsLine, skillRatingsOf, toneGuidance, typedRating } from './skillRatings'

const start = startingGrading()
const jk = skillRatingsOf(start, 'JK', 'progress_report')
const percent = { ...start, kindergarten: { ...start.kindergarten, JK: { ...start.kindergarten.JK, report_card: { ...start.kindergarten.JK.report_card, kind: 'percent' as const } } } }

describe('what a teacher can give', () => {
  it('names the school’s ratings', () => {
    expect(skillRatingsLine(jk)).toBe('D / B / I / N')
    expect(skillRatingsLine(skillRatingsOf(start, 'SK', 'report_card'))).toBe('E / P / DV / EM / NI / N/A')
    expect(skillRatingsOf(percent, 'JK', 'report_card')).toBe('percent')
    expect(skillRatingsLine('percent')).toBe('0 to 100%')
  })

  it('takes a percentage as it is typed, and nothing over 100', () => {
    expect(typedRating('85%')).toBe('85')
    expect(typedRating('085')).toBe('85')
    expect(typedRating('')).toBe('')
    expect(typedRating('850')).toBeNull()
  })

  it('knows a rating from before the scale changed', () => {
    expect(isOffScale('', jk)).toBe(false)
    expect(isOffScale('D', jk)).toBe(false)
    expect(isOffScale('XX', jk)).toBe(true)
    expect(isOffScale('D', 'percent')).toBe(true)
    expect(isOffScale('85', 'percent')).toBe(false)
  })
})

describe('the AI comment', () => {
  it('reads the school’s ratings, and the names older gradebooks send', () => {
    expect(requestedRatings(undefined, 'DBIN')).toEqual(jk)
    expect(requestedRatings('percent', undefined)).toBe('percent')
    expect(requestedRatings([{ value: ' M ', label: 'Mastered', tone: 'strong' }, { value: 'X', tone: 'shouting' }, null, { label: 'no code' }], undefined)).toEqual([
      { value: 'M', label: 'Mastered', tone: 'strong' },
      { value: 'X', label: '', tone: 'steady' },
    ])
    expect(requestedRatings([], undefined)).toBeNull()
    expect(requestedRatings(undefined, 'constructor')).toBeNull()
  })

  it('words them', () => {
    expect(ratingsLegend([{ value: 'M', label: 'Mastered', tone: 'strong' }, { value: 'X', label: '', tone: 'steady' }])).toBe('M (Mastered), X')
    expect(ratingWords(jk, 'D')).toBe('Developing')
    expect(ratingWords('percent', '85')).toBe('85%')
    expect(ratingsToLeaveOut('percent')).toBe('any percentage')
    expect(ratingsToLeaveOut(jk)).toBe('the rating codes (D, B, I, N)')
  })

  it('sets the tone from what each rating means', () => {
    expect(toneGuidance(jk, ['D', 'D', 'D', 'I'])).toMatch(/progressing well/)
    expect(toneGuidance(jk, ['D', 'I'])).toMatch(/mixed progress/)
    expect(toneGuidance(jk, ['I', 'I', 'B'])).toMatch(/additional support/)
    expect(toneGuidance(jk, ['B', 'B'])).toMatch(/early progress/)
    expect(toneGuidance(jk, ['N', ''])).toMatch(/not yet been assessed/)
    expect(toneGuidance('percent', ['92', '85'])).toMatch(/progressing well/)
    expect(toneGuidance('percent', ['40', '55'])).toMatch(/additional support/)
  })
})
