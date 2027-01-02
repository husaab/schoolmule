import { describe, expect, it } from 'vitest'
import { SCALE_PRESETS, checkGrading, letterFor, startingGrading } from '@/reportkit/grading'
import {
  addBand, addLevel, addScale, copyRating, editBand, editGrades, editLevel, editRating, exampleOf, gradesText, hasKindergarten, isChanged, moveLevel, orphanKey,
  percentShown, percentTyped, presetOf, problemsAt, problemsOf, ratingOrphanLine, removeBand, removeLevel, removeScale, replacementsOf, savedWords, sharedRule, skillCount,
  sourceLine, stripOf, tryMark, usesOfScale, withPreset,
} from './gradingPage'
import type { RatingOrphan } from '@/services/types/schoolGrading'

const start = startingGrading()
const letters = start.scales[0]
const preset = (key: string) => SCALE_PRESETS.find((p) => p.key === key)!

describe('grades in words', () => {
  it('joins runs of grades', () => {
    expect(gradesText(['1', '2', '3'])).toBe('Grades 1 to 3')
    expect(gradesText(['1', '2', '3', '5'])).toBe('Grades 1 to 3 and 5')
    expect(gradesText(['1', '2'])).toBe('Grades 1 and 2')
    expect(gradesText(['4'])).toBe('Grade 4')
    expect(gradesText([])).toBe('')
  })
})

describe('letters', () => {
  it('moves where a letter starts, and the letter beside it follows', () => {
    const a = letters.bands.find((b) => b.label === 'A')!
    const next = editBand(start, letters.id, a.id, { min: 80 })
    expect(problemsOf(next).map((p) => p.message)).toEqual(['Two letters start at 80%.'])
    const fixed = editBand(next, letters.id, letters.bands.find((b) => b.label === 'A-')!.id, { min: 78 })
    expect(letterFor(81, '1', fixed)).toBe('A')
  })

  it('asks for what a new letter is missing, and never hands on an id', () => {
    const added = addBand(start, letters.id)
    const row = added.scales[0].bands.at(-1)!
    expect(letters.bands.map((b) => b.id)).not.toContain(row.id)
    expect(problemsAt(problemsOf(added), `scale:${letters.id}`)).toContain('Every row of Letters needs a letter.')
    expect(removeBand(added, letters.id, row.id)).toEqual(start)
    expect(addBand(added, letters.id).scales[0].bands.at(-1)!.id).not.toBe(row.id)
  })

  it('reads a percent as it is typed', () => {
    expect(percentTyped('85%')).toBe(85)
    expect(percentTyped('')).toBeNaN()
    expect(percentShown(percentTyped(''))).toBe('')
  })

  it('a ready-made set keeps the id of a letter that was there, and gives none of them to another', () => {
    const next = withPreset(start, letters.id, preset('a-f'))
    const id = (g: typeof start, label: string) => g.scales[0].bands.find((b) => b.label === label)?.id
    expect(id(next, 'A')).toBe(id(start, 'A'))
    expect(letters.bands.map((b) => b.id)).not.toContain(id(next, 'F'))
    expect(next.below.enabled).toBe(false)
    expect(checkGrading(next).ok).toBe(true)
    expect(presetOf(next.scales[0], next.below)?.key).toBe('a-f')
    expect(presetOf(letters, start.below)?.key).toBe('ontario')
    expect(presetOf(editBand(start, letters.id, letters.bands[0].id, { min: 95 }).scales[0], start.below)).toBeNull()
  })

  it('a second set goes back to the first when it is removed', () => {
    const { grading, scaleId } = addScale(start)
    expect(checkGrading(grading).ok).toBe(true)
    const used = editRating(editGrades(grading, ['1', '2', '3'], { scaleId }), 'JK', 'report_card', { kind: 'letters', scaleId })
    expect(usesOfScale(used, scaleId)).toBe('Grades 1 to 3, JK report card')
    expect(usesOfScale(used, letters.id)).toBe('')
    const back = removeScale(used, scaleId)
    expect(back.scales).toHaveLength(1)
    expect(back.grades['1'].scaleId).toBe(letters.id)
    expect(back.kindergarten.JK.report_card.scaleId).toBe(letters.id)
    expect(removeScale(back, letters.id)).toBe(back)
  })

  it('draws the strip from 0 to 100 without a gap', () => {
    const parts = stripOf(letters, start.below)
    expect(parts[0]).toMatchObject({ label: 'R', share: 50, low: true })
    expect(parts.at(-1)).toMatchObject({ label: 'A+', share: 11 })
    expect(parts.reduce((n, p) => n + p.share, 0)).toBe(101)
  })

  it('tries a mark as it would be worded', () => {
    expect(tryMark('89.6', letters, start)).toBe('A+')
    expect(tryMark('89,4%', letters, start)).toBe('A')
    expect(tryMark('49.6', letters, start)).toBe('R')
    expect(tryMark('', letters, start)).toBeNull()
    expect(tryMark('140', letters, start)).toBeNull()
  })
})

