// What the Report Cards page shows a school with Grades 9 to 12, and that
// every other school's two pages stay as they were.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const services = vi.hoisted(() => ({
  getReportingPeriods: vi.fn(), getReportCardReadiness: vi.fn(), getTermsBySchool: vi.fn(), getReportCardCommentsStatus: vi.fn(),
}))
vi.mock('@/services/highSchoolService', () => services)
vi.mock('@/services/termService', () => services)
vi.mock('@/services/progressReportService', () => ({ deleteBulkProgressReports: vi.fn(), deleteProgressReport: vi.fn(), getProgressReportsByTermAndSchool: vi.fn(), getSignedProgressReportUrl: vi.fn() }))
vi.mock('@/services/reportCardService', () => ({
  deleteBulkReportCards: vi.fn(), deleteReportCard: vi.fn(), getGeneratedReportCards: vi.fn(), getSignedReportCardUrl: vi.fn(),
  getReportCardCommentsStatus: services.getReportCardCommentsStatus,
}))

import { HIGH_SCHOOL_REPORT_CARDS, PROGRESS_REPORTS, REPORT_CARDS } from './reportDocs'
import { COMMENTS_IN, MARKS_LOCKED } from '@/lib/reportRoster'
import { ALL_GRADES, ELEMENTARY_GRADES, SECONDARY_GRADES } from '@/lib/grades'

describe('reports by grade', () => {
  beforeEach(() => vi.clearAllMocks())

  it('splits the grades: JK to 8 on the pages they always had, 9 to 12 on report cards alone', () => {
    for (const doc of [REPORT_CARDS, PROGRESS_REPORTS]) expect(ALL_GRADES.filter(doc.hasGrade)).toEqual([...ELEMENTARY_GRADES])
    expect(ALL_GRADES.filter(HIGH_SCHOOL_REPORT_CARDS.hasGrade)).toEqual([...SECONDARY_GRADES])
    // A student without a grade stays where they were.
    expect([REPORT_CARDS.hasGrade(''), HIGH_SCHOOL_REPORT_CARDS.hasGrade('')]).toEqual([true, false])
  })

  it('goes by term below Grade 9, and never asks for reporting periods', async () => {
    services.getTermsBySchool.mockResolvedValue({ status: 'success', data: [{ termId: 't1', name: 'Term 1', isActive: true, school: 'X' }] })
    services.getReportCardCommentsStatus.mockResolvedValue({ status: 'success', data: [] })
    const [term] = await REPORT_CARDS.periods('X')
    expect(term).toEqual({ id: 't1', name: 'Term 1', isActive: true })
    await REPORT_CARDS.readiness!.load(term)
    expect(services.getReportCardCommentsStatus).toHaveBeenCalledWith('Term 1')
    expect(PROGRESS_REPORTS.readiness).toBeUndefined()
    expect(services.getReportingPeriods).not.toHaveBeenCalled()
  })

  it('goes by reporting period from Grade 9, opening on the one whose cards go home next', async () => {
    services.getReportingPeriods.mockResolvedValue([
      { periodId: 'p1', name: 'Semester 1 Midterm', issuedOn: '2000-01-01' },
      { periodId: 'p2', name: 'Semester 1 Final', issuedOn: '2999-01-01' },
      { periodId: 'p3', name: 'Semester 2 Final', issuedOn: '2999-06-01' },
    ])
    services.getReportCardReadiness.mockResolvedValue([])
    const periods = await HIGH_SCHOOL_REPORT_CARDS.periods('X')
    expect(periods.map((p) => [p.name, p.isActive])).toEqual([['Semester 1 Midterm', false], ['Semester 1 Final', true], ['Semester 2 Final', false]])
    await HIGH_SCHOOL_REPORT_CARDS.readiness!.load(periods[1])
    expect(services.getReportCardReadiness).toHaveBeenCalledWith('p2')
  })
})

describe('what a report card waits for', () => {
  const some = { studentId: 's', total: 3, complete: 1, missing: ['ENL1W English', 'MTH1W Mathematics'].map((subject) => ({ classId: subject, subject, teacherName: null })) }

  it('a missing comment prints blank; a mark that is not locked stops the card', () => {
    expect([COMMENTS_IN.required, MARKS_LOCKED.required]).toEqual([false, true])
    expect(COMMENTS_IN.gap(some)).toBe('Comments missing in ENL1W English and MTH1W Mathematics')
    expect(MARKS_LOCKED.gap(some)).toBe('Marks not locked in ENL1W English and MTH1W Mathematics')
    expect(MARKS_LOCKED.gap({ ...some, complete: 0 })).toBe('No marks locked yet')
    expect(MARKS_LOCKED.gapsNote(1)).toMatch(/^1 ticked student has marks that aren't locked yet\. Their report card can't be made/)
    expect(MARKS_LOCKED.gapsNote(2)).toMatch(/^2 ticked students have marks that aren't locked yet\. Their report cards can't be made/)
  })
})
