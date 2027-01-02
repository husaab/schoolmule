// src/lib/gradingPage.ts
// Admin Panel → Grading: the page's rules and words (gradingPage.test.ts).
// What a grading means is reportkit/grading; this is only how a person edits
// one. Pure, and the app copies it unchanged.
//
// A letter and a rating keep their id while they are edited: that is how the
// ratings teachers already gave follow a code that is renamed. So nothing here
// may ever hand an id to another letter or rating.

import {
  GRADED,
  KINDERGARTEN,
  SCALE_PRESETS,
  bandRanges,
  checkGrading,
  letterFor,
  onlineMark,
  onlineShow,
  ratingOf,
  reportMark,
  ruleFor,
  type GradeRule,
  type GradingBand,
  type GradingProblem,
  type KindergartenGrade,
  type LetterScale,
  type MarkShow,
  type OnlineShow,
  type RatingKind,
  type RatingTone,
  type ScalePreset,
  type SchoolGrading,
  type SkillLevel,
  type SkillRating,
} from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'
import type { KindergartenFacts, RatingOrphan, RatingReplacements, RatingsKey } from '@/services/types/schoolGrading'

export const DOC_TYPES: DocType[] = ['progress_report', 'report_card']
export const DOC_WORDS: Record<DocType, string> = { progress_report: 'Progress report', report_card: 'Report card' }

export const SHOW_OPTIONS: { id: MarkShow; label: string }[] = [
  { id: 'percent', label: 'Percentage' },
  { id: 'letter', label: 'Letter' },
  { id: 'both', label: 'Both' },
]
export const ONLINE_OPTIONS: { id: OnlineShow; label: string }[] = [{ id: 'same', label: 'Same as the report card' }, ...SHOW_OPTIONS]
export const KIND_OPTIONS: { id: RatingKind; label: string }[] = [
  { id: 'levels', label: 'Your own words' },
  { id: 'letters', label: 'Letters' },
  { id: 'percent', label: 'Percentages' },
]
export const TONE_OPTIONS: { id: RatingTone; label: string }[] = [
  { id: 'strong', label: 'Doing well' },
  { id: 'steady', label: 'Getting there' },
  { id: 'starting', label: 'Just starting' },
  { id: 'concern', label: 'Needs help' },
  { id: 'unrated', label: 'Not rated yet' },
]

export const GRADING_LEAD = 'How marks look on report cards, online and in emails to families. Teachers still mark in numbers.'
export const GRADES_LEAD = 'Choose what the report card shows, and what families see on their own pages and in the emails about new grades.'
export const TONE_HINT = '“It means” sets the tone when AI helps a teacher write a comment. Families don’t see it.'
export const REPORTS_MADE_NOTE = 'Report cards already made keep the marks they were printed with. Make them again to use new ones.'
export const SKILLS_NOTE = 'Work habits, behaviour and learning skills stay E, G, S and N.'
export const HIGH_SCHOOL_NOTE = 'Grades 9 to 12 always show percentages, like Ontario credits and transcripts.'

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** An id no letter or rating has had. */
export const freshId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/** ['1','2','3','5'] → "Grades 1 to 3 and 5". */
export function gradesText(grades: readonly string[]): string {
  const runs: string[][] = []
  for (const g of grades) {
    const run = runs[runs.length - 1]
    if (run && Number(run[run.length - 1]) + 1 === Number(g)) run.push(g)
    else runs.push([g])
  }
  const parts = runs.flatMap((r) => (r.length > 2 ? [`${r[0]} to ${r[r.length - 1]}`] : r))
  const last = parts.pop()
  if (!last) return ''
  return `${grades.length === 1 ? 'Grade' : 'Grades'} ${parts.length > 0 ? `${parts.join(', ')} and ${last}` : last}`
}

// ── letters ───────────────────────────────────────────────────

