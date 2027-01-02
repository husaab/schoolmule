// src/lib/nextTerm.ts
// "Prepare next term": turns the server's list of differences into what the
// page shows (grouped by grade, one line per student rather than one per
// class), keeps what the admin picked, and builds the request.
//
// What adds something starts ticked. What replaces or takes away (a different
// teacher, a student only the next term has) starts as "keep": the admin
// picks it or it stays.

import { gradeChip, gradeKey, gradeRank } from './classGradeSections'
import type { NextTermApplyRequest, NextTermInfo, NextTermNewClass, NextTermPlan, NextTermPreview, NextTermReason, NextTermResult } from '@/services/types/nextTerm'
import { termsForGrade } from '@/lib/terms'

export const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** "Ali", "Ali and Sara", "Ali, Sara and 3 others". */
export function nameList(names: string[], max = 4): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length <= max) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `${names.slice(0, max - 1).join(', ')} and ${names.length - (max - 1)} others`
}

/** "Grade 4", "grades 4 to 8", "JK, SK and grades 1, 2 and 5". */
export function gradesPhrase(grades: string[]): string {
  const keys = [...new Set(grades.map(gradeKey))].sort((a, b) => gradeRank(a) - gradeRank(b))
  const numbers = keys.filter((k) => /^\d+$/.test(k))
  const run = numbers.length > 2 && numbers.every((n, i) => i === 0 || Number(n) === Number(numbers[i - 1]) + 1)
  const numbered = numbers.length === 1 ? `Grade ${numbers[0]}` : run ? `grades ${numbers[0]} to ${numbers[numbers.length - 1]}` : `grades ${nameList(numbers, numbers.length)}`
  const others = keys.filter((k) => !/^\d+$/.test(k)).map((k) => gradeChip(k) ?? 'no grade')
  if (!numbers.length) return nameList(others, others.length)
  return others.length ? `${others.join(', ')} and ${numbered}` : numbered
}

/** "February 1, 2027" from YYYY-MM-DD. */
export const longDay = (day: string) =>
  new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })

/**
 * Terms that have one before them in the list and aren't over: the ones that
 * can be prepared. Not a high school's own: its courses start over with other
 * students.
 */
export function preparableTermIds(terms: { termId: string; startDate: string; endDate: string; highSchool?: boolean }[], today: string): string[] {
  return termsForGrade(terms)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(1)
    .filter((t) => t.endDate.slice(0, 10) >= today)
    .map((t) => t.termId)
}

// ---------------------------------------------------------------------------
// What the page lists

export interface StudentRow {
  key: string
  studentId: string
  name: string
  classIds: string[]
}

/** Students missing from (or extra in) the same classes. */
export interface StudentGroup {
  /** "12 classes", "Senior Kindergarten". */
  where: string
  subjects: string[]
  students: StudentRow[]
}

export interface HelperRow {
  key: string
  teacherId: string
  name: string
  where: string
  classIds: string[]
}

export interface GradeBlock {
  key: string
  label: string
  summary: string
  newClasses: (NextTermNewClass & { key: string })[]
  studentGroups: StudentGroup[]
  helpers: HelperRow[]
}

/** "Math", or "Math (Ms B)" when the grade has two. */
const subjectOf = (c: { subject: string; section: string | null }) => (c.section ? `${c.subject} (${c.section})` : c.subject)
const wherePhrase = (subjects: string[]) => (subjects.length === 1 ? subjects[0] : count(subjects.length, 'class', 'classes'))

interface Place {
  classId: string
  grade: string
  subject: string
  section: string | null
}

/** Rows of (person, class) in one grade -> people, grouped by the same set of classes. */
function groupPeople<T extends Place>(rows: T[], idOf: (r: T) => string, nameOf: (r: T) => string, prefix: string): StudentGroup[] {
  const people = new Map<string, { row: StudentRow; subjects: string[] }>()
  for (const r of rows) {
    const id = idOf(r)
    const p = people.get(id) ?? { row: { key: `${prefix}:${gradeKey(r.grade)}:${id}`, studentId: id, name: nameOf(r), classIds: [] }, subjects: [] }
    p.row.classIds.push(r.classId)
    p.subjects.push(subjectOf(r))
    people.set(id, p)
  }
  const groups = new Map<string, StudentGroup>()
  for (const { row, subjects } of people.values()) {
    const key = [...row.classIds].sort().join()
    const g = groups.get(key) ?? { where: wherePhrase(subjects), subjects: [...subjects].sort((a, b) => a.localeCompare(b)), students: [] }
    g.students.push(row)
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.students.length - a.students.length || b.subjects.length - a.subjects.length)
}

