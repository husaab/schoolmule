import { describe, expect, it } from 'vitest'
import type { Transcript, TranscriptContents } from '@/services/types/highSchool'
import { boxLines, canIssue, fixOf, lookalikeLine, transcriptLine, waitingLine } from './transcript'

const row = { year: '2027', month: '01', level: '11', title: 'English', code: 'ENG3U', mark: '80', credit: '1.00', compulsory: 'X', note: '' }
const contents = (more: Partial<TranscriptContents> = {}): TranscriptContents => ({
  version: 1, student: { lastName: '', givenNames: '', oen: '', birthDate: null, enteredOn: null }, school: { name: '', number: '', boardName: '', boardNumber: '', principal: '' },
  rows: [row], totals: { credits: '1.00', compulsory: '1.00' }, boxes: { hours: { met: true, na: false }, literacy: { met: false, na: false }, online: { met: false, na: true }, financial_literacy: { met: false, na: true } }, diploma: null, ...more,
})
const transcript = (more: Partial<Transcript> = {}): Transcript => ({ mayIssue: true, why: null, contents: contents(), stamp: 's', problems: [], waiting: [], issues: [], ...more })

describe('a transcript in words', () => {
  it('counts what is on it', () => {
    expect(transcriptLine(contents())).toBe('1 course, 1 credit, 1 of them compulsory.')
    expect(transcriptLine(contents({ rows: [row, row], totals: { credits: '13.50', compulsory: '9.50' } }))).toBe('2 courses, 13.5 credits, 9.5 of them compulsory.')
    expect(transcriptLine(contents({ rows: [] }))).toBe('No courses on it yet.')
  })
  it('names the courses it waits for', () => {
    expect(waitingLine([])).toBeNull()
    expect(waitingLine(['ENG3U'])).toBe('ENG3U isn’t on it: its final marks aren’t locked yet.')
    expect(waitingLine(['ENG3U', 'MCR3U', 'SCH3U'])).toBe('ENG3U, MCR3U and SCH3U aren’t on it: their final marks aren’t locked yet.')
  })
  it('can be issued only when nothing is in the way', () => {
    expect(canIssue(transcript())).toBe(true)
    expect(canIssue(transcript({ mayIssue: false }))).toBe(false)
    expect(canIssue(transcript({ problems: [{ code: 'NO_OEN', message: '' }] }))).toBe(false)
  })
  it('knows where each problem is put right, and doesn’t guess for one it has never seen', () => {
    expect(fixOf({ code: 'NO_OEN', message: '' })).toBe('student')
    expect(fixOf({ code: 'NOTHING_YET', message: '' })).toBeNull()
    expect(fixOf({ code: 'SOMETHING_NEW', message: '' })).toBeNull()
  })
  it('says the boxes and the other record plainly', () => {
    expect(boxLines(contents()).map((b) => b.value)).toEqual(['Completed', 'Not yet', 'Doesn’t apply', 'Doesn’t apply'])
    expect(lookalikeLine({ recordId: 'r', studentId: 's', name: 'Sam', grade: '11', birthDate: '2010-04-05', year: '2026-2027', courses: 1 }, () => 'Apr 5, 2010')).toBe('Grade 11 in 2026-2027, born Apr 5, 2010, 1 course')
    expect(lookalikeLine({ recordId: 'r', studentId: 's', name: 'Sam', grade: null, birthDate: null, year: null, courses: 3 }, String)).toBe('3 courses')
  })
})