describe('Grades 1 to 8', () => {
  it('shows one mark both ways', () => {
    expect(exampleOf('1', start)).toEqual({ report: 'A-', online: 'A-' })
    expect(exampleOf('4', start)).toEqual({ report: '82.4%', online: '82.4%' })
    const both = editGrades(start, ['4'], { report: 'both', online: 'percent' })
    expect(exampleOf('4', both)).toEqual({ report: 'A- (82.4%)', online: '82.4%' })
  })

  it('says when grades differ', () => {
    expect(sharedRule(start, ['1', '2'], 'report')).toBe('letter')
    expect(sharedRule(start, ['1', '4'], 'report')).toBeNull()
  })
})

describe('JK and SK', () => {
  const levels = start.kindergarten.JK.progress_report.levels

  it('adds, edits, moves and removes a rating', () => {
    const more = addLevel(levels)
    const added = more.at(-1)!
    expect(levels.map((l) => l.id)).not.toContain(added.id)
    expect(editLevel(more, added.id, { code: 'X' }).at(-1)!.code).toBe('X')
    expect(moveLevel(levels, levels[1].id, -1).map((l) => l.id)).toEqual([levels[1].id, levels[0].id, ...levels.slice(2).map((l) => l.id)])
    expect(moveLevel(levels, levels[0].id, -1)).toBe(levels)
    expect(removeLevel(more, added.id)).toEqual(levels)
  })

  it('copies ratings without renaming the ones already given', () => {
    const next = copyRating(start, { grade: 'JK', docType: 'progress_report' }, { grade: 'SK', docType: 'progress_report' })
    const was = start.kindergarten.SK.progress_report.levels
    const is = next.kindergarten.SK.progress_report.levels
    expect(is.map((l) => l.code)).toEqual(levels.map((l) => l.code))
    for (const l of is) expect(was.find((x) => x.id === l.id)?.code ?? l.code).toBe(l.code)
    expect(next.kindergarten.JK).toEqual(start.kindergarten.JK)
  })

  it('counts skills and knows a school without Kindergarten', () => {
    const facts = { jkStudents: 0, skStudents: 0, jkProgressSkills: 0, jkCardSkills: 0, skProgressSkills: 0, skCardSkills: 0 }
    expect(hasKindergarten(facts)).toBe(false)
    expect(hasKindergarten({ ...facts, skCardSkills: 3 })).toBe(true)
    expect(skillCount({ ...facts, skCardSkills: 3 }, 'SK', 'report_card')).toBe(3)
  })
})

describe('saving', () => {
  const orphans: RatingOrphan[] = [
    { grade: 'JK', documentType: 'progress_report', rating: 'B', count: 422 },
    { grade: 'JK', documentType: 'progress_report', rating: 'I', count: 1 },
  ]

  it('asks about every rating before it answers', () => {
    expect(ratingOrphanLine(orphans[0])).toBe('JK progress report: B, given 422 times')
    expect(ratingOrphanLine(orphans[1])).toBe('JK progress report: I, given once')
    expect(replacementsOf(orphans, { [orphanKey(orphans[0])]: 'D' })).toBeNull()
    expect(replacementsOf(orphans, { [orphanKey(orphans[0])]: 'D', [orphanKey(orphans[1])]: null })).toEqual({ 'JK:progress_report': { B: 'D', I: null } })
  })

  it('knows a change from none', () => {
    expect(isChanged(startingGrading(), start)).toBe(false)
    expect(isChanged(editGrades(start, ['1'], { report: 'both' }), start)).toBe(true)
  })

  it('says where the grading comes from', () => {
    expect(sourceLine({ savedBy: null, fromYear: null }, null)).toBe('Nobody at your school has changed this yet.')
    expect(sourceLine({ savedBy: 'Amal Karim', fromYear: null }, 'January 2, 2027')).toBe('Last changed by Amal Karim on January 2, 2027.')
    expect(sourceLine({ savedBy: 'Amal Karim', fromYear: '2025–2026' }, 'May 1, 2026')).toBe('Carried over from 2025–2026.')
    expect(savedWords(0)).toBe('Grading saved')
    expect(savedWords(1)).toBe('Grading saved, and 1 rating changed with it')
  })
})