const inGrade = <T extends { grade: string }>(rows: T[], key: string) => rows.filter((r) => gradeKey(r.grade) === key)
const gradeName = (key: string) => gradeChip(key) ?? 'No grade'
/** "Grade 8 Quran", "SK Kindergarten"; just "Senior Kindergarten", which says its grade already. */
const className = (grade: string, subject: string) =>
  /^(junior|senior|jk|sk)\b/i.test(subject.trim()) ? subject.trim() : `${gradeName(gradeKey(grade))} ${subject.trim()}`

/** Each grade that is missing something, in school order. */
export function gradeBlocks(plan: NextTermPlan): GradeBlock[] {
  const keys = [...new Set([...plan.newClasses, ...plan.studentsToAdd, ...plan.coTeachersToAdd].map((r) => gradeKey(r.grade)))]
  return keys
    .sort((a, b) => gradeRank(a) - gradeRank(b))
    .map((key) => {
      const newClasses = inGrade(plan.newClasses, key).map((c) => ({ ...c, key: `c:${c.classId}` }))
      const studentGroups = groupPeople(inGrade(plan.studentsToAdd, key), (r) => r.studentId, (r) => r.studentName, 's')
      const helpers = groupPeople(inGrade(plan.coTeachersToAdd, key), (r) => r.teacherId, (r) => r.teacherName, 'h').flatMap((g) =>
        g.students.map((t) => ({ key: t.key, teacherId: t.studentId, name: t.name, where: g.where, classIds: t.classIds })),
      )
      const students = studentGroups.reduce((n, g) => n + g.students.length, 0)
      const parts = [
        newClasses.length ? count(newClasses.length, 'new class', 'new classes') : '',
        students ? `${count(students, 'student')} missing${studentGroups.length === 1 ? ` from ${studentGroups[0].where}` : ''}` : '',
        helpers.length ? `${count(helpers.length, 'co-teacher')} missing` : '',
      ].filter(Boolean)
      return { key, label: gradeName(key), summary: parts.join(', '), newClasses, studentGroups, helpers }
    })
}

/** "Grades 5 and 7 already match Term 1." for the grades with no difference at all. */
export function matchingGradesLine(plan: NextTermPlan, blocks: GradeBlock[], fromName: string): string | null {
  const differs = [...plan.teacherChanges, ...plan.extraStudents, ...plan.movedStudents, ...plan.onlyInNext].map((r) => gradeKey(r.grade))
  const shown = new Set([...blocks.map((b) => b.key), ...differs])
  const rest = [...new Set(plan.grades.map(gradeKey))].filter((g) => !shown.has(g))
  if (!rest.length) return null
  const phrase = gradesPhrase(rest)
  return `${phrase[0].toUpperCase()}${phrase.slice(1)} already ${rest.length === 1 ? 'matches' : 'match'} ${fromName}.`
}

export interface Decision {
  key: string
  title: string
  body: string
  keepLabel: string
  changeLabel: string
  classIds: string[]
}

