// Bringing in a school's own lists: what each screen says and allows.
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import {
  FIELDS, IMPORT_KINDS, KIND_CHOICES, PROBLEM_CODES, SAMPLE_ROWS, alreadyHere, canUndo, checkBlocker, checkChanges, checkFiles, checkIsOld, columnName, columnNote, columnTitle, doneProblems, dropFailure, failureText,
  fieldGroups, fieldLabel, headingRows, importBlocker, importState, importWhen, inviteAll, invitesLine, invitingLine, keepPlaces, keptInOrder, keptReason, leftOutCount, listCounts, lookToo, lookTwice, namesAreWritten, noteText,
  problemAdvice, problemText, problemTotals, readings, rowCounts, rowsIn, sampleOf, sectionKept, sendTo, sheetDoubts, sheetNotes, sheetSays, skippedLine, sheetTitle, splitProblems, stillNeeded, summaryLine, undoFailure,
  unreadBySheet, valueChoices, withPatch, yearNote,
} from './listImport'
import { gradesUpTo } from './grades'
import type { ImportCheck, ImportColumn, ImportInvites, ImportProblem, ImportSheet } from '@/services/types/listImport'

const column = (index: number, mappedTo: string | null, over: Partial<ImportColumn> = {}): ImportColumn => ({
  index, heading: `Column ${index}`, type: 'text', filled: 142, distinct: 100, mappedTo, confidence: mappedTo ? 0.95 : null, ...over,
})

const sheet = (over: Partial<ImportSheet> = {}): ImportSheet => ({
  sheetId: 's1', fileName: 'Students 2026.xlsx', sheetName: 'Sheet1', kind: 'students', kindSource: 'ai', rowCount: 142,
  columns: [column(0, 'name'), column(1, 'grade')], valueMaps: {}, sampleRows: [], fields: [], ...over,
})
const staff = (over: Partial<ImportSheet> = {}) =>
  sheet({ sheetId: 's2', fileName: 'Staff.csv', sheetName: null, kind: 'staff', rowCount: 9, columns: [column(0, 'fullName'), column(1, 'email')], ...over })

describe('kinds and fields', () => {
  it('offers the four kinds and leaving a sheet out', () => {
    expect(KIND_CHOICES).toEqual([
      { id: 'students', label: 'Students' },
      { id: 'staff', label: 'Staff' },
      { id: 'parents', label: 'Parents' },
      { id: 'classes', label: 'Classes' },
      { id: 'skip', label: 'Skip this sheet' },
    ])
  })

  it('has the fields the server takes for each kind', () => {
    expect(FIELDS.students.map((f) => f.key)).toEqual([
      'firstName', 'lastName', 'name', 'grade', 'section', 'gender', 'dateOfBirth', 'oen', 'studentEmail', 'homeroomTeacher',
      'address', 'healthCardNumber', 'medicalNotes', 'emergencyContact',
      'motherName', 'motherEmail', 'motherPhone', 'fatherName', 'fatherEmail', 'fatherPhone',
    ])
    expect(FIELDS.staff.map((f) => f.key)).toEqual(['firstName', 'lastName', 'fullName', 'email', 'role', 'title'])
    expect(FIELDS.classes.map((f) => f.key)).toEqual(['subject', 'grade', 'teacher', 'section'])
  })

  it('names every field once per kind, so no two choices read the same', () => {
    for (const kind of IMPORT_KINDS) {
      const labels = FIELDS[kind].map((f) => f.label)
      expect(new Set(labels).size, kind).toBe(labels.length)
    }
    expect(fieldLabel('students', 'motherEmail')).toBe("Mother's email")
    expect(fieldLabel('staff', 'email')).toBe('Email')
    expect(fieldLabel('students', 'section')).toBe('Class section')
  })

  it('shows a field it has never heard of by its key, rather than hiding it', () => {
    expect(fieldLabel('students', 'busRoute')).toBe('Bus route')
  })

  it('groups the parents’ fields apart from the student’s, and keeps the short lists whole', () => {
    expect(fieldGroups('students').map((g) => g.label)).toEqual(['Student', 'Mother or first parent', 'Father or second parent'])
    expect(fieldGroups('students').flatMap((g) => g.fields)).toHaveLength(FIELDS.students.length)
    expect(fieldGroups('staff')).toEqual([{ label: null, fields: FIELDS.staff }])
  })
})

describe('what a sheet still needs', () => {
  it('a student needs a grade, and a name in one column or two', () => {
    expect(stillNeeded('students', [])).toEqual(["the student's name", 'the grade'])
    expect(stillNeeded('students', [column(0, 'name')])).toEqual(['the grade'])
    expect(stillNeeded('students', [column(0, 'firstName'), column(1, 'grade')])).toEqual(['the last name'])
    expect(stillNeeded('students', [column(0, 'lastName'), column(1, 'grade')])).toEqual(['the first name'])
    expect(stillNeeded('students', [column(0, 'firstName'), column(1, 'lastName'), column(2, 'grade')])).toEqual([])
  })

  it('staff need a name and an email; a class its subject, grade and teacher', () => {
    expect(stillNeeded('staff', [column(0, 'fullName')])).toEqual(['the email'])
    expect(stillNeeded('staff', [column(0, 'firstName'), column(1, 'lastName'), column(2, 'email')])).toEqual([])
    expect(stillNeeded('classes', [column(0, 'subject')])).toEqual(['the grade', 'the teacher'])
  })

  it('says it in one line on the sheet', () => {
    expect(sheetSays(sheet())).toBeNull()
    expect(sheetSays(sheet({ kind: 'skip', columns: [] }))).toBeNull()
    expect(sheetSays(sheet({ kind: 'unknown' }))).toBe('Choose what this sheet holds, or skip it.')
    expect(sheetSays(sheet({ columns: [] }))).toBe("Still needed: a column for the student's name and one for the grade.")
    expect(sheetSays(staff({ columns: [column(0, 'fullName')] }))).toBe('Still needed: a column for the email.')
    expect(sheetSays(sheet({ kind: 'classes', columns: [] }))).toBe('Still needed: a column for the subject, one for the grade and one for the teacher.')
  })
})

describe('whether the lists can be checked', () => {
  it('yes, once every sheet that stays has what it needs', () => {
    expect(checkBlocker([sheet(), staff()])).toBeNull()
    expect(checkBlocker([sheet(), staff({ kind: 'skip', columns: [] })])).toBeNull()
  })

  it('no, and which sheet is why', () => {
    expect(checkBlocker([])).toBe('There is nothing to check.')
    expect(checkBlocker([sheet({ kind: 'skip' }), staff({ kind: 'skip' })])).toBe('Every sheet is set to be skipped. Choose what at least one of them holds.')
    expect(checkBlocker([sheet(), staff({ kind: 'unknown' })])).toBe('Staff.csv: Choose what this sheet holds, or skip it.')
    expect(checkBlocker([sheet({ columns: [column(0, 'name')] }), staff()])).toBe('Students 2026.xlsx: Still needed: a column for the grade.')
    // Alone, the sheet doesn't need naming.
    expect(checkBlocker([sheet({ columns: [column(0, 'name')] })])).toBe('Still needed: a column for the grade.')
    expect(checkBlocker([sheet({ kind: 'unknown' }), staff({ columns: [] })])).toBe('2 sheets still need something. Look for the notes above.')
  })
})

describe('sheet titles', () => {
  it('are the file, with the sheet when the workbook has several or its name says something', () => {
    const one = sheet()
    expect(sheetTitle(one, [one, staff()])).toBe('Students 2026.xlsx')
    expect(sheetTitle(staff(), [staff()])).toBe('Staff.csv')
    const grade4 = sheet({ sheetId: 's3', sheetName: 'Grade 4' })
    expect(sheetTitle(grade4, [grade4])).toBe('Students 2026.xlsx, Grade 4')
    expect(sheetTitle(one, [one, grade4])).toBe('Students 2026.xlsx, Sheet1')
  })
})

