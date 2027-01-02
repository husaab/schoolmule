import { describe, expect, it } from 'vitest'
import type { CourseAttempt, DiplomaProgress } from '@/services/types/highSchool'
import { attemptStatus, byYear, correctionWords, countsWords, coursesLine, earnedWords, missedWords, leftToDo, priorDraft, priorInput, priorProblem, progressLine, schoolYearOf } from './highSchoolRecord'

const attempt = (o: Partial<CourseAttempt> = {}): CourseAttempt => ({
  attemptId: 'a1', source: 'class', classId: 'c1', code: 'ENL1W', title: 'English', grade: '9', courseType: 'W', subjectArea: 'english', isMinistry: true, creditValue: 1, creditEarned: 1,
  online: false, span: 'semester', status: 'completed', startedOn: '2026-09-08', endedOn: '2027-01-31', completedOn: '2027-01-31', mark: 82, compulsoryCredits: null, countsAs: null, fits: [],
  substitution: false, otherSchool: null, reason: null, locked: true, corrections: 0, markCorrected: false, transcriptNotes: [], ...o,
})
const progress = (o: Partial<DiplomaProgress> = {}): DiplomaProgress => ({
  rules: { from: 2024, label: '', compulsory: 17 }, credits: { needed: 30, earned: 18, left: 12 }, compulsory: { needed: 17, left: 9, granted: 0, slots: [] },
  other: [{ id: 'hours', label: 'Community involvement hours', needed: 40, done: 12.5, met: false, how: null, metOn: null }, { id: 'literacy', label: 'Literacy', met: true, how: null, metOn: null }],
  substitutions: { used: 0, allowed: 3 }, repeated: [], ready: false, certificateReady: false, scholarTotal: null, ...o,
})

describe('progress in words', () => {
  it('says what is earned and what is left', () => {
    expect(progressLine(progress())).toBe('18 of 30 credits. 9 compulsory credits to go.')
    expect(progressLine(progress({ compulsory: { needed: 17, left: 0.5, granted: 0, slots: [] } }))).toContain('half a compulsory credit to go.')
    expect(progressLine(progress({ compulsory: { needed: 17, left: 0, granted: 0, slots: [] } }))).toContain('Every compulsory credit is earned.')
    expect(leftToDo(progress())).toEqual(['12 credits', '27.5 community hours'])
  })
})

describe('a course on the record', () => {
  it('says where it stands', () => {
    const label = (o: Partial<CourseAttempt>, repeated: string[] = []) => attemptStatus(attempt(o), repeated).label
    expect([label({}), label({}, ['a1']), label({ status: 'failed', creditEarned: 0 }), label({ status: 'enrolled', creditEarned: 0 }), label({ status: 'left', creditEarned: 0 }), label({ source: 'equivalent' })])
      .toEqual(['Passed', 'Repeated: counted once', 'No credit', 'Taking it now', 'Left: to decide', 'Granted'])
    expect([earnedWords(attempt()), earnedWords(attempt({ status: 'failed', creditEarned: 0 })), earnedWords(attempt({ status: 'enrolled', creditEarned: 0 }))]).toEqual(['1 credit', 'No credit', ''])
  })
  it('is listed under its school year, without the ones that left nothing to record', () => {
    expect([schoolYearOf('2026-09-01'), schoolYearOf('2027-08-31'), schoolYearOf(null)]).toEqual(['2026–2027', '2026–2027', 'No date'])
    const list = byYear([attempt(), attempt({ attemptId: 'a2', completedOn: '2025-06-25' }), attempt({ attemptId: 'a3', status: 'void' })])
    expect(list.map((y) => [y.year, y.attempts.map((a) => a.attemptId)])).toEqual([['2026–2027', ['a1']], ['2024–2025', ['a2']]])
  })
  it('words a correction', () => {
    expect(correctionWords({ mark: 48, status: 'failed', credit_earned: 0 }, { mark: 52, status: 'completed', credit_earned: 1 })).toBe('Mark 48 to 52, credit 0 to 1')
    expect(correctionWords({ transcript_notes: '' }, { transcript_notes: 'F' })).toBe('Transcript note none to F')
    expect(correctionWords({ counts_as: null }, { counts_as: 'arts' })).toBe('What it counts toward')
    expect(correctionWords({ other_school: null }, { other_school: 'Example Secondary School' })).toBe('Its details')
  })
})

describe('credits from before', () => {
  const transfer = { ...priorDraft(null), code: 'eng2d', mark: '78', completedOn: '2026-06-25', otherSchool: 'Example High School' }
  it('checks and sends a course from another school', () => {
    expect(priorProblem(transfer)).toBeNull()
    expect(priorInput(transfer)).toEqual({ source: 'transfer', completedOn: '2026-06-25', otherSchool: 'Example High School', code: 'ENG2D', mark: 78, online: false })
    expect(priorProblem({ ...transfer, code: 'English' })).toContain('Ministry course code')
    expect(priorProblem({ ...transfer, mark: '78.5' })).toContain('whole number')
  })
  it('checks and sends equivalent credits', () => {
    const granted = { ...priorDraft(null), source: 'equivalent' as const, credits: '16', compulsoryCredits: '12', completedOn: '2026-09-08' }
    expect(priorProblem(granted)).toBeNull()
    expect(priorInput(granted)).toEqual({ source: 'equivalent', completedOn: '2026-09-08', otherSchool: '', credits: 16, compulsoryCredits: 12 })
    expect(priorProblem({ ...granted, compulsoryCredits: '17' })).toContain('part of the credits')
    expect(priorProblem({ ...granted, credits: '1.3' })).toContain('in halves')
  })

  it('tells a family what is finished, and what was missed', () => {
    const at = (status: CourseAttempt['status'], markToCome = false) => ({ ...attempt({ status }), markToCome })
    expect(coursesLine([])).toBe('No courses yet.')
    expect(coursesLine([at('enrolled')])).toBe('Taking 1 course now.')
    expect(coursesLine([at('completed'), at('failed'), at('withdrawn'), at('enrolled')])).toBe('2 courses finished, 1 now.')
    expect(attemptStatus(at('enrolled', true)).label).toBe('Mark to come')
    const course = { classId: 'c', code: 'ENG3U', title: 'English', missed: 3, late: 2, total: 41 }
    expect(missedWords(course)).toBe('Missed 3 of 41 classes, late twice')
    expect(missedWords({ ...course, missed: 0, late: 0 })).toBe('None missed')
    expect(missedWords({ ...course, missed: 0, late: 3 })).toBe('None missed, late 3 times')
    expect(missedWords({ ...course, missed: 0, late: 0, total: 0 })).toBe('No attendance yet')
  })

  it('says what a course counts as', () => {
    const slot = (label: string) => ({ progress: progress({ compulsory: { needed: 17, left: 9, granted: 0, slots: [{ id: 'x', label, needed: 1, earned: 1, courses: ['a1'] }] } }) })
    expect(countsWords(slot('English, Grade 11'), attempt())).toBe('Counts as English, Grade 11')
    expect(countsWords(slot('One more STEM credit (business, science)'), attempt({ substitution: true }))).toBe('Substituted for one more STEM credit')
    expect(countsWords(slot('Arts'), attempt({ attemptId: 'other' }))).toBeNull()
  })
})