/** The same subject handed from one teacher to another, as one question. */
export function teacherDecisions(plan: NextTermPlan, from: NextTermInfo, to: NextTermInfo): Decision[] {
  const groups = new Map<string, NextTermPlan['teacherChanges']>()
  for (const t of plan.teacherChanges) {
    const key = `t:${t.subject.toLowerCase()}|${t.from.teacherId}|${t.current.teacherId}`
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  return [...groups].map(([key, rows]) => {
    const [first] = rows
    return {
      key,
      title: `${first.subject}, ${gradesPhrase(rows.map((r) => r.grade))}, has a different teacher`,
      body: `${from.name} has ${first.from.name}. ${to.name} has ${first.current.teacherId ? first.current.name : 'no teacher'}.`,
      keepLabel: first.current.teacherId ? `Keep ${first.current.name}` : 'Leave it without one',
      changeLabel: `Use ${first.from.name}`,
      classIds: rows.map((r) => r.classId),
    }
  })
}

export interface ExtraDecision extends Decision {
  places: { classId: string; studentId: string }[]
}

const isAre = (n: number) => (n === 1 ? 'is' : 'are')
const placeOf = (grade: string, g: StudentGroup) => (g.subjects.length === 1 ? className(grade, g.subjects[0]) : `${g.where} in ${gradeName(grade)}`)
const namesOf = (g: StudentGroup) => nameList(g.students.map((s) => s.name), 6)
const keyOf = (g: StudentGroup) => `${g.students[0].classIds.join()}:${g.students[0].studentId}`
const byGrade = <T extends Place & { studentId: string; studentName: string }>(rows: T[]) =>
  [...new Set(rows.map((r) => gradeKey(r.grade)))]
    .sort((a, b) => gradeRank(a) - gradeRank(b))
    .flatMap((grade) => groupPeople(inGrade(rows, grade), (r) => r.studentId, (r) => r.studentName, 'x').map((group) => ({ grade, group })))

/** Students the next term has in a class they aren't in now: whether they stay is the admin's to say. */
export function extraDecisions(plan: NextTermPlan, from: NextTermInfo, to: NextTermInfo): ExtraDecision[] {
  return byGrade(plan.extraStudents.filter((s) => !s.hasMarks)).map(({ grade, group }) => {
    const n = group.students.length
    return {
      key: `x:${keyOf(group)}`,
      title: `${count(n, 'student is', 'students are')} in ${placeOf(grade, group)} only in ${to.name}`,
      body: `${namesOf(group)}. In ${from.name} ${n === 1 ? "they aren't" : "they're not"} in ${group.subjects.length === 1 ? 'that class' : 'those classes'}.`,
      keepLabel: n === 1 ? 'Keep them there' : 'Keep them',
      changeLabel: 'Take them out',
      classIds: group.students[0].classIds,
      places: group.students.flatMap((s) => s.classIds.map((classId) => ({ classId, studentId: s.studentId }))),
    }
  })
}

/** Told, never changed: work already there, a change of section, a class only the next term has. */
export function notesOf(plan: NextTermPlan, from: NextTermInfo, to: NextTermInfo): { key: string; title?: string; body: string }[] {
  return [
    ...byGrade(plan.extraStudents.filter((s) => s.hasMarks)).map(({ grade, group }) => ({
      key: `w:${keyOf(group)}`,
      body: `${namesOf(group)} ${isAre(group.students.length)} in ${placeOf(grade, group)} only in ${to.name}, with work there already, so they stay.`,
    })),
    ...byGrade(plan.movedStudents).map(({ grade, group }) => ({
      key: `m:${keyOf(group)}`,
      body: `${namesOf(group)} ${isAre(group.students.length)} in ${placeOf(grade, group)} in ${to.name}, another section than in ${from.name}, so they stay there.`,
    })),
    ...onlyInNextNotes(plan, from, to),
  ]
}

/** "Grade 8 Quran is only in Term 2": told, never changed. */
function onlyInNextNotes(plan: NextTermPlan, from: NextTermInfo, to: NextTermInfo): { key: string; title: string; body: string }[] {
  return plan.onlyInNext.map((c) => ({
    key: c.classId,
    title: `${className(c.grade, subjectOf(c))} is only in ${to.name}`,
    body: `${c.teacherName}, ${count(c.studentCount, 'student')}. ${c.archivedBefore ? `Its ${from.name} class is archived. ` : ''}It stays as it is; if you don't need it, delete it from Classes.`,
  }))
}

// ---------------------------------------------------------------------------
// What the admin picked

export interface NextTermChoice {
  /** Unticked additions, by row key. */
  off: ReadonlySet<string>
  /** Decisions answered with the change, by decision key. */
  change: ReadonlySet<string>
  copyAssessments: boolean
}

export const START_CHOICE: NextTermChoice = { off: new Set(), change: new Set(), copyAssessments: false }

export const withFlip = (set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> => {
  const next = new Set(set)
  if (on) next.add(key)
  else next.delete(key)
  return next
}

export function buildRequest(preview: NextTermPreview, choice: NextTermChoice): NextTermApplyRequest | null {
  const { from, to, plan } = preview
  if (!from || !to || !plan) return null
  const blocks = gradeBlocks(plan)
  const on = <T extends { key: string }>(rows: T[]) => rows.filter((r) => !choice.off.has(r.key))
  return {
    fromTermId: from.termId,
    toTermId: to.termId,
    newClassIds: blocks.flatMap((b) => on(b.newClasses).map((c) => c.classId)),
    students: blocks.flatMap((b) => b.studentGroups.flatMap((g) => on(g.students).flatMap((s) => s.classIds.map((classId) => ({ classId, studentId: s.studentId }))))),
    coTeachers: blocks.flatMap((b) => on(b.helpers).flatMap((t) => t.classIds.map((classId) => ({ classId, teacherId: t.teacherId })))),
    teacherClassIds: teacherDecisions(plan, from, to).filter((d) => choice.change.has(d.key)).flatMap((d) => d.classIds),
    removals: extraDecisions(plan, from, to).filter((d) => choice.change.has(d.key)).flatMap((d) => d.places),
    copyAssessments: choice.copyAssessments && gradebooksToFill(plan, choice) > 0,
  }
}

/** Classes that would get the earlier term's assessments: new ones, and ones whose gradebook is empty. */
export const gradebooksToFill = (plan: NextTermPlan, choice: NextTermChoice) =>
  plan.emptyGradebooks.length + plan.newClasses.filter((c) => c.hasAssessments && !choice.off.has(`c:${c.classId}`)).length

export interface NextTermTotals {
  classes: number
  students: number
  coTeachers: number
  teachers: number
  removed: number
  gradebooks: number
}

export function totalsOf(preview: NextTermPreview, choice: NextTermChoice): NextTermTotals {
  const r = buildRequest(preview, choice)
  if (!r || !preview.plan) return { classes: 0, students: 0, coTeachers: 0, teachers: 0, removed: 0, gradebooks: 0 }
  return {
    classes: r.newClassIds.length,
    students: new Set(r.students.map((s) => s.studentId)).size,
    coTeachers: new Set(r.coTeachers.map((t) => t.teacherId)).size,
    teachers: r.teacherClassIds.length,
    removed: new Set(r.removals.map((s) => s.studentId)).size,
    gradebooks: r.copyAssessments ? gradebooksToFill(preview.plan, choice) : 0,
  }
}

export const hasChanges = (t: NextTermTotals) => Object.values(t).some((n) => n > 0)

/** The side panel's figures: what the plan can add (0 once unticked), and what was picked besides. */
export function totalRows(t: NextTermTotals, plan: NextTermPlan): { key: keyof NextTermTotals; n: number; label: string }[] {
  const rows: { key: keyof NextTermTotals; n: number; label: string; offered: boolean }[] = [
    { key: 'classes', n: t.classes, label: t.classes === 1 ? 'class created, with its students' : 'classes created, with their students', offered: plan.newClasses.length > 0 },
    { key: 'students', n: t.students, label: t.students === 1 ? 'student added' : 'students added', offered: plan.studentsToAdd.length > 0 },
    { key: 'coTeachers', n: t.coTeachers, label: t.coTeachers === 1 ? 'co-teacher added' : 'co-teachers added', offered: plan.coTeachersToAdd.length > 0 },
    { key: 'teachers', n: t.teachers, label: t.teachers === 1 ? 'class changes teacher' : 'classes change teacher', offered: false },
    { key: 'removed', n: t.removed, label: t.removed === 1 ? 'student taken out' : 'students taken out', offered: false },
    { key: 'gradebooks', n: t.gradebooks, label: t.gradebooks === 1 ? 'gradebook gets assessments' : 'gradebooks get assessments', offered: false },
  ]
  return rows.filter((r) => r.n > 0 || r.offered).map(({ key, n, label }) => ({ key, n, label }))
}

/** What the confirmation says will happen. */
export function confirmLines(preview: NextTermPreview, choice: NextTermChoice): string[] {
  const { from, to, plan } = preview
  if (!from || !to || !plan) return []
  const t = totalsOf(preview, choice)
  const kept = teacherDecisions(plan, from, to).filter((d) => !choice.change.has(d.key)).reduce((n, d) => n + d.classIds.length, 0)
  return [
    t.classes ? `${count(t.classes, 'class is', 'classes are')} created, with ${t.classes === 1 ? 'its' : 'their'} students and teachers` : '',
    t.students ? `${count(t.students, 'student is', 'students are')} added to classes they are missing from` : '',
    t.coTeachers ? `${count(t.coTeachers, 'co-teacher is', 'co-teachers are')} added` : '',
    t.teachers ? `${count(t.teachers, 'class changes', 'classes change')} to ${t.teachers === 1 ? 'its' : 'their'} ${from.name} teacher` : '',
    kept ? `${count(kept, 'class keeps', 'classes keep')} the teacher ${kept === 1 ? 'it has' : 'they have'} in ${to.name}` : '',
    t.removed ? `${count(t.removed, 'student is', 'students are')} taken out of classes only ${to.name} has them in` : '',
    t.gradebooks ? `${from.name}'s assessments are copied into ${count(t.gradebooks, 'gradebook')}, without marks` : '',
  ].filter(Boolean)
}

/** "7 classes created and 29 students added." */
export function resultLine(r: NextTermResult): string {
  const parts = [
    r.classesCreated ? `${count(r.classesCreated, 'class', 'classes')} created` : '',
    r.studentsAdded ? `${count(r.studentsAdded, 'student')} added` : '',
    r.coTeachersAdded ? `${count(r.coTeachersAdded, 'co-teacher')} added` : '',
    r.teachersChanged ? `${count(r.teachersChanged, 'class', 'classes')} given to another teacher` : '',
    r.studentsRemoved ? `${count(r.studentsRemoved, 'student')} taken out` : '',
    r.gradebooksFilled ? `assessments copied into ${count(r.gradebooksFilled, 'gradebook')}` : '',
  ].filter(Boolean)
  if (!parts.length) return 'Nothing needed changing.'
  const line = nameList(parts, parts.length)
  return `${line[0].toUpperCase()}${line.slice(1)}.`
}

// ---------------------------------------------------------------------------
// The page's own words, the same on the web and in the app

const NOTHING_TO_COMPARE: Record<NextTermReason, { title: string; body: string }> = {
  no_active_term: { title: 'No term is active', body: 'Set the current term to Active in School Settings, then come back.' },
  no_next_term: { title: 'There is no next term yet', body: 'Add it under Academic Terms in School Settings, then come back.' },
  first_term: { title: 'This is the first term of the year', body: 'There is no earlier term to copy from. To bring classes over from last year, use New school year in School Settings.' },
}
export const nothingToCompare = (reason: NextTermReason | null) => NOTHING_TO_COMPARE[reason ?? 'no_next_term']

export const prepareTitle = (preview: NextTermPreview | null) => `Prepare ${preview?.to?.name ?? 'next term'}`

/** "From Term 1 · starts February 1, 2027". `today` is YYYY-MM-DD. */
export const termsLine = (from: NextTermInfo, to: NextTermInfo, today: string) =>
  `From ${from.name} · ${to.startDate > today ? 'starts' : 'started'} ${longDay(to.startDate)}`

export interface NextTermView {
  from: NextTermInfo
  to: NextTermInfo
  plan: NextTermPlan
  /** What the page is showing, in a sentence or two. */
  lead: string
  blocks: GradeBlock[]
  /** Questions: a different teacher, a student only the next term has. */
  decisions: Decision[]
  /** Told, never changed. */
  notes: { key: string; title?: string; body: string }[]
  matching: string | null
  /** Who sees it, and when. */
  audience: string
}

export function viewOf({ from, to, plan }: NextTermPreview): NextTermView | null {
  if (!from || !to || !plan) return null
  const blocks = gradeBlocks(plan)
  const decisions = [...teacherDecisions(plan, from, to), ...extraDecisions(plan, from, to)]
  const promise = `Nothing changes until you press Prepare ${to.name}, and ${from.name} stays as it is.`
  const lead = plan.fromCount === 0
    ? `${from.name} has no classes yet, so there is nothing to copy.`
    : !blocks.length && !decisions.length
      ? `${to.name} already has every class, student and teacher ${from.name} has.`
      : plan.toCount === 0
        ? `${to.name} has no classes yet. These are ${from.name}'s, with the students in them today. ${promise}`
        : `${to.name} already has ${count(plan.toCount, 'class', 'classes')}. Here is what's different from ${from.name}. ${promise}`
  return {
    from, to, plan, lead, blocks, decisions,
    notes: notesOf(plan, from, to),
    matching: blocks.length ? matchingGradesLine(plan, blocks, from.name) : null,
    audience: to.isActive
      ? `${to.name} is active, so teachers and parents see changes right away.`
      : from.isActive
        ? `Teachers and parents keep seeing ${from.name} until you set ${to.name} to Active.`
        : `Teachers and parents don't move to ${to.name} until you set it to Active.`,
  }
}

/** Beside the assessments tick. */
export const assessmentsNote = (plan: NextTermPlan, choice: NextTermChoice) =>
  `Names and weights only, no marks or dates, into ${count(gradebooksToFill(plan, choice), 'empty gradebook')}. Teachers can change them.`

/** What comes after: when teachers see the term. `today` is YYYY-MM-DD. */
export function afterwards(from: NextTermInfo, to: NextTermInfo, today: string): { title: string; body: string } {
  if (to.isActive) {
    return { title: 'Teachers see these classes now', body: `${to.name} is the active term. ${from.name} is still there under the term filter, with its marks.` }
  }
  const when = to.startDate > today ? `On ${longDay(to.startDate)}, set` : "When you're ready, set"
  return {
    title: from.isActive ? `Teachers still see ${from.name}` : `${to.name} isn't active yet`,
    body: `${when} ${to.name} to Active in School Settings. If classes change before then, come back here: it shows whatever is still different, including what you left out.`,
  }
}