describe('a column', () => {
  it('goes by its heading, or its letter in the spreadsheet', () => {
    expect(columnName({ heading: ' Student  Name ', index: 0 })).toBe('Student Name')
    expect(columnName({ heading: '', index: 2 })).toBe('Column C')
    expect(columnName({ heading: null, index: 27 })).toBe('Column AB')
  })

  it('a heading that is a whole paragraph is cut short, and kept whole to point at', () => {
    const long = `Please write the ${'very '.repeat(30)}full name`
    expect(columnName({ heading: long, index: 0 })).toHaveLength(80)
    expect(columnName({ heading: long, index: 0 })).toMatch(/^Please write the very .*…$/)
    expect(columnTitle({ heading: long, index: 0 })).toBe(long)
    expect(columnTitle({ heading: 'x'.repeat(80), index: 0 })).toBeUndefined()
    expect(columnTitle({ heading: null, index: 0 })).toBeUndefined()
    // Never in the middle of a character.
    expect(columnName({ heading: '👩'.repeat(100), index: 0 })).toBe(`${'👩'.repeat(79)}…`)
  })

  it('says what is in it', () => {
    expect(columnNote(column(0, null, { type: 'email' }))).toBe('142 filled · email addresses')
    expect(columnNote(column(0, null, { type: 'postal_code' }))).toBe('142 filled · postal codes')
    expect(columnNote(column(0, null, { distinct: 10 }))).toBe('142 filled · 10 different values')
    expect(columnNote(column(0, null, { distinct: 1 }))).toBe('142 filled · all the same')
    expect(columnNote(column(0, null, { filled: 3, distinct: 3 }))).toBe('3 filled')
    expect(columnNote(column(0, null, { filled: 1200, distinct: 1200, type: 'something_new' }))).toBe('1,200 filled')
    expect(columnNote(column(0, null, { filled: 0, distinct: 0, type: 'text' }))).toBe('Empty')
  })

  it('is worth a look when we weren’t sure where it goes', () => {
    expect(lookTwice(column(0, 'name', { confidence: 0.5 }))).toBe(true)
    expect(lookTwice(column(0, 'name', { confidence: 0.9 }))).toBe(false)
    expect(lookTwice(column(0, 'name', { confidence: null }))).toBe(false)
    expect(lookTwice(column(0, null, { confidence: 0.1 }))).toBe(false)
  })

  it('and so is a grade or a role we couldn’t read: the sheet counts them together', () => {
    const doubtful = column(0, 'name', { confidence: 0.5 })
    const grades = { grade: { 'Gr. 9': null, K: null, 'Gr. 4': '4' } }
    expect(sheetDoubts(sheet())).toBeNull()
    expect(sheetDoubts(sheet({ columns: [doubtful, column(1, 'grade')] }))).toBe("Worth a look before you go on: 1 column we're not sure about.")
    expect(sheetDoubts(sheet({ valueMaps: grades }))).toBe("Worth a look before you go on: 2 grades we couldn't read.")
    expect(sheetDoubts(sheet({ columns: [doubtful, column(1, 'grade')], valueMaps: grades }))).toBe("Worth a look before you go on: 1 column we're not sure about and 2 grades we couldn't read.")
    expect(sheetDoubts(sheet({ columns: [doubtful, { ...doubtful, index: 2 }, column(1, 'grade')], valueMaps: { grade: { K: null } } }))).toBe("Worth a look before you go on: 2 columns we're not sure about and 1 grade we couldn't read.")
    expect(sheetDoubts(staff({ columns: [column(0, 'fullName'), column(1, 'email'), column(2, 'role')], valueMaps: { role: { Registrar: null } } })))
      .toBe("Worth a look before you go on: 1 role we couldn't read.")
    // A gender is left blank when it can't be read, which holds nobody up.
    expect(sheetDoubts(sheet({ columns: [column(0, 'name'), column(1, 'grade'), column(2, 'gender')], valueMaps: { gender: { X: null } } }))).toBeNull()
    expect(sheetDoubts(sheet({ kind: 'skip', columns: [doubtful], valueMaps: grades }))).toBeNull()
  })
})

describe('the preview', () => {
  it('is never more than the first five rows, whatever the server sends', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => [`Test Student ${i}`, null])
    const shown = sampleOf(sheet({ sampleRows: rows }))
    expect(shown).toHaveLength(SAMPLE_ROWS)
    expect(shown[4]).toEqual(['Test Student 4', ''])
    // A short row still has a cell under each heading.
    expect(sampleOf(sheet({ sampleRows: [['Test Student']] }))).toEqual([['Test Student', '']])
  })

  it('reads each cell by its column’s place in the sheet', () => {
    const s = sheet({ columns: [column(2, 'name'), column(0, 'grade')], sampleRows: [['4', 'x', 'Test Student']] })
    expect(sampleOf(s)).toEqual([['Test Student', '4']])
  })
})