const editScale = (g: SchoolGrading, scaleId: string, edit: (s: LetterScale) => LetterScale): SchoolGrading => ({
  ...g,
  scales: g.scales.map((s) => (s.id === scaleId ? edit(s) : s)),
})

export const renameScale = (g: SchoolGrading, scaleId: string, name: string) => editScale(g, scaleId, (s) => ({ ...s, name }))

export const editBand = (g: SchoolGrading, scaleId: string, bandId: string, patch: Partial<Omit<GradingBand, 'id'>>) =>
  editScale(g, scaleId, (s) => ({ ...s, bands: s.bands.map((b) => (b.id === bandId ? { ...b, ...patch } : b)) }))

/** A new letter has no start yet: NaN, which the check asks for in words. */
export const addBand = (g: SchoolGrading, scaleId: string) =>
  editScale(g, scaleId, (s) => ({ ...s, bands: [...s.bands, { id: freshId('b'), label: '', min: NaN }] }))

export const removeBand = (g: SchoolGrading, scaleId: string, bandId: string) =>
  editScale(g, scaleId, (s) => ({ ...s, bands: s.bands.filter((b) => b.id !== bandId) }))

/** What someone typed where a whole percent goes; NaN for nothing. */
export const percentTyped = (text: string): number => {
  const digits = text.replace(/\D/g, '').slice(0, 3)
  return digits === '' ? NaN : Number(digits)
}
export const percentShown = (n: number): string => (Number.isFinite(n) ? String(n) : '')

/** A ready-made set of letters, with its pass mark. A letter that was there already keeps its id. */
export function withPreset(g: SchoolGrading, scaleId: string, preset: ScalePreset): SchoolGrading {
  const next = editScale(g, scaleId, (s) => ({
    ...s,
    bands: preset.bands.map((b) => ({ ...b, id: s.bands.find((x) => same(x.label, b.label))?.id ?? freshId('b') })),
  }))
  return { ...next, below: { ...preset.below } }
}

/** The ready-made letters a scale still is. */
export function presetOf(scale: LetterScale, below: SchoolGrading['below']): ScalePreset | null {
  const text = (bands: GradingBand[]) => [...bands].sort((a, b) => b.min - a.min).map((b) => `${b.label}:${b.min}`).join()
  return (
    SCALE_PRESETS.find(
      (p) => text(p.bands) === text(scale.bands) && p.below.enabled === below.enabled && (!below.enabled || (p.below.threshold === below.threshold && p.below.text === below.text)),
    ) ?? null
  )
}

/** A second set of letters starts as a copy of the first, to be changed. */
export function addScale(g: SchoolGrading): { grading: SchoolGrading; scaleId: string } {
  const id = freshId('s')
  let n = g.scales.length + 1
  while (g.scales.some((s) => same(s.name, `Letters ${n}`))) n += 1
  const scale: LetterScale = { id, name: `Letters ${n}`, bands: g.scales[0].bands.map((b) => ({ ...clone(b), id: freshId('b') })) }
  return { grading: { ...g, scales: [...g.scales, scale] }, scaleId: id }
}

/** Takes a set of letters away; whatever used it goes to the first one left. */
export function removeScale(g: SchoolGrading, scaleId: string): SchoolGrading {
  const scales = g.scales.filter((s) => s.id !== scaleId)
  if (scales.length === 0) return g
  const to = (id: string) => (id === scaleId ? scales[0].id : id)
  const grades = Object.fromEntries(Object.entries(g.grades).map(([k, r]) => [k, { ...r, scaleId: to(r.scaleId) }]))
  const kindergarten = clone(g.kindergarten)
  for (const k of KINDERGARTEN) for (const d of DOC_TYPES) kindergarten[k][d].scaleId = to(kindergarten[k][d].scaleId)
  return { ...g, scales, grades, kindergarten }
}

