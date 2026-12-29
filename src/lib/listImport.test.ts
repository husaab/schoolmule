// Bringing in a school's own lists: what each screen says and allows.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import {
  FIELDS, IMPORT_KINDS, KIND_CHOICES, PROBLEM_CODES, SAMPLE_ROWS, canUndo, checkBlocker, checkFiles, columnName, columnNote, failureText,
  fieldGroups, fieldLabel, filledLine, importBlocker, importState, invitesLine, keptReason, listCounts, lookTwice, mergePatches,
  problemText, problemsLeft, readings, rowCounts, sampleOf, sendTo, sheetSays, sheetTitle, startsOver, stillNeeded, summaryLine, unsureColumns, valueChoices, withPatch,
} from './listImport'
import type { ImportCheck, ImportColumn, ImportProblem, ImportSheet } from '@/services/types/listImport'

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
  it('offers the three kinds and leaving a sheet out', () => {
    expect(KIND_CHOICES).toEqual([
      { id: 'students', label: 'Students' },
      { id: 'staff', label: 'Staff' },
      { id: 'classes', label: 'Classes' },
      { id: 'skip', label: 'Skip this sheet' },
    ])
  })

  it('has the fields the server takes for each kind', () => {
    expect(FIELDS.students.map((f) => f.key)).toEqual([
      'firstName', 'lastName', 'name', 'grade', 'gender', 'dateOfBirth', 'oen', 'studentEmail', 'homeroomTeacher',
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
    expect(unsureColumns(sheet({ columns: [column(0, 'name', { confidence: 0.5 }), column(1, 'grade')] }))).toBe(1)
    expect(unsureColumns(sheet({ kind: 'skip', columns: [column(0, 'name', { confidence: 0.5 })] }))).toBe(0)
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

  it('offers what each can be read as, and says what leaving it does', () => {
    expect(valueChoices('grade').options.map((o) => o.label)).toEqual(['JK', 'SK', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8'])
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

  it('changes waiting to be saved are put together, sheet by sheet', () => {
    expect(mergePatches({ a: { mapping: { 0: 'name', 1: 'grade' } } }, { a: { mapping: { 0: null } }, b: { kind: 'skip' } })).toEqual({ a: { mapping: { 0: null, 1: 'grade' } }, b: { kind: 'skip' } })
    expect(mergePatches({ a: { valueMaps: { grade: { K: 'SK' } } } }, { a: { valueMaps: { grade: { 'Gr. 4': '4' }, gender: { F: 'female' } } } }))
      .toEqual({ a: { valueMaps: { grade: { K: 'SK', 'Gr. 4': '4' }, gender: { F: 'female' } } } })
    // The old kind's columns mean nothing to the new one.
    expect(mergePatches({ a: { mapping: { 0: 'motherEmail' } } }, { a: { kind: 'staff' } })).toEqual({ a: { kind: 'staff' } })
    expect(mergePatches({ a: { kind: 'staff' } }, { a: { mapping: { 0: 'email' } } })).toEqual({ a: { kind: 'staff', mapping: { 0: 'email' } } })
    // Other headings are other columns, of the same kind.
    expect(mergePatches({ a: { kind: 'staff', mapping: { 0: 'email' } } }, { a: { headerRow: 2 } })).toEqual({ a: { kind: 'staff', headerRow: 2 } })
    expect(startsOver({ kind: 'staff' })).toBe(true)
    expect(startsOver({ headerRow: 0 })).toBe(true)
    expect(startsOver({ mapping: {} })).toBe(false)
    expect(startsOver(undefined)).toBe(false)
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
    expect(rowCounts([sheet(), sheet({ rowCount: 8 }), staff(), staff({ kind: 'skip' }), staff({ kind: 'unknown' })])).toEqual({ students: 150, staff: 9, classes: 0 })
  })

  it('counts the rows of a draft and what an import made, and never one for the other', () => {
    const rows = { students: 142, staff: 9, classes: 0 }
    const created = { students: 140, staff: 9, classes: 0 }
    expect(listCounts({ status: 'draft', summary: { files: ['a.csv'], rows } })).toEqual(rows)
    expect(listCounts({ status: 'applied', summary: { files: ['a.csv'], rows, created } })).toEqual(created)
    expect(listCounts({ status: 'undone', summary: { rows, created } })).toEqual(created)
    expect(listCounts({ status: 'applied', summary: { rows } })).toBeNull()
    expect(listCounts({ status: 'failed', summary: { rows } })).toEqual(rows)
    expect(listCounts({ status: 'draft', summary: null })).toBeNull()
  })

  it('says whose blanks were filled in', () => {
    expect(filledLine({ students: { created: 0, filled: 2 }, staff: { created: 0 }, classes: { created: 0 } })).toBe('Filled in blanks on 2 students who were already here.')
    expect(filledLine({ students: { created: 0, filled: 1 }, staff: { created: 0 }, classes: { created: 0 } })).toBe('Filled in blanks on 1 student who was already here.')
    expect(filledLine({ students: { created: 9 }, staff: { created: 0 }, classes: { created: 0 } })).toBeNull()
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

describe('a call that failed', () => {
  it('says what the server said, unless the server itself broke', () => {
    expect(failureText(new ApiError('This file has more than 1,000 rows.', { status: 400 }), 'x')).toBe('This file has more than 1,000 rows.')
    expect(failureText(new ApiError('relation does not exist', { status: 500 }), 'Try again.')).toBe('Try again.')
    expect(failureText(new ApiError('Something went wrong', { status: 413 }), 'Try again.')).toBe('Try again.')
    expect(failureText(new TypeError('Failed to fetch'), 'Try again.')).toBe("We couldn't reach SchoolMule. Check your connection and try again.")
  })
})

describe('problems', () => {
  const problem = (code: string, over: Partial<ImportProblem> = {}): ImportProblem => ({ sheetId: 's1', row: 14, field: null, code, message: '', ...over })

  it('every code has its own plain sentence', () => {
    const said = PROBLEM_CODES.map((code) => problemText(problem(code), 'students'))
    for (const text of said) {
      expect(text).toMatch(/^[A-Z“].*\.$/)
      expect(text).not.toMatch(/—|undefined|null/)
    }
    expect(new Set(said).size).toBe(PROBLEM_CODES.length)
    expect(PROBLEM_CODES).toEqual(expect.arrayContaining([
      'MISSING_NAME', 'MISSING_GRADE', 'GRADE_OUTSIDE_RANGE', 'BAD_EMAIL', 'EMAIL_OTHER_SCHOOL', 'EMAIL_NOT_ALLOWED',
      'DUPLICATE_IN_FILE', 'TEACHER_NOT_FOUND', 'MISSING_SUBJECT', 'NO_MAPPING_FOR_REQUIRED',
    ]))
  })

  it('shows what is in the cell when the server sends it', () => {
    expect(problemText(problem('GRADE_OUTSIDE_RANGE', { value: 'Grade 9' }), 'students')).toBe('“Grade 9”: SchoolMule covers JK to Grade 8 today.')
    expect(problemText(problem('TEACHER_NOT_FOUND', { value: 'Test Teacher' }), 'classes')).toBe("“Test Teacher” isn't in your staff list or at your school yet.")
    expect(problemText(problem('BAD_EMAIL', { field: 'motherEmail', value: 'nope' }), 'students')).toBe("“nope” (mother's email) isn't a whole email address.")
    expect(problemText(problem('BAD_EMAIL', { field: 'email' }), 'staff')).toBe("The email isn't a whole email address.")
  })

  it('names the column a sheet has none for', () => {
    expect(problemText(problem('NO_MAPPING_FOR_REQUIRED', { row: null, field: 'oen' }), 'students')).toBe('No column is chosen for the OEN.')
    expect(problemText(problem('NO_MAPPING_FOR_REQUIRED', { row: null, field: 'grade' }), 'students')).toBe('No column is chosen for the grade.')
  })

  it('uses the server’s words for a code it doesn’t know', () => {
    expect(problemText(problem('SOMETHING_NEW', { message: 'The server knows.' }), 'students')).toBe('The server knows.')
    expect(problemText(problem('SOMETHING_NEW'), 'students')).toBe("This row can't come in as it is.")
  })

  it('counts the ones that aren’t shown', () => {
    const some = (n: number) => Array.from({ length: n }, () => problem('MISSING_NAME'))
    const counts = { students: { create: 0, already: 0, problems: 260 }, staff: { create: 0, already: 0, problems: 5 }, classes: { create: 0, already: 0, problems: 0 } }
    expect(problemsLeft({ counts, problems: some(200), ready: true }, 50)).toBe(215)
    expect(problemsLeft({ counts: { ...counts, students: counts.classes, staff: counts.classes }, problems: some(3), ready: true }, 50)).toBe(0)
  })
})

describe('whether the lists can come in', () => {
  const none = { create: 0, already: 0, problems: 0 }
  const check = (over: Partial<ImportCheck['counts']> = {}, rest: Partial<ImportCheck> = {}): ImportCheck => ({
    counts: { students: { create: 10, already: 0, problems: 0 }, staff: none, classes: none, ...over }, problems: [], ready: true, ...rest,
  })
  const blocking: ImportProblem = { sheetId: 's1', row: null, field: 'grade', code: 'NO_MAPPING_FOR_REQUIRED', message: '' }

  it('yes with something to make, even when some rows have a problem', () => {
    expect(importBlocker(check(), false, [sheet()])).toBeNull()
    expect(importBlocker(check({ students: { create: 1, already: 3, problems: 9 } }), false, [sheet()])).toBeNull()
  })

  it('not while a whole sheet is missing something', () => {
    expect(importBlocker(check({}, { ready: false, problems: [blocking] }), false, [sheet()])).toBe('No column is chosen for the grade.')
    expect(importBlocker(check({}, { ready: false }), false, [sheet()])).toBe('Something in these lists still needs fixing.')
    // What blocks is said even when the server calls it ready.
    expect(importBlocker(check({}, { problems: [blocking] }), false, [sheet()])).toBe('No column is chosen for the grade.')
  })

  it('not with nothing new in it, unless blanks can be filled in', () => {
    const allHere = check({ students: { create: 0, already: 10, problems: 0 } })
    expect(importBlocker(allHere, false, [sheet()])).toBe('Everyone and everything in these lists is already here.')
    expect(importBlocker(allHere, true, [sheet()])).toBeNull()
    expect(importBlocker(check({ students: none, staff: { create: 0, already: 4, problems: 0 } }), true, [sheet()])).toBe('Everyone and everything in these lists is already here.')
    expect(importBlocker(check({ students: { create: 0, already: 0, problems: 4 } }), false, [sheet()])).toBe('None of these rows can come in yet. Fix them in your file and bring it in again.')
    expect(importBlocker(check({ students: none }), false, [sheet()])).toBe('There are no rows to bring in.')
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
    expect(importState('failed')).toEqual({ label: "Didn't go through", tone: 'quiet' })
  })

  it('says how the invitations went', () => {
    expect(invitesLine({ sent: 9, refused: 0 })).toBe('9 invitations sent.')
    expect(invitesLine({ sent: 1, refused: 0 })).toBe('1 invitation sent.')
    expect(invitesLine({ sent: 7, refused: 2 })).toBe("7 invitations sent. 2 didn't go out: your school may have reached today's limit. Try those again tomorrow.")
    expect(invitesLine({ sent: 0, refused: 1 })).toBe("1 didn't go out: your school may have reached today's limit. Try it again tomorrow.")
    expect(invitesLine({ sent: 0, refused: 0 })).toBe('Everyone has their invitation already.')
  })

  it('says why undo kept something', () => {
    expect(keptReason('HAS_MARKS')).toBe('Has marks')
    expect(keptReason('Has a message thread')).toBe('Has a message thread')
    expect(keptReason('SOMETHING_NEW')).toBe('Changed since')
    expect(keptReason('')).toBe('Changed since')
  })
})