describe('how grades, genders and roles were read', () => {
  const maps = { grade: { 'Gr. 4': '4', 'Year 5': null, JK: 'JK' }, gender: { F: 'female' }, role: { Principal: 'ADMIN' } }

  it('lists only what a column goes to, what we couldn’t read first', () => {
    expect(readings(sheet({ valueMaps: maps }))).toEqual([
      { field: 'grade', values: [{ from: 'Year 5', to: null }, { from: 'Gr. 4', to: '4' }, { from: 'JK', to: 'JK' }] },
    ])
    expect(readings(sheet({ kind: 'skip', valueMaps: maps }))).toEqual([])
    expect(readings(staff({ columns: [column(0, 'role')], valueMaps: maps }))).toEqual([{ field: 'role', values: [{ from: 'Principal', to: 'ADMIN' }] }])
    // Nothing in the column.
    expect(readings(sheet({ valueMaps: { grade: {} } }))).toEqual([])
  })

  it('a value that was just set stays where it was, until there are other values to read', () => {
    const [{ values: before }] = readings(sheet({ valueMaps: maps }))
    const [{ values: now }] = readings(sheet({ valueMaps: { grade: { ...maps.grade, 'Year 5': '5', JK: null } } }))
    expect(now.map((v) => v.from)).toEqual(['JK', 'Gr. 4', 'Year 5'])
    expect(keepPlaces(before, now)).toEqual([{ from: 'Year 5', to: '5' }, { from: 'Gr. 4', to: '4' }, { from: 'JK', to: null }])
    // Another column has the grades now.
    const [{ values: others }] = readings(sheet({ valueMaps: { grade: { 'Gr. 4': '4', K: null, JK: 'JK' } } }))
    expect(keepPlaces(before, others)).toBe(others)
    expect(keepPlaces(before, now.slice(1))).toEqual(now.slice(1))
  })

  it('says which section is kept from a grade', () => {
    const kept = (from: string, over: Partial<ImportSheet> = {}) => sectionKept(sheet(over), 'grade', from)
    const read = { 'Gr. 4A': 'A', '4-b': 'B', 'Grade 4 (A)': 'A', 'Gr. 4 - Section C': 'C', '5 Girls': 'Girls', 'Grade 4 Blue': 'Blue', JKA: 'A', 'SK B': 'B', 'Junior Kindergarten B': 'B', 'Fourth Grade A': 'A', '4e année B': 'B', '11B': 'B' }
    for (const [from, section] of Object.entries(read)) expect(kept(from), from).toBe(section)
    for (const from of ['', '4', 'Gr. 4', '4th', '4.0', 'JK', 'KG 2', '4/5', 'JK/SK', 'Grade 4/5', '4 boxes', '13A', '2016', 'Kindergarten', 'Teneisha', 'Pre-K A']) expect(kept(from), from).toBeNull()
    // A column of its own says it instead, and nothing else has one.
    expect(kept('Gr. 4A', { columns: [column(0, 'grade'), column(1, 'section')] })).toBeNull()
    expect(sectionKept(staff(), 'role', '4A')).toBeNull()
  })

  it('offers what each can be read as, and says what leaving it does', () => {
    const grades = (top: string | null) => valueChoices('grade', gradesUpTo(top)).options.map((o) => o.label)
    expect(grades(null)).toEqual(['JK', 'SK', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'])
    expect(grades('10').slice(-3)).toEqual(['Grade 8', 'Grade 9', 'Grade 10'])
    expect(valueChoices('grade').none).toBe('Not a grade we have')
    expect(valueChoices('gender')).toEqual({ none: 'Leave blank', options: [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }] })
    expect(valueChoices('role').options).toEqual([{ value: 'TEACHER', label: 'Teacher' }, { value: 'ADMIN', label: 'Administrator' }])
  })
})

describe('changing a sheet', () => {
  it('a field comes from one column: the one that had it lets go', () => {
    const columns = [column(0, 'name'), column(1, 'grade'), column(2, null)]
    expect(sendTo(columns, 2, 'grade')).toEqual({ mapping: { 1: null, 2: 'grade' }, letGo: columns[1] })
    expect(sendTo(columns, 2, 'gender')).toEqual({ mapping: { 2: 'gender' }, letGo: null })
    expect(sendTo(columns, 1, null)).toEqual({ mapping: { 1: null }, letGo: null })
    // "Address", "City" and "Postal code" are put together.
    expect(sendTo([column(0, 'address'), column(1, null)], 1, 'address')).toEqual({ mapping: { 1: 'address' }, letGo: null })
  })

  it('a column goes somewhere else, and is no longer in doubt; the others stay as they are', () => {
    const before = sheet({ columns: [column(0, 'name', { confidence: 0.4 }), column(1, null)] })
    const after = withPatch(before, { mapping: { 1: 'grade' } })
    expect(after.columns.map((c) => c.mappedTo)).toEqual(['name', 'grade'])
    expect(after.columns.map((c) => c.confidence)).toEqual([0.4, 1])
    expect(withPatch(before, { mapping: { 0: null } }).columns[0]).toMatchObject({ mappedTo: null, confidence: null })
  })

  it('another kind keeps the columns that still fit it and lets go of the rest', () => {
    const before = sheet({ columns: [column(0, 'firstName'), column(1, 'motherEmail'), column(2, 'grade')] })
    expect(withPatch(before, { kind: 'staff' })).toMatchObject({ kind: 'staff', kindSource: 'admin' })
    expect(withPatch(before, { kind: 'staff' }).columns.map((c) => c.mappedTo)).toEqual(['firstName', null, null])
    // Skipping forgets nothing, so it can be taken back.
    expect(withPatch(before, { kind: 'skip' }).columns.map((c) => c.mappedTo)).toEqual(['firstName', 'motherEmail', 'grade'])
  })

  it('a value is read another way', () => {
    const before = sheet({ valueMaps: { grade: { 'Year 5': null }, gender: { F: 'female' } } })
    expect(withPatch(before, { valueMaps: { grade: { 'Year 5': '5' } } }).valueMaps).toEqual({ grade: { 'Year 5': '5' }, gender: { F: 'female' } })
  })
})

describe('the summary line', () => {
  it('counts each kind there is', () => {
    expect(summaryLine({ students: 142, staff: 9, classes: 31 })).toBe('142 students, 9 staff, 31 classes')
    expect(summaryLine({ students: 1, staff: 0, classes: 1 })).toBe('1 student, 1 class')
    expect(summaryLine({ students: 1200 })).toBe('1,200 students')
    expect(summaryLine({ staff: 1 })).toBe('1 staff member')
    expect(summaryLine({})).toBeNull()
    expect(summaryLine(null)).toBeNull()
  })

  it('adds up the rows of a draft’s sheets, without the ones left out', () => {
    expect(rowCounts([sheet(), sheet({ rowCount: 8 }), staff(), staff({ kind: 'skip' }), staff({ kind: 'unknown' })])).toEqual({ students: 150, staff: 9, parents: 0, classes: 0 })
  })

  it('counts the rows of a draft and what an import made, and never one for the other', () => {
    const rows = { students: 142, staff: 9, parents: 0, classes: 0 }
    const created = { students: 140, staff: 9, parents: 0, classes: 0 }
    expect(listCounts({ status: 'draft', summary: { files: ['a.csv'], rows } })).toEqual(rows)
    expect(listCounts({ status: 'applied', summary: { files: ['a.csv'], rows, created } })).toEqual(created)
    expect(listCounts({ status: 'undone', summary: { rows, created } })).toEqual(created)
    expect(listCounts({ status: 'applied', summary: { rows } })).toBeNull()
    expect(listCounts({ status: 'draft', summary: null })).toBeNull()
  })
})

describe('files, before they are sent', () => {
  const file = (name: string, size = 1000) => ({ name, size })

  it('takes Excel and CSV files', () => {
    const files = [file('Students.xlsx'), file('STAFF.CSV')]
    expect(checkFiles(files)).toEqual({ files, problems: [] })
  })

  it('says what is wrong with each of the others, and keeps the good ones', () => {
    const good = file('Students.xlsx')
    const { files, problems } = checkFiles([good, file('photo.pdf'), file('old.xls'), file('empty.csv', 0), file('big.csv', 3 * 1024 * 1024), file('README')])
    expect(files).toEqual([good])
    expect(problems).toEqual([
      "photo.pdf isn't a spreadsheet. We read Excel (.xlsx) and CSV files.",
      'old.xls is an older kind of Excel file. Save it as .xlsx and try again.',
      'empty.csv is empty.',
      'big.csv is too big. Each file can be up to 2 MB.',
      "README isn't a spreadsheet. We read Excel (.xlsx) and CSV files.",
    ])
  })

  it('takes six at a time', () => {
    const many = Array.from({ length: 8 }, (_, i) => file(`list-${i}.csv`))
    const { files, problems } = checkFiles(many)
    expect(files).toEqual(many.slice(0, 6))
    expect(problems).toEqual(['You can bring in 6 files at a time. list-6.csv and list-7.csv can go in next.'])
  })
})

describe('bringing in on a check that no longer holds', () => {
  it('says what stops the import when the server does, and otherwise that something changed', () => {
    const noTerm = "Your school has no current term, so classes can't be made yet. Set one in School Settings."
    expect(checkIsOld(new ApiError(noTerm, { status: 409, code: 'NOT_READY' }))).toBe(`Nothing was brought in. ${noTerm} Then check again.`)
    expect(checkIsOld(new ApiError('Something changed since the check. Check again, then bring them in.', { status: 409, code: 'CHECK_AGAIN' })))
      .toBe('Something changed since you checked, at your school or in these lists, so nothing was brought in. Check again to see what is different.')
  })

  it('is nothing for any other failure', () => {
    for (const err of [new ApiError('x', { status: 500 }), new ApiError('x', { status: 409, code: 'NOT_A_DRAFT' }), new TypeError('offline')]) expect(checkIsOld(err)).toBeNull()
  })
})

describe('a call that failed', () => {
  it('says what the server said, unless the server itself broke', () => {
    expect(failureText(new ApiError('This file has more than 1,000 rows.', { status: 400 }), 'x')).toBe('This file has more than 1,000 rows.')
    expect(failureText(new ApiError('relation does not exist', { status: 500 }), 'Try again.')).toBe('Try again.')
    expect(failureText(new ApiError('Something went wrong', { status: 413 }), 'Try again.')).toBe('Try again.')
    expect(failureText(new TypeError('Failed to fetch'), 'Try again.')).toBe("We couldn't reach SchoolMule. Check your connection and try again.")
  })

  it('an undo that nobody answered may still be running', () => {
    const waiting = "It isn't undone yet. Refresh in a minute."
    expect(undoFailure(new TypeError('Failed to fetch'))).toBe(waiting)
    for (const status of [408, 502, 503, 504]) expect(undoFailure(new ApiError('x', { status }))).toBe(waiting)
    expect(undoFailure(new ApiError('This is older than 30 days.', { status: 409 }))).toBe('This is older than 30 days.')
    const busy = 'Invitations for this import are going out right now. Undo it once they are sent.'
    expect(undoFailure(new ApiError(busy, { status: 409, code: 'BUSY_WITH_BATCH' }))).toBe(busy)
    expect(undoFailure(new ApiError('x', { status: 500 }))).toBe("The import couldn't be undone. Nothing was changed. Try again in a minute.")
  })
})

describe('problems', () => {
  const problem = (code: string, over: Partial<ImportProblem> = {}): ImportProblem => ({ sheetId: 's1', row: 14, field: null, code, message: '', rowComesIn: false, ...over })

  it('every code has its own plain sentence', () => {
    const said = PROBLEM_CODES.map((code) => problemText(problem(code), 'students'))
    for (const text of said) {
      expect(text).toMatch(/^[A-Z“].*\.$/)
      expect(text).not.toMatch(/—|undefined|null/)
    }
    expect(new Set(said).size).toBe(PROBLEM_CODES.length)
    expect(PROBLEM_CODES).toEqual(expect.arrayContaining([
      'MISSING_NAME', 'MISSING_GRADE', 'GRADE_OUTSIDE_RANGE', 'GRADE_NOT_OFFERED', 'BAD_EMAIL', 'EMAIL_OTHER_SCHOOL', 'EMAIL_NOT_ALLOWED',
      'DUPLICATE_IN_FILE', 'TEACHER_NOT_FOUND', 'HOMEROOM_NOT_FOUND', 'MISSING_SUBJECT', 'NO_MAPPING_FOR_REQUIRED',
      'POSSIBLE_DUPLICATE', 'OEN_OF_ANOTHER', 'OEN_SHARED', 'OEN_UNUSUAL', 'GENDER_NOT_READ', 'STUDENT_EMAIL_NOT_ALLOWED', 'ALREADY_AS_OTHER_ROLE',
      'ALREADY_HERE_UNSURE', 'EMAIL_HELD_BY_OTHER', 'TEACHER_DOES_NOT_TEACH', 'ROWS_WITHOUT_MAPPED_DATA',
      'POSSIBLE_DUPLICATE_STAFF', 'CLASS_EXISTS_OTHER_TEACHER', 'SECTION_CONFLICT', 'SECTION_NOT_READ',
      'STAFF_LIMIT', 'TOO_MANY_PLACES', 'SAME_NAME_OTHER_GRADE', 'ENCODING_UNSURE',
    ]))
  })

  it('shows what is in the cell when the server sends it', () => {
    expect(problemText(problem('GRADE_OUTSIDE_RANGE', { value: 'Pre-K' }), 'students')).toBe('“Pre-K”: SchoolMule starts at JK.')
    expect(problemText(problem('GRADE_NOT_OFFERED', { value: 'Grade 9' }), 'students')).toMatch(/^“Grade 9”: your school doesn't have this grade/)
    expect(problemText(problem('TEACHER_NOT_FOUND', { value: 'Test Teacher' }), 'classes')).toBe("“Test Teacher” isn't in your staff list or at your school yet.")
    expect(problemText(problem('HOMEROOM_NOT_FOUND', { value: 'Test Teacher' }), 'students')).toBe("“Test Teacher” (homeroom teacher) isn't in your staff list or at your school yet.")
    expect(problemText(problem('BAD_EMAIL', { field: 'motherEmail', value: 'nope' }), 'students')).toBe("“nope” (mother's email) isn't a whole email address.")
    expect(problemText(problem('BAD_EMAIL', { field: 'email' }), 'staff')).toBe("The email isn't a whole email address.")
  })

  it('gives the reason a student’s address was refused, which only the server knows', () => {
    expect(problemText(problem('STUDENT_EMAIL_NOT_ALLOWED', { value: 'kid@example.test', message: "This is a parent's address. A student needs their own." }), 'students'))
      .toBe("“kid@example.test”: This is a parent's address. A student needs their own.")
    expect(problemText(problem('GENDER_NOT_READ', { value: 'Z' }), 'students')).toBe("We couldn't read “Z” as a gender.")
    expect(problemText(problem('DUPLICATE_IN_FILE'), 'students')).toBe('This is in your lists more than once, so this row is left out.')
    // Only a first name is there, for some.
    expect(problemText(problem('MISSING_NAME'), 'staff')).toBe('There is no full name in this row.')
    expect(problemText(problem('NO_ACTIVE_TERM', { row: null }), 'classes')).toBe("Your school has no current term, so classes can't be made yet. Set one in School Settings, or skip the class list for now.")
  })

  it('gives the server’s words for an email that is here under another role, waiting or archived', () => {
    const here = '“p@example.test” is at your school already as a parent, or as an account that is waiting or archived. Change it on the Users page.'
    expect(problemText(problem('ALREADY_AS_OTHER_ROLE', { value: 'p@example.test', message: here }), 'staff')).toBe(here)
    expect(problemText(problem('ALREADY_AS_OTHER_ROLE', { value: 'p@example.test' }), 'staff'))
      .toBe('“p@example.test”: This email is at your school already as a parent, or as an account that is waiting or archived.')
  })

  it('gives the server’s own reason for a doubt about who a student is, with what it is about', () => {
    const says = (code: string, value: string, message: string) => problemText(problem(code, { value, message, rowComesIn: true }), 'students')
    expect(says('OEN_OF_ANOTHER', '123456782', 'This OEN is already on another student, so it was left off this one. Check both.'))
      .toBe('“123456782”: This OEN is already on another student, so it was left off this one. Check both.')
    expect(says('OEN_SHARED', '123456782', 'More than one student at your school has this OEN, so we went by the name and birth date.')).toMatch(/^“123456782”: More than one student/)
    // Said in the sentence already.
    const named = 'Your school has “Test Amina” in this grade with another OEN or birth date. This one comes in as a new student.'
    expect(says('POSSIBLE_DUPLICATE', 'Test Amina', named)).toBe(named)
  })

  it('gives the server’s reason for an email two people have, and names the student we weren’t sure of', () => {
    const twice = 'This email is on someone else in your lists. Everyone needs their own email.'
    expect(problemText(problem('EMAIL_HELD_BY_OTHER', { value: 'a@example.test', message: twice }), 'staff')).toBe(`“a@example.test”: ${twice}`)
    expect(problemText(problem('ALREADY_HERE_UNSURE', { value: 'Test Amina' }), 'students'))
      .toBe('“Test Amina”: A student with a similar name is already here, so this row was not brought in. If this is a different child, add them by hand.')
    expect(problemText(problem('OEN_UNUSUAL', { value: '1234' }), 'students')).toBe("“1234”: This doesn't look like an OEN. It was kept as written.")
  })

  it('gives the server’s reason a teacher wasn’t found, of the several there are', () => {
    const several = '“Ms. Khan” could be more than one person at your school or in your lists. Write their email or full name.'
    expect(problemText(problem('TEACHER_NOT_FOUND', { value: 'Ms. Khan', message: several }), 'classes')).toBe(several)
    expect(problemText(problem('HOMEROOM_NOT_FOUND', { value: 'Ms. Khan', message: several }), 'students')).toBe(several)
    const office = '“Test Admin” is at your school, but their account isn\'t marked as teaching. Turn on Also teaches on the Users page first.'
    expect(problemText(problem('TEACHER_DOES_NOT_TEACH', { value: 'Test Admin', message: office }), 'classes')).toBe(office)
  })

  it('doesn’t say a name twice when the row already names who it is about', () => {
    const named = { value: 'Test Amina', name: 'Test Amina' }
    expect(problemText(problem('DUPLICATE_IN_FILE', named), 'students')).toBe('This is in your lists more than once, so this row is left out.')
    expect(problemText(problem('ALREADY_HERE_UNSURE', named), 'students')).toMatch(/^A student with a similar name/)
    // The value is something else about them.
    expect(problemText(problem('DUPLICATE_IN_FILE', { value: 'a@example.test', name: 'Test Khan' }), 'staff')).toMatch(/^“a@example.test”: /)
  })

  it('gives the server’s words for a section', () => {
    const morning = 'We couldn\'t read “Morning” as a section, so this student joins only classes without one.'
    expect(problemText(problem('SECTION_NOT_READ', { value: 'Morning', message: morning }), 'students')).toBe(morning)
    const both = 'The grade and the section column don\'t say the same section. The section column was used.'
    expect(problemText(problem('SECTION_CONFLICT', { value: '4A, B', message: both }), 'students')).toBe(`“4A, B”: ${both}`)
  })

  it('gives the server’s words for someone who may have two accounts, and a class that has a teacher', () => {
    const twice = '“Test Khan” has a staff account at your school with another email. This row makes a second one.'
    expect(problemText(problem('POSSIBLE_DUPLICATE_STAFF', { value: 'Test Khan', message: twice }), 'staff')).toBe(twice)
    // The name in the cell is not the other teacher's, so it isn't put in front.
    const taken = 'Your school has this class in the current term already, with another teacher. It was left as it is.'
    expect(problemText(problem('CLASS_EXISTS_OTHER_TEACHER', { value: 'Ms. Khan', message: taken }), 'classes')).toBe(taken)
  })

  it('gives the server’s words for a limit, a name in another grade and text that may be read wrongly', () => {
    const says = (code: string, message: string, over: Partial<ImportProblem> = {}) => problemText(problem(code, { row: null, message, ...over }), 'staff')
    const limit = 'Your school can add 5 more staff today, and these lists have 9 new ones. Bring in 5 now, and the others tomorrow.'
    expect(says('STAFF_LIMIT', limit, { value: '5' })).toBe(limit)
    expect(says('TOO_MANY_PLACES', 'Too many places.', { value: '200000' })).toBe('Too many places.')
    const grade = 'A student with this name is already here in Grade 3. If this is the same child, change their grade there instead.'
    expect(says('SAME_NAME_OTHER_GRADE', grade, { row: 4, value: 'Test Amina', name: 'Test Amina' })).toBe(grade)
    expect(says('ENCODING_UNSURE', 'Some names may be wrong.')).toBe('Some names may be wrong.')
  })

  it('counts the rows of a sheet that had nothing in a column that is brought in', () => {
    expect(problemText(problem('ROWS_WITHOUT_MAPPED_DATA', { row: null, value: '14' }), 'students')).toBe("14 rows had text only in columns that aren't brought in.")
    expect(problemText(problem('ROWS_WITHOUT_MAPPED_DATA', { row: null, value: '1' }), 'students')).toBe("1 row had text only in columns that aren't brought in.")
  })

  it('names the column a sheet has none for', () => {
    expect(problemText(problem('NO_MAPPING_FOR_REQUIRED', { row: null, field: 'oen' }), 'students')).toBe('No column is chosen for the OEN.')
    expect(problemText(problem('NO_MAPPING_FOR_REQUIRED', { row: null, field: 'grade' }), 'students')).toBe('No column is chosen for the grade.')
  })

  it('uses the server’s words for a code it doesn’t know', () => {
    expect(problemText(problem('SOMETHING_NEW', { message: 'The server knows.' }), 'students')).toBe('The server knows.')
    expect(problemText(problem('SOMETHING_NEW'), 'students')).toBe("This row can't come in as it is.")
  })

  it('are kept apart: what stops everything, the rows left out, and the rows that come in without a value', () => {
    const all = [
      problem('MISSING_NAME'), problem('BAD_PHONE', { rowComesIn: true }), problem('NO_MAPPING_FOR_REQUIRED', { row: null }),
      problem('HOMEROOM_NOT_FOUND', { rowComesIn: true }), problem('GRADE_NOT_READ'),
      // Nothing is left blank on these: they are about who the student is.
      problem('POSSIBLE_DUPLICATE', { rowComesIn: true }), problem('OEN_OF_ANOTHER', { rowComesIn: true }), problem('OEN_SHARED', { rowComesIn: true }), problem('OEN_UNUSUAL', { rowComesIn: true }),
      problem('SECTION_CONFLICT', { rowComesIn: true }), problem('SECTION_NOT_READ', { rowComesIn: true }),
      problem('POSSIBLE_DUPLICATE_STAFF', { sheetId: 's2', rowComesIn: true }),
      // Not brought in, and counted as already here, so not among the rows left out.
      problem('ALREADY_HERE_UNSURE'),
      // About a whole sheet, and hold nothing up.
      problem('ROWS_WITHOUT_MAPPED_DATA', { row: null, value: '14' }), problem('ENCODING_UNSURE', { row: null, rowComesIn: true }),
      problem('SAME_NAME_OTHER_GRADE', { rowComesIn: true }), problem('STAFF_LIMIT', { row: null, value: '5' }), problem('TOO_MANY_PLACES', { row: null }),
    ]
    expect(splitProblems(all).notes.map((p) => p.code)).toEqual(['ROWS_WITHOUT_MAPPED_DATA', 'ENCODING_UNSURE'])
    expect(splitProblems(all).others).toEqual([])
    expect(splitProblems(all).people.map((p) => p.code)).toEqual(['POSSIBLE_DUPLICATE_STAFF'])
    const { blocking, leftOut, unsure, whoIsWho, withoutValue } = splitProblems(all)
    expect([blocking, leftOut, unsure, whoIsWho, withoutValue].map((list) => list.map((p) => p.code))).toEqual([
      ['NO_MAPPING_FOR_REQUIRED', 'STAFF_LIMIT', 'TOO_MANY_PLACES'], ['MISSING_NAME', 'GRADE_NOT_READ'], ['ALREADY_HERE_UNSURE'], ['POSSIBLE_DUPLICATE', 'OEN_OF_ANOTHER', 'OEN_SHARED', 'OEN_UNUSUAL', 'SECTION_CONFLICT', 'SECTION_NOT_READ', 'SAME_NAME_OTHER_GRADE'], ['BAD_PHONE', 'HOMEROOM_NOT_FOUND'],
    ])
  })

  it('never calls a code it doesn’t know a value left blank', () => {
    const newer = [problem('SOMETHING_NEW', { rowComesIn: true }), problem('ANOTHER_NEW', { row: null }), problem('LEFT_OUT_NEW')]
    const { others, leftOut, withoutValue, blocking } = splitProblems(newer)
    expect(others.map((p) => p.code)).toEqual(['SOMETHING_NEW', 'ANOTHER_NEW'])
    // A row that stays out is one of the rows the table counts as left out.
    expect(leftOut.map((p) => p.code)).toEqual(['LEFT_OUT_NEW'])
    expect([withoutValue, blocking]).toEqual([[], []])
    const totals = problemTotals(checked(newer, { SOMETHING_NEW: 1, ANOTHER_NEW: 1, LEFT_OUT_NEW: 1 }, { students: out(1) }))
    expect(totals).toMatchObject({ leftOut: 1, others: 2, withoutValue: 0 })
    expect(lookToo(totals)).toEqual([{ list: 'others', text: '2 other notes' }])
  })

  const many = (code: string, n: number, over: Partial<ImportProblem> = {}) => Array.from({ length: n }, (_, i) => problem(code, { row: i + 2, ...over }))
  const none = { create: 0, already: 0, problems: 0 }
  const checked = (problems: ImportProblem[], problemCounts: Record<string, number>, counts: Partial<ImportCheck['counts']>): ImportCheck => ({
    counts: { students: none, staff: none, parents: none, classes: none, ...counts }, problems, problemCounts, ready: true, newStudents: [], newStudentsTotal: 0, newStaff: [], newStaffTotal: 0, newParents: [], newParentsTotal: 0, admins: [], adminsTotal: 0, classPlan: [], classPlanTotal: 0, changedColumns: [], enrolSummary: null, checkToken: 't1',
  })
  const out = (n: number) => ({ ...none, problems: n })

  it('counts each list, also past the 200 that are sent', () => {
    // Two of the rows left out have two problems each: the number is rows, as in the table.
    const small = [...many('MISSING_NAME', 3), ...many('MISSING_GRADE', 2), ...many('OEN_SHARED', 2, { rowComesIn: true }), ...many('BAD_EMAIL', 4, { rowComesIn: true })]
    expect(problemTotals(checked(small, { MISSING_NAME: 3, MISSING_GRADE: 2, OEN_SHARED: 2, BAD_EMAIL: 4 }, { students: out(3) })))
      .toEqual({ all: 11, leftOut: 3, unsure: 0, whoIsWho: 2, people: 0, partly: 0, withoutValue: 4, others: 0, atLeast: false })
    // The same code leaves a row of staff out and only a value of a student: 10 and 300 here, of which 180 were sent.
    const cut = [...many('BAD_EMAIL', 10), ...many('ALREADY_HERE_UNSURE', 5), ...many('POSSIBLE_DUPLICATE', 5, { rowComesIn: true }), ...many('BAD_EMAIL', 180, { rowComesIn: true })]
    expect(problemTotals(checked(cut, { BAD_EMAIL: 310, ALREADY_HERE_UNSURE: 5, POSSIBLE_DUPLICATE: 5, OEN_UNUSUAL: 7, POSSIBLE_DUPLICATE_STAFF: 3 }, { staff: out(10) })))
      .toEqual({ all: 330, leftOut: 10, unsure: 5, whoIsWho: 12, people: 3, partly: 0, withoutValue: 300, others: 0, atLeast: false })
  })

  it('counts a student with two notes once', () => {
    const two = [problem('POSSIBLE_DUPLICATE', { row: 4, rowComesIn: true }), problem('OEN_SHARED', { row: 4, rowComesIn: true }), problem('OEN_SHARED', { row: 5, rowComesIn: true })]
    expect(problemTotals(checked(two, { POSSIBLE_DUPLICATE: 1, OEN_SHARED: 2 }, {})).whoIsWho).toBe(2)
  })

  it('counts the values left blank when the rows left out take up all 200', () => {
    const full = many('MISSING_GRADE', 200)
    expect(problemTotals(checked(full, { MISSING_GRADE: 240, BAD_PHONE: 6, HOMEROOM_NOT_FOUND: 1, BAD_EMAIL: 3, ALREADY_HERE_UNSURE: 2 }, { students: out(240) })))
      .toEqual({ all: 252, leftOut: 240, unsure: 2, whoIsWho: 0, people: 0, partly: 0, withoutValue: 10, others: 0, atLeast: false })
    // An email that isn't one leaves staff out, and is a blank for a student's parent: no more than 4 of these 9 can be staff.
    const mixed = checked(full, { MISSING_GRADE: 240, BAD_PHONE: 6, BAD_EMAIL: 9 }, { students: out(240), staff: out(4) })
    expect(problemTotals(mixed)).toMatchObject({ withoutValue: 11, atLeast: true })
    expect(lookToo(problemTotals(mixed)).map((l) => l.text)).toEqual(['at least 11 values left blank'])
  })

  it('reads what an import kept from its three places, and counts it all', () => {
    const summary = {
      leftOut: { rows: 3, problems: [...many('BAD_EMAIL', 2), problem('MISSING_NAME', { row: 9 }), problem('ALREADY_HERE_UNSURE', { row: 12 }), problem('ROWS_WITHOUT_MAPPED_DATA', { row: null, value: '4' })] },
      makeSure: [problem('ENCODING_UNSURE', { row: null, rowComesIn: true }), problem('SAME_NAME_OTHER_GRADE', { rowComesIn: true }), problem('POSSIBLE_DUPLICATE_STAFF', { rowComesIn: true })],
      withoutValue: [...many('BAD_PHONE', 199, { rowComesIn: true }), problem('BAD_EMAIL', { rowComesIn: true })],
      problemCounts: { BAD_EMAIL: 32, MISSING_NAME: 1, ALREADY_HERE_UNSURE: 1, ROWS_WITHOUT_MAPPED_DATA: 1, ENCODING_UNSURE: 1, SAME_NAME_OTHER_GRADE: 1, POSSIBLE_DUPLICATE_STAFF: 1, BAD_PHONE: 250 },
    }
    const { lists, totals } = doneProblems(summary)
    expect([lists.leftOut, lists.unsure, lists.notes, lists.whoIsWho, lists.people, lists.withoutValue, lists.others].map((l) => l.length)).toEqual([3, 1, 2, 1, 1, 200, 0])
    // 2 of the 32 emails left a row out, so 30 were left blank.
    expect(totals).toEqual({ all: 288, leftOut: 3, unsure: 1, whoIsWho: 1, people: 1, partly: 0, withoutValue: 280, others: 0, atLeast: false })
  })

  it('counts exactly wherever every line of a code is in one list or the other', () => {
    const full = { leftOut: { rows: 240, problems: [...many('MISSING_GRADE', 198), ...many('BAD_EMAIL', 2)] }, withoutValue: [...many('BAD_PHONE', 197, { rowComesIn: true }), ...many('BAD_EMAIL', 3, { rowComesIn: true })] }
    expect(doneProblems({ ...full, problemCounts: { MISSING_GRADE: 250, BAD_PHONE: 260, BAD_EMAIL: 5 } }).totals).toMatchObject({ withoutValue: 263, atLeast: false })
    expect(doneProblems({ ...full, problemCounts: { MISSING_GRADE: 250, BAD_PHONE: 260, BAD_EMAIL: 9 } }).totals).toMatchObject({ withoutValue: 263, atLeast: true })
  })

  it('a list of parents: what leaves a row out, and who a row comes in without', () => {
    const partly = [problem('CHILD_NOT_FOUND', { rowComesIn: true }), problem('MISSING_PARENT_EMAIL', { row: 3, rowComesIn: true }), problem('ONE_EMAIL_TWO_PARENTS', { row: 4, rowComesIn: true })]
    const left = [problem('CHILD_NOT_FOUND', { row: 5, rowComesIn: false }), problem('BAD_EMAIL', { row: 6, rowComesIn: false })]
    const check = checked([...left, ...partly], { CHILD_NOT_FOUND: 2, MISSING_PARENT_EMAIL: 1, ONE_EMAIL_TWO_PARENTS: 1, BAD_EMAIL: 1 }, { parents: { create: 3, linked: 1, already: 0, problems: 2 } })
    expect(splitProblems(check.problems)).toMatchObject({ partly, leftOut: left })
    expect(problemTotals(check)).toMatchObject({ leftOut: 2, partly: 3, withoutValue: 0, others: 0 })
    expect(lookToo(problemTotals(check))).toEqual([{ list: 'partly', text: '3 parents or children to look at' }])
    expect(problemAdvice(left, [], false).map((a) => a.text)).toEqual([
      'Write each child’s name and grade as they are in Students. A child who isn’t at your school yet has to be added first.',
      "What is wrong in the file itself has to be fixed there. Bring it in again afterwards: whoever is already here isn't added twice.",
    ])
  })

  it('parents who only get linked are something to bring in', () => {
    const only = (linked: number) => checked([], {}, { parents: { create: 0, linked, already: 2, problems: 0 } })
    expect(importBlocker(only(3), [])).toBeNull()
    expect(importBlocker(only(0), [])).toBe('Everyone and everything in these lists is already here.')
  })

  it('has nothing to list once the lists are gone', () => {
    const { lists, totals } = doneProblems({ leftOut: { rows: 3 }, problemCounts: { MISSING_NAME: 3, BAD_PHONE: 5 } })
    expect(Object.values(lists).flat()).toEqual([])
    expect(totals.leftOut).toBe(3)
    expect(doneProblems(null).totals.all).toBe(0)
  })

  it('names what is worth a look before the lists come in, each with its list', () => {
    expect(lookToo({ unsure: 1, whoIsWho: 2, people: 1, partly: 0, withoutValue: 3, others: 1, atLeast: false })).toEqual([
      { list: 'unsure', text: "1 already here but we weren't sure" },
      { list: 'whoIsWho', text: '2 students to make sure of' },
      { list: 'people', text: '1 staff member to make sure of' },
      { list: 'withoutValue', text: '3 values left blank' },
      { list: 'others', text: '1 other note' },
    ])
    expect(lookToo({ unsure: 0, whoIsWho: 1, people: 2, partly: 0, withoutValue: 1, others: 0, atLeast: false }).map((l) => l.text)).toEqual(['1 student to make sure of', '2 staff to make sure of', '1 value left blank'])
    expect(lookToo({ unsure: 0, whoIsWho: 0, people: 0, partly: 0, withoutValue: 0, others: 0, atLeast: false })).toEqual([])
  })

  it('keeps the students we weren’t sure of apart from the ones who are here', () => {
    const check = checked([], { ALREADY_HERE_UNSURE: 1 }, { students: { create: 3, already: 59, problems: 0 }, staff: { create: 0, already: 4, problems: 0 } })
    expect(alreadyHere(check, 'students')).toEqual({ sure: 58, unsure: 1 })
    expect(alreadyHere(check, 'staff')).toEqual({ sure: 4, unsure: 0 })
  })

  it('counts the rows left out, and those that aren’t listed: a row with two problems is one row', () => {
    const counts = { students: { create: 0, already: 0, problems: 260 }, staff: { create: 0, already: 0, problems: 5 }, parents: { create: 0, already: 0, problems: 0 }, classes: { create: 0, already: 0, problems: 0 } }
    const listed = [...Array.from({ length: 150 }, (_, i) => problem('MISSING_NAME', { row: i + 2 })), problem('MISSING_GRADE', { row: 2 })]
    expect(leftOutCount({ counts })).toBe(265)
    expect(rowsIn(listed)).toBe(150)
  })
})

describe('what to do about a problem', () => {
  const at = (code: string, row: number, over: Partial<ImportProblem> = {}): ImportProblem => ({ sheetId: 's1', row, field: null, code, message: '', rowComesIn: false, ...over })
  const phones = sheet({ rowCount: 10, columns: [column(0, 'name'), column(1, 'grade'), column(2, 'motherPhone', { heading: 'Notes' })] })
  const advice = (problems: ImportProblem[], comesIn = false) => problemAdvice(problems, [phones], comesIn)
  const FILE = "What is wrong in the file itself has to be fixed there. Bring it in again afterwards: whoever is already here isn't added twice."

  it('what we couldn’t read is said on What we found, not in the file', () => {
    expect(advice([at('GRADE_NOT_READ', 2), at('GRADE_NOT_READ', 3)])).toEqual([{ text: 'Say which grade each one is.', goBack: true }])
    expect(advice([at('ROLE_NOT_READ', 2)])).toEqual([{ text: 'Say who is a teacher and who is an administrator.', goBack: true }])
    expect(advice([at('GENDER_NOT_READ', 2, { rowComesIn: true })], true)).toEqual([{ text: 'Say what each gender value means.', goBack: true }])
    // Read from the job title: there is nothing to say it on until that column goes to Role.
    expect(advice([at('ROLE_NOT_READ', 2, { field: 'title' })])).toEqual([
      { text: 'We read these from the job title. Send that column to Role instead, and you can say who is a teacher and who is an administrator.', goBack: true },
    ])
    expect(advice([at('NO_MAPPING_FOR_REQUIRED', 0, { row: null })])).toEqual([{ text: 'Choose the missing column.', goBack: true }])
  })

  it('a column where most rows are wrong is probably the wrong column', () => {
    const wrong = [2, 3, 4, 5, 6].map((row) => at('BAD_PHONE', row, { field: 'motherPhone', rowComesIn: true }))
    expect(advice(wrong, true)).toEqual([{ text: "Much of “Notes” doesn't fit the mother's phone. Check that it is the right column.", goBack: true, sheetId: 's1' }])
    // One or two are typing mistakes.
    expect(advice(wrong.slice(0, 2), true)).toEqual([{ text: 'Fix a mistake in your file first, or add the value by hand afterwards.', goBack: false }])
  })

  it('also a column of shifts sent to the class section', () => {
    const shifts = sheet({ rowCount: 10, columns: [column(0, 'name'), column(1, 'grade'), column(2, 'section', { heading: 'Shift' })] })
    const wrong = [2, 3, 4, 5, 6].map((row) => at('SECTION_NOT_READ', row, { field: 'section', rowComesIn: true }))
    expect(problemAdvice(wrong, [shifts], true)).toEqual([{ text: "Much of “Shift” doesn't fit the class section. Check that it is the right column.", goBack: true, sheetId: 's1' }])
    expect(problemAdvice(wrong.slice(0, 1), [shifts], true)).toEqual([])
  })

  it('two lists with the same mistake are told apart', () => {
    const twin = { ...phones, sheetId: 's9', fileName: 'Grade 4.csv', sheetName: null }
    const wrong = ['s1', 's9'].flatMap((sheetId) => [2, 3, 4, 5, 6].map((row) => at('BAD_PHONE', row, { sheetId, field: 'motherPhone', rowComesIn: true })))
    const both = problemAdvice(wrong, [phones, twin], true)
    expect(both.map((a) => a.sheetId)).toEqual(['s1', 's9'])
    expect(both.map((a) => a.text)).toEqual([
      "Much of “Notes” in Students 2026.xlsx doesn't fit the mother's phone. Check that it is the right column.",
      "Much of “Notes” in Grade 4.csv doesn't fit the mother's phone. Check that it is the right column.",
    ])
  })

  it('what is wrong in the file is said to be', () => {
    expect(advice([at('MISSING_NAME', 2), at('BAD_EMAIL', 3, { field: 'email' })])).toEqual([{ text: FILE, goBack: false }])
    expect(advice([at('EMAIL_HELD_BY_OTHER', 2)])).toEqual([{ text: FILE, goBack: false }])
  })

  it('a staff list over the day’s limit can wait', () => {
    expect(advice([at('STAFF_LIMIT', 0, { row: null })])).toEqual([{ text: 'You can skip the staff list for now, and bring it in later.', goBack: true }])
  })

  it('a teacher who isn’t here yet can be brought in or added', () => {
    const text = 'Each line says why the teacher wasn’t found. Someone who isn’t at your school yet can be brought in with your staff list, or added in Users. Then check again.'
    expect(advice([at('TEACHER_NOT_FOUND', 2)])).toEqual([{ text, goBack: false }])
    expect(advice([at('HOMEROOM_NOT_FOUND', 2, { rowComesIn: true })], true)).toEqual([{ text, goBack: false }])
  })

  it('someone who doesn’t teach yet is marked in Users', () => {
    const text = 'Turn on “Also teaches” for them in Users. Then check again.'
    expect(advice([at('TEACHER_DOES_NOT_TEACH', 2)])).toEqual([{ text, goBack: false }])
    expect(advice([at('TEACHER_DOES_NOT_TEACH', 2, { rowComesIn: true })], true)).toEqual([{ text, goBack: false }])
  })

  it('a class that is here is given another teacher in Classes', () => {
    expect(advice([at('CLASS_EXISTS_OTHER_TEACHER', 2)])).toEqual([{ text: 'A class that is here already is given another teacher in Classes.', goBack: false }])
  })

  it('someone who is here under another role is changed in Users', () => {
    expect(advice([at('ALREADY_AS_OTHER_ROLE', 2)])).toEqual([{ text: 'Change their account in Users. Then check again.', goBack: false }])
  })

  it('what nobody can fix gets no advice, and each piece is given once, the page first', () => {
    expect(advice([at('GRADE_OUTSIDE_RANGE', 2), at('DUPLICATE_IN_FILE', 3)])).toEqual([])
    expect(advice([at('MISSING_NAME', 2), at('GRADE_NOT_READ', 3), at('MISSING_GRADE', 4)]).map((a) => a.goBack)).toEqual([true, false])
    expect(advice([at('SOMETHING_NEW', 2)])).toEqual([])
  })
})

describe('the school year', () => {
  const years = [{ schoolYearId: 'y1', label: '2025–2026', isActive: false }, { schoolYearId: 'y2', label: '2026–2027', isActive: true }]

  it('is named, with a warning when it isn’t the current one', () => {
    expect(yearNote({ id: 'y2', label: '2026–2027' }, years)).toBeNull()
    expect(yearNote({ id: 'y1', label: '2025–2026' }, years)).toBe('These lists go into 2025–2026, which isn’t the current school year (2026–2027).')
    expect(yearNote({ id: 'y1', label: '2025–2026' }, years.slice(0, 1))).toBe('These lists go into 2025–2026, which isn’t the current school year.')
    // Not known here: the server's label is all there is to say.
    expect(yearNote({ id: 'y9', label: '2027–2028' }, [])).toBeNull()
    expect(yearNote(null, years)).toBeNull()
  })
})

describe('whether the lists can come in', () => {
  const none = { create: 0, already: 0, problems: 0 }
  const check = (over: Partial<ImportCheck['counts']> = {}, rest: Partial<ImportCheck> = {}): ImportCheck => ({
    counts: { students: { create: 10, already: 0, problems: 0 }, staff: none, parents: none, classes: none, ...over }, problems: [], problemCounts: {}, ready: true,
    newStudents: [], newStudentsTotal: 0, newStaff: [], newStaffTotal: 0, newParents: [], newParentsTotal: 0, admins: [], adminsTotal: 0, classPlan: [], classPlanTotal: 0, changedColumns: [], enrolSummary: null, checkToken: 't1', ...rest,
  })
  const blocking: ImportProblem = { sheetId: 's1', row: null, field: 'grade', code: 'NO_MAPPING_FOR_REQUIRED', message: '', rowComesIn: false }

  it('yes with something to make, even when some rows have a problem', () => {
    expect(importBlocker(check(), [sheet()])).toBeNull()
    expect(importBlocker(check({ students: { create: 1, already: 3, problems: 9 } }), [sheet()])).toBeNull()
  })

  it('not while a whole sheet is missing something', () => {
    expect(importBlocker(check({}, { ready: false, problems: [blocking] }), [sheet()])).toBe('No column is chosen for the grade.')
    expect(importBlocker(check({}, { ready: false }), [sheet()])).toBe('Something in these lists still needs fixing.')
    // One we don't know yet: the server's words, rather than nothing.
    const newer = { ...blocking, field: null, code: 'SOMETHING_NEW', message: 'Try fewer lists.' }
    expect(importBlocker(check({}, { ready: false, problems: [newer] }), [sheet()])).toBe('Try fewer lists.')
    // What blocks is said even when the server calls it ready.
    expect(importBlocker(check({}, { problems: [blocking] }), [sheet()])).toBe('No column is chosen for the grade.')
  })

  it('not with nothing new in it', () => {
    const says = (counts: Partial<ImportCheck['counts']>, problems: ImportProblem[] = []) => importBlocker(check(counts, { problems }), [sheet()])
    expect(says({ students: { create: 0, already: 10, problems: 0 } })).toBe('Everyone and everything in these lists is already here.')
    expect(says({ students: none, staff: { create: 0, already: 4, problems: 0 } })).toBe('Everyone and everything in these lists is already here.')
    expect(says({ students: { create: 0, already: 0, problems: 4 } })).toBe('None of these rows can come in yet. Look under Left out for what to do.')
    expect(says({ students: none })).toBe('There are no rows to bring in.')
  })

  it('a note about a whole sheet doesn’t hold it up; `ready` does', () => {
    const note: ImportProblem = { sheetId: 's1', row: null, field: null, code: 'ROWS_WITHOUT_MAPPED_DATA', message: '', value: '14', rowComesIn: false }
    const noted = { problems: [note], problemCounts: { ROWS_WITHOUT_MAPPED_DATA: 1 } }
    expect(importBlocker(check({}, noted), [sheet()])).toBeNull()
    expect(importBlocker(check({}, { ...noted, ready: false }), [sheet()])).toBe('Something in these lists still needs fixing.')
    expect(importBlocker(check({ students: { create: 0, already: 10, problems: 0 } }, noted), [sheet()])).toBe('Nothing new can come in yet. Look at the rows listed on this page.')
  })

  it('and never calls everyone here when some rows are left out or in doubt', () => {
    const mixed = 'Nothing new can come in yet. Look at the rows listed on this page.'
    expect(importBlocker(check({ students: { create: 0, already: 10, problems: 2 } }), [sheet()])).toBe(mixed)
    expect(importBlocker(check({ students: { create: 0, already: 10, problems: 0 } }, { problemCounts: { ALREADY_HERE_UNSURE: 1 } }), [sheet()])).toBe(mixed)
  })
})

describe('imports so far', () => {
  const now = new Date('2026-12-29T15:00:00Z')
  const item = { status: 'applied' as const, appliedAt: '2026-12-01T15:00:00Z' }

  it('can be undone for 30 days', () => {
    expect(canUndo(item, now)).toBe(true)
    expect(canUndo({ ...item, appliedAt: '2026-11-29T14:59:00Z' }, now)).toBe(false)
    expect(canUndo({ status: 'undone', appliedAt: item.appliedAt }, now)).toBe(false)
    expect(canUndo({ status: 'draft', appliedAt: null }, now)).toBe(false)
  })

  it('says where each one is', () => {
    expect(importState('draft')).toEqual({ label: 'Not finished', tone: 'todo' })
    expect(importState('applied')).toEqual({ label: 'Brought in', tone: 'done' })
    expect(importState('undone')).toEqual({ label: 'Undone', tone: 'quiet' })
  })

  it('says when it last moved', () => {
    const past = { createdAt: '2026-12-01T15:15:00Z', appliedAt: '2026-12-02T15:15:00Z', undoneAt: '2026-12-29T15:15:00Z' }
    expect(importWhen({ ...past, status: 'draft' })).toMatch(/^Started December 1 at 10:15/)
    expect(importWhen({ ...past, status: 'applied' })).toMatch(/^Brought in December 2 at 10:15/)
    expect(importWhen({ ...past, status: 'undone' })).toMatch(/^Undone December 29 at 10:15/)
    // From a server that doesn't say when.
    expect(importWhen({ ...past, status: 'undone', undoneAt: undefined })).toMatch(/^Started December 1 /)
  })

  it('says how the invitations went', () => {
    const so = (sent: number, pending = 0, full = false) => invitesLine({ sent, pending, full })
    expect(so(9)).toBe('9 invitations sent.')
    expect(so(1)).toBe('1 invitation sent.')
    expect(so(7, 2)).toBe("7 invitations sent. 2 didn't go out. Try those again in a few minutes.")
    expect(so(0, 1)).toBe("1 didn't go out. Try it again in a few minutes.")
    expect(so(25, 40, true)).toBe("25 invitations sent. Your school has reached today's limit. The other 40 can go out tomorrow: come back here and press it again.")
    expect(so(0)).toBe('Everyone has their invitation already.')
  })

  it('invites a long list a few at a time, and stops where something does', async () => {
    const run = async (...answers: ImportInvites[]) => {
      const send = vi.fn(async () => answers.shift()!)
      const seen: number[] = []
      const so = await inviteAll(send, ({ pending }) => seen.push(pending))
      return { so, seen, calls: send.mock.calls }
    }
    const fine = (left: number): ImportInvites => ({ sent: 20, refused: 0, left, full: false })
    expect(await run(fine(25), fine(5), { sent: 5, refused: 0, left: 0, full: false })).toEqual({ so: { sent: 45, pending: 0, full: false }, seen: [25, 5, 0], calls: [[20], [20], [20]] })
    // Today's limit; an email that fails comes first again, so it isn't asked for over and over; somebody else invited them meanwhile.
    expect((await run(fine(25), { sent: 5, refused: 15, left: 5, full: true })).so).toEqual({ sent: 25, pending: 20, full: true })
    expect((await run({ sent: 18, refused: 2, left: 7, full: false })).so).toEqual({ sent: 18, pending: 9, full: false })
    expect((await run({ sent: 0, refused: 0, left: 3, full: false })).so).toEqual({ sent: 0, pending: 3, full: false })
  })

  it('says how long the invitations take while they go out', () => {
    expect(invitingLine(1)).toBe('Sending 1 invite. This takes a few seconds.')
    expect(invitingLine(40)).toBe('Sending 40 invites. This takes about half a minute.')
    expect(invitingLine(100)).toBe('Sending 100 invites. This takes about a minute.')
    expect(invitingLine(300)).toBe('Sending 300 invites. This takes about 3 minutes.')
  })

  it('lists what undo kept by kind, then by name', () => {
    const kept = (entity: 'student' | 'user' | 'class', name: string) => ({ entity, name, reason: 'CHANGED' })
    const mixed = [kept('class', 'Grade 10 Art'), kept('student', 'Test Élise'), kept('user', 'Test Khan'), kept('class', 'Grade 4 Math'), kept('student', 'Test Zed'), kept('student', 'Test Amina')]
    expect(keptInOrder(mixed).map((k) => k.name)).toEqual(['Test Amina', 'Test Élise', 'Test Zed', 'Test Khan', 'Grade 4 Math', 'Grade 10 Art'])
    expect(mixed[0].name).toBe('Grade 10 Art')
  })

  it('says why undo kept something', () => {
    expect(keptReason({ entity: 'student', name: 'x', reason: 'HAS_MARKS' })).toBe('Has marks')
    expect(keptReason({ entity: 'student', name: 'x', reason: 'IN_KEPT_CLASS' })).toBe('In a class that was kept')
    expect(keptReason({ entity: 'class', name: 'x', reason: 'CHANGED' })).toBe('Changed since')
    expect(keptReason({ entity: 'student', name: 'x', reason: 'ENROLMENT_CHANGED' })).toBe('Moved to other classes')
    expect(keptReason({ entity: 'class', name: 'x', reason: 'ENROLMENT_CHANGED' })).toBe('Students joined or left')
    // An account that was invited comes back as changed too.
    expect(keptReason({ entity: 'user', name: 'x', reason: 'CHANGED' })).toBe('Invited or changed since')
    expect(keptReason({ entity: 'student', name: 'x', reason: 'SOMETHING_NEW' })).toBe('Changed since')
  })
})

describe('what a sheet says about its rows and names', () => {
  it('remembers from the last check which rows had nothing to bring in', () => {
    const note = (sheetId: string, value: string): ImportProblem => ({ sheetId, row: null, field: null, code: 'ROWS_WITHOUT_MAPPED_DATA', message: '', value, rowComesIn: false })
    const name: ImportProblem = { sheetId: 's1', row: 2, field: 'name', code: 'MISSING_NAME', message: '', rowComesIn: false }
    expect(unreadBySheet([note('s1', '14'), name, note('s2', '1')])).toEqual({ s1: "14 rows had text only in columns that aren't brought in.", s2: "1 row had text only in columns that aren't brought in." })
    expect(unreadBySheet([name])).toEqual({})
  })

  it('gives its notes, the server’s and the last check’s, each once', () => {
    const unsure = { code: 'ENCODING_UNSURE', message: 'Some names may not have been read correctly.' }
    const unread = "14 rows had text only in columns that aren't brought in."
    const hint = 'If they matter, choose where those columns go.'
    expect(sheetNotes(sheet())).toEqual([])
    expect(sheetNotes(sheet({ notes: [unsure] }), unread)).toEqual([{ text: unsure.message, warn: true }, { text: `${unread} ${hint}`, warn: false }])
    // Both say it.
    const told = { code: 'ROWS_WITHOUT_MAPPED_DATA', message: '14 rows have nothing in the columns you chose.' }
    expect(sheetNotes(sheet({ notes: [told] }), unread)).toEqual([{ text: `${unread} ${hint}`, warn: false }])
    expect(sheetNotes(sheet({ notes: [told] }), '')).toEqual([{ text: `${told.message} ${hint}`, warn: false }])
    expect(sheetNotes(sheet({ kind: 'skip', notes: [unsure] }), unread)).toEqual([])
  })

  it('says to undo first where the names came in wrong', () => {
    const note: ImportProblem = { sheetId: 's1', row: null, field: null, code: 'ENCODING_UNSURE', message: 'Save it as .xlsx and bring it in again.', rowComesIn: true }
    expect(noteText(note, false)).toBe(note.message)
    expect(noteText(note, true)).toMatch(/undo this import, save the file/)
    expect(noteText({ ...note, code: 'ROWS_WITHOUT_MAPPED_DATA', value: '2' }, true)).toMatch(/^2 rows had text only/)
  })

  it('counts the rows above the headings', () => {
    expect(skippedLine(0)).toBeNull()
    expect(skippedLine(undefined)).toBeNull()
    expect(skippedLine(1)).toBe('1 row above the headings was not read')
    expect(skippedLine(3)).toBe('3 rows above the headings were not read')
  })

  it('offers the first ten rows for the headings, and always the one chosen and the one found', () => {
    expect(headingRows(1, 1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(headingRows(3, 14)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14])
    expect(headingRows(22, 14).slice(-2)).toEqual([14, 22])
    expect(headingRows(14, undefined).slice(-1)).toEqual([14])
  })

  it('asks for the order of the names only where one column holds them', () => {
    expect(namesAreWritten(sheet({ nameOrder: 'last_first' }))).toBe('last_first')
    expect(namesAreWritten(sheet({ nameOrder: null }))).toBeNull()
    // Just let go, and the server hasn't answered yet.
    expect(namesAreWritten(sheet({ nameOrder: 'last_first', columns: [column(0, 'firstName'), column(1, 'grade')] }))).toBeNull()
    expect(namesAreWritten(staff({ nameOrder: 'first_last' }))).toBe('first_last')
    expect(withPatch(sheet({ nameOrder: 'first_last' }), { nameOrder: 'last_first' }).nameOrder).toBe('last_first')
  })
})

describe('a drop the server turned down', () => {
  const files = [{ name: 'Students.xlsx', size: 1 }, { name: 'Staff.csv', size: 1 }]
  const refused = (status: number, code: string, message: string, data: unknown = null) => new ApiError(message, { status, code, data })

  it('names the file it was about, and offers the others', () => {
    expect(dropFailure(refused(400, 'TOO_MANY_ROWS', 'This file has more than 1,000 rows.', { file: 1 }), files)).toEqual({
      text: 'Staff.csv: This file has more than 1,000 rows.', others: [files[0]], retry: false, tooMany: false,
    })
    expect(dropFailure(refused(400, 'FILE_TOO_BIG', 'Each file has to be 2 MB or smaller.', { file: 0 }), files)).toMatchObject({ text: 'Students.xlsx: Each file has to be 2 MB or smaller.', others: [files[1]] })
    // No one file is the cause.
    expect(dropFailure(refused(400, 'TOO_MANY_FILES', 'Bring in up to 6 files at a time.'), files)).toMatchObject({ text: 'Bring in up to 6 files at a time.', others: [], retry: false })
  })

  it('says when there are too many unfinished ones, and when to come back', () => {
    expect(dropFailure(refused(409, 'TOO_MANY_DRAFTS', 'x'), files)).toEqual({ text: 'You have 5 imports in progress. Finish or remove one first.', others: [], retry: true, tooMany: true })
    expect(dropFailure(refused(503, 'BUSY', 'x', { file: 0 }), files)).toEqual({ text: "We're reading other lists right now. Try again in a moment.", others: [], retry: true, tooMany: false })
  })

  it('says what is too much, or that another drop is being read', () => {
    const many = 'These lists have 2,400 rows of students. Bring in up to 2,000 at a time.'
    expect(dropFailure(refused(400, 'TOO_MANY_ROWS', many), files)).toEqual({ text: many, others: [], retry: false, tooMany: false })
    const big = 'These files hold more than we can read together. Bring in fewer at a time.'
    expect(dropFailure(refused(400, 'FILES_TOO_BIG', big), files)).toEqual({ text: big, others: [], retry: false, tooMany: false })
    // The same files are fine in a minute.
    const reading = 'Your school is bringing in other files right now. Wait a minute until they are read, then try again.'
    expect(dropFailure(refused(409, 'DROP_IN_PROGRESS', reading), files)).toEqual({ text: reading, others: [], retry: true, tooMany: false })
    expect(dropFailure(refused(409, 'DROP_IN_PROGRESS', ''), files).text).toBe('Your school is already reading a drop. Wait for it to finish.')
  })

  it('lets anything else be tried again', () => {
    expect(dropFailure(refused(500, 'SERVER_ERROR', 'boom'), files)).toEqual({ text: "We couldn't read that. Try again in a minute.", others: [], retry: true, tooMany: false })
    expect(dropFailure(new TypeError('Failed to fetch'), files)).toMatchObject({ text: expect.stringMatching(/couldn't reach/), retry: true })
  })
})

describe('what changed since the last check', () => {
  const none = { create: 0, already: 0, problems: 0 }
  const check = (over: Partial<ImportCheck> = {}): ImportCheck => ({
    counts: { students: { create: 14, already: 3, problems: 1 }, staff: none, parents: none, classes: none }, problems: [], problemCounts: {}, ready: true,
    newStudents: [], newStudentsTotal: 0, newStaff: [], newStaffTotal: 0, newParents: [], newParentsTotal: 0, admins: [], adminsTotal: 0, classPlan: [], classPlanTotal: 0, changedColumns: [], enrolSummary: 'New students join 4 classes each in Term 2.', checkToken: 't1', ...over,
  })
  const admin = (name: string) => ({ sheetId: 's2', row: 2, name, email: `${name}@example.test` })

  it('is said number by number', () => {
    expect(checkChanges(check(), check({ counts: { students: { create: 12, already: 5, problems: 1 }, staff: none, parents: none, classes: none } }))).toEqual([
      'New students: 12, was 14', 'Students already here: 5, was 3',
    ])
  })

  it('tells a student who is here from one we weren’t sure of', () => {
    const students = (already: number) => ({ students: { create: 14, already, problems: 1 }, staff: none, parents: none, classes: none })
    expect(checkChanges(check({ counts: students(3) }), check({ counts: students(4), problemCounts: { ALREADY_HERE_UNSURE: 1 } }))).toEqual(['Students we weren’t sure of: 1, was 0'])
  })

  it('names who becomes an administrator, or no longer does', () => {
    expect(checkChanges(check({ admins: [admin('Test One')] }), check({ admins: [admin('Test Two')] }))).toEqual(['Now an administrator: Test Two', 'No longer an administrator: Test One'])
  })

  it('names who is new now, who no longer is, and who reads otherwise', () => {
    const child = (row: number, name: string, grade = '4') => ({ sheetId: 's1', row, name, grade })
    const students = (...list: ReturnType<typeof child>[]) => check({ newStudents: list, newStudentsTotal: list.length })
    expect(checkChanges(students(child(2, 'Test Amina'), child(3, 'Test Bilal')), students(child(2, 'Test Amina'), child(4, 'Test Clara'))))
      .toEqual(['Now a new student: Test Clara', 'No longer a new student: Test Bilal'])
    expect(checkChanges(students(child(2, 'Test Amina')), students(child(2, 'Test Amina', '5')))).toEqual(['“Test Amina” (Grade 4) is now “Test Amina” (Grade 5)'])
    const many = (first: number) => students(...Array.from({ length: 8 }, (_, i) => child(first + i, `Test ${first + i}`)))
    expect(checkChanges(many(2), many(20))[0]).toBe('Now a new student: Test 20, Test 21, Test 22, Test 23, Test 24 and 3 more')
    // Staff go by their email.
    const person = (row: number, email: string) => ({ sheetId: 's2', row, name: 'Test Khan', email })
    const staffOf = (...list: ReturnType<typeof person>[]) => check({ newStaff: list, newStaffTotal: list.length })
    expect(checkChanges(staffOf(person(2, 'a@example.test')), staffOf(person(2, 'b@example.test')))).toEqual(['“Test Khan” (a@example.test) is now “Test Khan” (b@example.test)'])
    // Only the first 200 are sent, so who is missing from them says nothing.
    const cut = { ...students(child(2, 'Test Amina')), newStudentsTotal: 300 }
    expect(checkChanges(cut, { ...students(child(4, 'Test Clara')), newStudentsTotal: 300 })).toEqual(['The numbers are the same. Something behind them changed, in these lists or at your school.'])
  })

  it('says which classes go to someone else now, though no number moved', () => {
    const cls = (row: number, name: string, email: string) => ({ sheetId: 's3', row, name: `Class ${row}`, grade: '4', section: null, teacher: { name, email } })
    const before = check({ classPlan: [cls(2, 'Test One', 'one@example.test'), cls(3, 'Test Two', 'two@example.test')], classPlanTotal: 2 })
    expect(checkChanges(before, check({ classPlan: [cls(2, 'Test Three', 'three@example.test'), cls(3, 'Test Two', 'two@example.test')], classPlanTotal: 2 })))
      .toEqual(['“Class 2” now goes to Test Three, was Test One'])
    // Two people can have one name.
    expect(checkChanges(before, check({ classPlan: [cls(2, 'Test One', 'other@example.test'), cls(3, 'Test Two', 'two@example.test')], classPlanTotal: 2 })))
      .toEqual(['“Class 2” now goes to Test One (other@example.test), was Test One (one@example.test)'])
    const many = (who: string) => check({ classPlan: Array.from({ length: 8 }, (_, i) => cls(i + 2, `Test ${who}`, `${who}@example.test`)), classPlanTotal: 8 })
    const said = checkChanges(many('One'), many('Two'))
    expect(said).toHaveLength(6)
    expect(said[5]).toBe('3 more classes go to someone else now')
  })

  it('names the columns that go somewhere else or are read otherwise', () => {
    const col = (index: number, heading: string | null) => ({ sheetId: 's1', index, heading })
    expect(checkChanges(check(), check({ changedColumns: [col(4, 'Allergies'), col(2, null)] }))).toEqual(['The “Allergies” column changed.', 'Column C changed.'])
    const said = checkChanges(check(), check({ changedColumns: Array.from({ length: 7 }, (_, i) => col(i, `H${i}`)) }))
    expect(said).toHaveLength(6)
    expect(said[5]).toBe('2 more columns changed.')
  })

  it('says which classes have another grade or name now', () => {
    const cls = (row: number, name: string, grade: string) => ({ sheetId: 's3', row, name, grade, section: null, teacher: { name: 'Test One', email: 'one@example.test' } })
    const before = check({ classPlan: [cls(2, 'History', '7'), cls(3, 'Math A', '4')], classPlanTotal: 2 })
    expect(checkChanges(before, check({ classPlan: [cls(2, 'History', '8'), cls(3, 'Math', '4')], classPlanTotal: 2 })))
      .toEqual(['“History” (Grade 7) is now “History” (Grade 8)', '“Math A” (Grade 4) is now “Math” (Grade 4)'])
    const many = (grade: string) => check({ classPlan: Array.from({ length: 8 }, (_, i) => cls(i + 2, 'Art', grade)), classPlanTotal: 8 })
    const said = checkChanges(many('7'), many('8'))
    expect(said).toHaveLength(6)
    expect(said[5]).toBe('3 more classes have another grade or name now')
  })

  it('repeats the line about classes when that changed, and never says nothing', () => {
    expect(checkChanges(check(), check({ enrolSummary: 'New students join 5 classes each in Term 2.' }))).toEqual(['New students join 5 classes each in Term 2.'])
    expect(checkChanges(check(), check({ enrolSummary: null }))).toEqual(['The numbers are the same. Something behind them changed, in these lists or at your school.'])
    expect(checkChanges(check(), check())).toEqual(['The numbers are the same. Something behind them changed, in these lists or at your school.'])
  })
})