/** "Grades 1 to 3, JK report card"; '' when nothing shows these letters. */
export function usesOfScale(g: SchoolGrading, scaleId: string): string {
  const grades = GRADED.filter((n) => {
    const r = g.grades[n]
    return r.scaleId === scaleId && (r.report !== 'percent' || onlineShow(n, g) !== 'percent')
  })
  const kinder = KINDERGARTEN.flatMap((k) =>
    DOC_TYPES.filter((d) => ratingOf(g, k, d).kind === 'letters' && ratingOf(g, k, d).scaleId === scaleId).map((d) => `${k} ${DOC_WORDS[d].toLowerCase()}`),
  )
  return [gradesText(grades), ...kinder].filter(Boolean).join(', ')
}

/** The letters from 0 to 100 as they lie, for the strip: each with how much of it they cover. */
export function stripOf(scale: LetterScale, below: SchoolGrading['below']): { key: string; label: string; share: number; low: boolean }[] {
  const ready = scale.bands.filter((b) => Number.isInteger(b.min) && b.min >= 0 && b.min <= 100)
  const parts = bandRanges({ ...scale, bands: ready }, below)
    .reverse()
    .map((r) => ({ key: r.id, label: r.label, share: r.to - r.from + 1, low: false }))
  const low = below.enabled ? Math.max(0, Math.min(100, Math.ceil(below.threshold))) : 0
  return low > 0 ? [{ key: 'below', label: below.text, share: low, low: true }, ...parts] : parts
}

/** A mark someone tries: "89.6" → what the scale makes of it; null when it isn't a mark. */
export function tryMark(text: string, scale: LetterScale, g: SchoolGrading): string | null {
  const value = text.trim().replace(/%$/, '').replace(',', '.')
  const n = Number(value)
  if (value === '' || !Number.isFinite(n) || n < 0 || n > 100) return null
  const ready = { ...scale, bands: scale.bands.filter((b) => Number.isInteger(b.min)) }
  return letterFor(n, '1', { ...g, scales: [ready], grades: { '1': { report: 'letter', online: 'same', scaleId: ready.id } } }) || null
}

// ── Grades 1 to 8 ─────────────────────────────────────────────

export const editGrades = (g: SchoolGrading, grades: readonly string[], patch: Partial<GradeRule>): SchoolGrading => ({
  ...g,
  grades: Object.fromEntries(Object.entries(g.grades).map(([k, r]) => [k, grades.includes(k) ? { ...r, ...patch } : r])),
})

/** The one value all of them have, or null when they differ. */
export function sharedRule<K extends keyof GradeRule>(g: SchoolGrading, grades: readonly string[], key: K): GradeRule[K] | null {
  const values = new Set(grades.map((n) => g.grades[n]?.[key]))
  return values.size === 1 ? ([...values][0] as GradeRule[K]) : null
}

/** 82.4% as the grade's report card has it, and as its families read it online. */
export function exampleOf(grade: string, g: SchoolGrading, pct = 82.4): { report: string; online: string } {
  return ruleFor(g, grade) ? { report: reportMark(pct, grade, g), online: onlineMark(pct, grade, g) } : { report: '', online: '' }
}

// ── JK and SK ─────────────────────────────────────────────────

export const editRating = (g: SchoolGrading, grade: KindergartenGrade, docType: DocType, patch: Partial<SkillRating>): SchoolGrading => ({
  ...g,
  kindergarten: { ...g.kindergarten, [grade]: { ...g.kindergarten[grade], [docType]: { ...g.kindergarten[grade][docType], ...patch } } },
})

export const addLevel = (levels: SkillLevel[]): SkillLevel[] => [...levels, { id: freshId('l'), code: '', label: '', tone: 'steady' }]
export const editLevel = (levels: SkillLevel[], id: string, patch: Partial<Omit<SkillLevel, 'id'>>): SkillLevel[] => levels.map((l) => (l.id === id ? { ...l, ...patch } : l))
export const removeLevel = (levels: SkillLevel[], id: string): SkillLevel[] => levels.filter((l) => l.id !== id)
export function moveLevel(levels: SkillLevel[], id: string, by: -1 | 1): SkillLevel[] {
  const at = levels.findIndex((l) => l.id === id)
  const to = at + by
  if (at < 0 || to < 0 || to >= levels.length) return levels
  const next = [...levels]
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}

/** One document's ratings used for another: a code that is on both keeps the other's id, so its ratings stay put. */
export function copyRating(g: SchoolGrading, from: { grade: KindergartenGrade; docType: DocType }, to: { grade: KindergartenGrade; docType: DocType }): SchoolGrading {
  const [source, target] = [ratingOf(g, from.grade, from.docType), ratingOf(g, to.grade, to.docType)]
  return editRating(g, to.grade, to.docType, {
    kind: source.kind,
    scaleId: source.scaleId,
    levels: source.levels.map((l) => ({ ...clone(l), id: target.levels.find((x) => same(x.code, l.code))?.id ?? freshId('l') })),
  })
}

const SKILL_FACTS: Record<RatingsKey, keyof KindergartenFacts> = {
  'JK:progress_report': 'jkProgressSkills',
  'JK:report_card': 'jkCardSkills',
  'SK:progress_report': 'skProgressSkills',
  'SK:report_card': 'skCardSkills',
}
export const ratingsKey = (grade: KindergartenGrade, docType: DocType): RatingsKey => `${grade}:${docType}`
export const skillCount = (facts: KindergartenFacts, grade: KindergartenGrade, docType: DocType): number => facts[SKILL_FACTS[ratingsKey(grade, docType)]]
export const skillsLine = (n: number): string => (n === 0 ? 'No skills yet' : plural(n, 'skill'))

/** A school with no JK or SK, this year or set up, is asked before it sees their part of the page. */
export const hasKindergarten = (facts: KindergartenFacts): boolean => Object.values(facts).some((n) => n > 0)

// ── saving ────────────────────────────────────────────────────

/** Whether anything is different from what is saved, half-typed rows included. */
export const isChanged = (draft: SchoolGrading, saved: SchoolGrading): boolean => JSON.stringify(draft) !== JSON.stringify(saved)

export const problemsOf = (draft: SchoolGrading): GradingProblem[] => checkGrading(draft).problems

export const problemsAt = (problems: GradingProblem[], at: string): string[] => problems.filter((p) => p.at === at).map((p) => p.message)

export const ratingOrphanLine = (o: RatingOrphan): string =>
  `${o.grade} ${DOC_WORDS[o.documentType].toLowerCase()}: ${o.rating}, given ${o.count === 1 ? 'once' : `${o.count.toLocaleString('en-CA')} times`}`

/** The answers to "what does each rating become?", once every one has an answer. */
export function replacementsOf(orphans: RatingOrphan[], answers: Record<string, string | null | undefined>): RatingReplacements | null {
  const out: RatingReplacements = {}
  for (const o of orphans) {
    const answer = answers[orphanKey(o)]
    if (answer === undefined || answer === '') return null
    ;(out[ratingsKey(o.grade, o.documentType)] ??= {})[o.rating] = answer
  }
  return out
}
export const orphanKey = (o: RatingOrphan): string => `${ratingsKey(o.grade, o.documentType)}:${o.rating}`

export const savedWords = (changedRatings: number): string =>
  changedRatings > 0 ? `Grading saved, and ${plural(changedRatings, 'rating')} changed with it` : 'Grading saved'

/** Where this year's grading comes from, under the title. */
export function sourceLine(page: { savedBy: string | null; fromYear: string | null }, day: string | null): string {
  if (page.fromYear) return `Carried over from ${page.fromYear}.`
  if (!day) return 'Nobody at your school has changed this yet.'
  return page.savedBy ? `Last changed by ${page.savedBy} on ${day}.` : `Last changed on ${day}.`
}
