import { SCALES } from './defaults/scales';
import { DEFAULT_MARK_RULES, ONTARIO_LETTER_BANDS, formatMark, percentToLetter } from './format';
import type { DocType, MarkFormatRule, MarkRules, MarkValue, RatingScale, TemplateDoc } from './types';

/**
 * How a school grades (Admin Panel → Grading): its letters and where each one
 * starts, which grades get letters or percentages, and the ratings JK and SK
 * use. The one place a percentage becomes a letter: reports, family pages,
 * emails and the backend (through the bundle) all ask this module.
 *
 * Rounding is one rule: to a whole percent, then the letter. "Below a pass"
 * looks at the exact mark, so 49.6 is below 50.
 */

export type MarkShow = 'percent' | 'letter' | 'both';
/** 'same' = whatever the report card shows. */
export type OnlineShow = 'same' | MarkShow;
/** What a rating says about the child: the comment writer's tone and the key's colour. */
export type RatingTone = 'strong' | 'steady' | 'starting' | 'concern' | 'unrated';
/** What a JK/SK teacher gives each skill: one of the school's own levels, a letter, or a percentage. */
export type RatingKind = 'levels' | 'letters' | 'percent';
export type KindergartenGrade = 'JK' | 'SK';

export interface GradingBand {
  id: string;
  label: string;
  /** The whole percent it starts at; it runs up to the next letter. */
  min: number;
  description?: string;
}

export interface LetterScale {
  id: string;
  name: string;
  bands: GradingBand[];
}

export interface GradeRule {
  report: MarkShow;
  online: OnlineShow;
  scaleId: string;
}

export interface SkillLevel {
  id: string;
  /** What the teacher picks and the report prints, e.g. "DV". */
  code: string;
  label: string;
  description?: string;
  tone: RatingTone;
}

export interface SkillRating {
  kind: RatingKind;
  /** The letter scale, for 'letters'. */
  scaleId: string;
  /** Kept while the kind is something else, so switching back loses nothing. */
  levels: SkillLevel[];
}

export interface SchoolGrading {
  version: 1;
  scales: LetterScale[];
  grades: Record<string, GradeRule>;
  /** A mark under `threshold` prints `text` on report cards, and wherever a letter shows. */
  below: { enabled: boolean; threshold: number; text: string };
  /** Printed when nothing counts yet. */
  noMark: string;
  /** Decimals of a percentage on a report card. */
  decimals: 0 | 1;
  kindergarten: Record<KindergartenGrade, Record<DocType, SkillRating>>;
}

export const GRADED = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
export const KINDERGARTEN: KindergartenGrade[] = ['JK', 'SK'];
const DOC_TYPES: DocType[] = ['progress_report', 'report_card'];
export const LIMITS = { scales: 8, bands: 20, levels: 12, letter: 12, code: 24, label: 60, description: 300, name: 40 } as const;

const gradeKey = (grade: unknown) => String(grade ?? '').trim().toUpperCase();
const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ───────────────────────────────────────────────────────── starting points ──

const bands = (rows: Array<[string, number, string?]>): GradingBand[] =>
  rows.map(([label, min, description], i) => ({ id: `b${i + 1}`, label, min, ...(description ? { description } : {}) }));

export interface ScalePreset {
  key: string;
  name: string;
  note: string;
  bands: GradingBand[];
  below: SchoolGrading['below'];
}

const PASS_50 = { enabled: true, threshold: 50, text: 'R' };
const NO_PASS = { enabled: false, threshold: 50, text: 'R' };

export const SCALE_PRESETS: ScalePreset[] = [
  {
    key: 'ontario',
    name: 'Ontario letters',
    note: 'A+ from 90, A from 85, down to D- from 50. R below 50.',
    bands: bands(ONTARIO_LETTER_BANDS.map((b) => [b.label, b.min])),
    below: PASS_50,
  },
  {
    key: 'a-f',
    name: 'A to F',
    note: 'A from 90, B from 80, C from 70, D from 60, F below.',
    bands: bands([['A', 90], ['B', 80], ['C', 70], ['D', 60], ['F', 0]]),
    below: NO_PASS,
  },
  {
    key: 'a-f-plus',
    name: 'A+ to F',
    note: 'A+ from 97, A from 93, A- from 90, and so on. F below 60.',
    bands: bands([['A+', 97], ['A', 93], ['A-', 90], ['B+', 87], ['B', 83], ['B-', 80], ['C+', 77], ['C', 73], ['C-', 70], ['D+', 67], ['D', 63], ['D-', 60], ['F', 0]]),
    below: NO_PASS,
  },
  {
    key: 'levels',
    name: 'Levels 1 to 4',
    note: 'Level 4 from 80, 3 from 70, 2 from 60, 1 from 50. R below 50.',
    bands: bands([
      ['4', 80, 'Goes beyond the expectations for the grade'],
      ['3', 70, 'Meets the expectations for the grade'],
      ['2', 60, 'Approaches the expectations for the grade'],
      ['1', 50, 'Falls below the expectations for the grade'],
    ]),
    below: PASS_50,
  },
];

const TONES: Record<KindergartenGrade, Record<DocType, { scale: RatingScale; tones: RatingTone[] }>> = {
  JK: {
    progress_report: { scale: SCALES.jkProgress, tones: ['strong', 'starting', 'concern', 'unrated'] },
    report_card: { scale: SCALES.jkCard, tones: ['starting', 'strong', 'concern'] },
  },
  SK: {
    progress_report: { scale: SCALES.skProgress, tones: ['strong', 'strong', 'steady', 'concern', 'unrated'] },
    report_card: { scale: SCALES.skCard, tones: ['strong', 'strong', 'steady', 'starting', 'concern', 'unrated'] },
  },
};

const startingRating = (grade: KindergartenGrade, docType: DocType): SkillRating => {
  const { scale, tones } = TONES[grade][docType];
  return {
    kind: 'levels',
    scaleId: 'letters',
    levels: scale.levels.map((l, i) => ({
      id: `l${i + 1}`,
      code: l.code,
      label: l.label,
      ...(l.description ? { description: l.description } : {}),
      tone: tones[i],
    })),
  };
};

/**
 * What a school starts with: letters on report cards for Grades 1 to 3 and
 * percentages for 4 to 8, on Ontario's letters. `online` is 'same' for a new
 * school; the schools from before the page existed were seeded with 'percent',
 * which is what their families saw.
 */
export function startingGrading(online: OnlineShow = 'same'): SchoolGrading {
  const grades: Record<string, GradeRule> = {};
  for (const g of GRADED) grades[g] = { report: Number(g) <= 3 ? 'letter' : 'percent', online, scaleId: 'letters' };
  const ontario = SCALE_PRESETS[0];
  return {
    version: 1,
    scales: [{ id: 'letters', name: 'Letters', bands: clone(ontario.bands) }],
    grades,
    below: { ...ontario.below },
    noMark: DEFAULT_MARK_RULES.noEvidence,
    decimals: 1,
    kindergarten: {
      JK: { progress_report: startingRating('JK', 'progress_report'), report_card: startingRating('JK', 'report_card') },
      SK: { progress_report: startingRating('SK', 'progress_report'), report_card: startingRating('SK', 'report_card') },
    },
  };
}

// ──────────────────────────────────────────────────────────────── marks ──

export const scaleOf = (g: SchoolGrading, scaleId: string): LetterScale => g.scales.find((s) => s.id === scaleId) ?? g.scales[0];

/** The rule of a grade with marks; null for JK, SK and Grades 9 to 12. */
export const ruleFor = (g: SchoolGrading, grade: unknown): GradeRule | null => g.grades[gradeKey(grade)] ?? null;

/** A percentage as the grade's letter. Grades with no rule of their own use the school's first scale. */
export function letterFor(pct: number, grade: unknown, g: SchoolGrading): string {
  if (g.below.enabled && pct < g.below.threshold) return g.below.text;
  return percentToLetter(pct, scaleOf(g, ruleFor(g, grade)?.scaleId ?? '').bands, g.below.text);
}

const trimmed = (pct: number) => `${Math.round(pct * 10) / 10}%`;

/** What a family sees online for a grade: percentages until the school says otherwise. */
export function onlineShow(grade: unknown, g: SchoolGrading | null | undefined): MarkShow {
  const rule = g ? ruleFor(g, grade) : null;
  if (!rule) return 'percent';
  return rule.online === 'same' ? rule.report : rule.online;
}

/** One mark as a family reads it on a page or in an email. A percentage always shows as the number. */
export function onlineMark(pct: number | null | undefined, grade: unknown, g: SchoolGrading | null | undefined, none = '—'): string {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) return none;
  const n = Number(pct);
  const show = onlineShow(grade, g);
  if (!g || show === 'percent') return trimmed(n);
  const letter = letterFor(n, grade, g);
  return show === 'letter' ? letter : `${letter} (${trimmed(n)})`;
}

/** The report engine's mark rules for a school. */
export function marksFor(g: SchoolGrading): MarkRules {
  const rules: MarkFormatRule[] = [];
  const main = g.scales[0];
  for (const grade of GRADED) {
    const r = ruleFor(g, grade);
    if (!r) continue;
    const key = `${r.report}:${r.report === 'percent' ? '' : r.scaleId}`;
    const open = rules.find((x) => x.id === key);
    if (open) {
      open.grades!.push(grade);
      continue;
    }
    const scale = scaleOf(g, r.scaleId);
    rules.push({
      id: key,
      grades: [grade],
      format: r.report,
      ...(r.report === 'letter' ? {} : { decimals: g.decimals }),
      ...(r.report !== 'percent' && scale.id !== main.id ? { letterBands: plainBands(scale) } : {}),
    });
  }
  return {
    rules,
    letterBands: plainBands(main),
    below: { ...g.below },
    noEvidence: g.noMark,
    notApplicable: DEFAULT_MARK_RULES.notApplicable,
  };
}

const plainBands = (s: LetterScale) => s.bands.map((b) => ({ min: b.min, label: b.label }));

/** One mark as the report card prints it. */
export const reportMark = (mark: MarkValue | undefined, grade: string, g: SchoolGrading): string => formatMark(mark, grade, marksFor(g));

export interface BandRange {
  id: string;
  label: string;
  from: number;
  to: number;
  description?: string;
}

/** Each letter with the whole percents it covers, highest first. A letter wholly under the pass mark covers nothing. */
export function bandRanges(scale: LetterScale, below: SchoolGrading['below']): BandRange[] {
  const sorted = [...scale.bands].sort((a, b) => b.min - a.min);
  return sorted.flatMap((b, i) => {
    const to = i === 0 ? 100 : sorted[i - 1].min - 1;
    const from = below.enabled ? Math.max(b.min, Math.ceil(below.threshold)) : b.min;
    return to < from ? [] : [{ id: b.id, label: b.label, from, to, ...(b.description ? { description: b.description } : {}) }];
  });
}

export const rangeText = (r: { from: number; to: number }) => (r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`);

/** The letters and pass mark every report printed before the page existed. */
export function isOntario(scale: LetterScale, below: SchoolGrading['below']): boolean {
  return below.enabled && below.threshold === 50 && below.text === 'R' && sameBands(scale.bands, ONTARIO_LETTER_BANDS);
}

const sameBands = (a: Array<{ min: number; label: string }>, b: Array<{ min: number; label: string }>) => {
  const sort = (x: typeof a) => [...x].sort((p, q) => q.min - p.min);
  const [x, y] = [sort(a), sort(b)];
  return x.length === y.length && x.every((v, i) => v.min === y[i].min && v.label === y[i].label);
};

/** Two sets of rules print every mark of every grade alike. */
export function sameMarks(a: MarkRules, b: MarkRules): boolean {
  const samples: MarkValue[] = ['I', null];
  for (let p = 0; p <= 200; p += 1) samples.push(p / 2);
  samples.push(49.96, 66.66, 87.25);
  return GRADED.every((g) => samples.every((v) => formatMark(v, g, a) === formatMark(v, g, b)));
}

// ─────────────────────────────────────────────────────── JK and SK ratings ──

const SCALE_IDS: Record<KindergartenGrade, Record<DocType, RatingScale>> = {
  JK: { progress_report: SCALES.jkProgress, report_card: SCALES.jkCard },
  SK: { progress_report: SCALES.skProgress, report_card: SCALES.skCard },
};

/** A JK or SK scale, which the Grading page fills in wherever a design uses it. */
export const isSchoolScale = (id: unknown): boolean => KINDERGARTEN.some((grade) => DOC_TYPES.some((d) => SCALE_IDS[grade][d].id === id));

export const isKindergartenGrade = (grade: unknown): grade is KindergartenGrade => KINDERGARTEN.includes(gradeKey(grade) as KindergartenGrade);

export const ratingOf = (g: SchoolGrading, grade: unknown, docType: DocType): SkillRating => g.kindergarten[gradeKey(grade) as KindergartenGrade][docType];

export interface RatingOption {
  value: string;
  label: string;
  tone: RatingTone;
  description?: string;
}

/** What a percentage says about a child, where a skill is rated with one. */
export const toneOfPercent = (pct: number): RatingTone => (pct >= 80 ? 'strong' : pct >= 70 ? 'steady' : pct >= 60 ? 'starting' : 'concern');

/** What a teacher can pick for a skill, best-known order; empty for percentages, which are typed. */
export function ratingOptions(g: SchoolGrading, grade: unknown, docType: DocType): RatingOption[] {
  const r = ratingOf(g, grade, docType);
  if (r.kind === 'percent') return [];
  if (r.kind === 'levels') return r.levels.map((l) => ({ value: l.code, label: l.label, tone: l.tone, ...(l.description ? { description: l.description } : {}) }));
  const ranges = bandRanges(scaleOf(g, r.scaleId), g.below).map((b) => ({
    value: b.label,
    label: `${rangeText(b)}%`,
    tone: toneOfPercent(b.from),
    ...(b.description ? { description: b.description } : {}),
  }));
  return g.below.enabled ? [...ranges, { value: g.below.text, label: `Below ${g.below.threshold}%`, tone: 'concern' }] : ranges;
}

const PERCENT = /^(100|\d{1,2})$/;

/** Is this what the school's teachers can give a skill? Blank always is. */
export function isRating(value: unknown, g: SchoolGrading, grade: unknown, docType: DocType): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  if (ratingOf(g, grade, docType).kind === 'percent') return PERCENT.test(value);
  return ratingOptions(g, grade, docType).some((o) => o.value === value);
}

/** A stored rating as it reads on a report: a typed 85 is "85%". */
export function ratingText(value: string | null | undefined, g: SchoolGrading, grade: unknown, docType: DocType): string {
  const v = String(value ?? '');
  return v && ratingOf(g, grade, docType).kind === 'percent' && PERCENT.test(v) ? `${v}%` : v;
}

export function ratingTone(value: string, g: SchoolGrading, grade: unknown, docType: DocType): RatingTone {
  if (ratingOf(g, grade, docType).kind === 'percent') return PERCENT.test(value) ? toneOfPercent(Number(value)) : 'unrated';
  return ratingOptions(g, grade, docType).find((o) => o.value === value)?.tone ?? 'unrated';
}

/** The report engine's scale for a JK/SK document: the id its blocks point at, with the school's levels (none for percentages). */
export function ratingScaleFor(g: SchoolGrading, grade: KindergartenGrade, docType: DocType): RatingScale {
  const base = SCALE_IDS[grade][docType];
  return {
    id: base.id,
    name: base.name,
    levels: ratingOptions(g, grade, docType).map((o) => ({ code: o.value, label: o.label, ...(o.description ? { description: o.description } : {}) })),
  };
}

// ───────────────────────────────────────────────────────────── templates ──

/** A design's own mark rules win only when it says so, or (saved before the page existed) when it prints something else than the old default. */
export const keepsOwnMarks = (marks: MarkRules): boolean => marks.own ?? !sameMarks(marks, DEFAULT_MARK_RULES);

/**
 * A school's own design with the school's grading put in: its marks, unless
 * the design keeps its own, and the JK/SK scales. A level's colours stay where
 * the design had given its code one.
 */
export function withGrading(doc: TemplateDoc, g: SchoolGrading): TemplateDoc {
  const school = KINDERGARTEN.flatMap((grade) => DOC_TYPES.map((d) => ratingScaleFor(g, grade, d)));
  // Grades 9 to 12 print a whole percentage whatever the school's letters are.
  return {
    ...doc,
    marks: keepsOwnMarks(doc.marks) ? doc.marks : marksFor(g),
    scales: (doc.scales ?? []).map((s) => {
      const own = school.find((x) => x.id === s.id);
      if (!own) return s;
      return {
        ...s,
        levels: own.levels.map((l) => {
          const was = s.levels.find((x) => same(x.code, l.code));
          return { ...l, ...(was?.color ? { color: was.color } : {}), ...(was?.textColor ? { textColor: was.textColor } : {}) };
        }),
      };
    }),
  };
}

/** True while reports print what the old fixed templates print, so those may stand in for the engine. */
export function printsLikeBefore(g: SchoolGrading): boolean {
  const before = startingGrading();
  return (
    sameMarks(marksFor(g), DEFAULT_MARK_RULES) &&
    g.noMark === before.noMark &&
    isOntario(g.scales[0], g.below) &&
    KINDERGARTEN.every((grade) =>
      DOC_TYPES.every((d) => JSON.stringify(ratingScaleFor(g, grade, d)) === JSON.stringify(ratingScaleFor(before, grade, d))),
    )
  );
}

// ────────────────────────────────────────────────────────────── checking ──

export interface GradingProblem {
  /** Where on the page: 'scale:<id>', 'grade:<n>', 'below', 'noMark', 'kindergarten:JK:report_card'. */
  at: string;
  message: string;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj) : []);
const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const SHOWS: MarkShow[] = ['percent', 'letter', 'both'];
const TONE_LIST: RatingTone[] = ['strong', 'steady', 'starting', 'concern', 'unrated'];
const ID = /^[A-Za-z0-9_-]{1,40}$/;

const firstRepeat = (values: string[]) => values.find((v, i) => values.findIndex((x) => same(x, v)) !== i);

/**
 * Read a grading someone sent: keeps only what the page knows, and says what
 * is wrong in words. No scale can be saved with a percentage that has no letter.
 */
export function checkGrading(input: unknown): { ok: true; value: SchoolGrading; problems: [] } | { ok: false; value: null; problems: GradingProblem[] } {
  const problems: GradingProblem[] = [];
  const say = (at: string, message: string) => void problems.push({ at, message });
  const raw = isObj(input) ? input : {};

  const rawBelow = isObj(raw.below) ? raw.below : {};
  const threshold = Number(rawBelow.threshold);
  const below = { enabled: rawBelow.enabled === true, threshold: Number.isFinite(threshold) ? threshold : 50, text: str(rawBelow.text) };
  if (below.enabled) {
    if (!Number.isInteger(below.threshold) || below.threshold < 1 || below.threshold > 100) say('below', 'The pass mark has to be a whole number from 1 to 100.');
    if (!below.text) say('below', 'Say what prints for a mark below the pass mark.');
    else if (below.text.length > LIMITS.letter) say('below', `Keep what prints below the pass mark to ${LIMITS.letter} characters.`);
  } else if (!below.text) below.text = 'R';

  const scales = list(raw.scales).map((s, i): LetterScale => {
    const id = ID.test(String(s.id)) ? String(s.id) : `scale${i + 1}`;
    const name = str(s.name) || 'Letters';
    const at = `scale:${id}`;
    const rows = list(s.bands).map((b, j): GradingBand => {
      const description = str(b.description).slice(0, LIMITS.description);
      return {
        id: ID.test(String(b.id)) ? String(b.id) : `b${j + 1}`,
        label: str(b.label),
        min: b.min === '' || b.min === null || b.min === undefined ? NaN : Number(b.min),
        ...(description ? { description } : {}),
      };
    });
    if (name.length > LIMITS.name) say(at, `Keep the name to ${LIMITS.name} characters.`);
    if (rows.length === 0) say(at, `${name} needs at least one letter.`);
    if (rows.length > LIMITS.bands) say(at, `${name} can have at most ${LIMITS.bands} letters.`);
    if (rows.some((b) => !b.label)) say(at, `Every row of ${name} needs a letter.`);
    const long = rows.find((b) => b.label.length > LIMITS.letter);
    if (long) say(at, `"${long.label}" is too long: keep a letter to ${LIMITS.letter} characters.`);
    const badMin = rows.find((b) => !Number.isInteger(b.min) || b.min < 0 || b.min > 100);
    if (badMin) say(at, `${badMin.label || 'A letter'} has to start at a whole number from 0 to 100.`);
    const twice = firstRepeat(rows.map((b) => b.label).filter(Boolean));
    if (twice) say(at, `${twice} is there twice.`);
    const sorted = [...rows].sort((a, b) => b.min - a.min);
    const clash = sorted.find((b, j) => j > 0 && b.min === sorted[j - 1].min);
    if (clash && !badMin) say(at, `Two letters start at ${clash.min}%.`);
    const lowest = sorted[sorted.length - 1];
    if (lowest && !badMin) {
      if (below.enabled ? lowest.min > below.threshold : lowest.min !== 0) {
        say(at, below.enabled
          ? `Marks from ${below.threshold}% to ${lowest.min - 1}% have no letter. Start ${lowest.label || 'the lowest letter'} at ${below.threshold}% or less.`
          : `Marks under ${lowest.min}% have no letter. Start ${lowest.label || 'the lowest letter'} at 0%, or add a letter for them.`);
      }
      if (below.enabled && rows.some((b) => same(b.label, below.text))) say(at, `${below.text} is both a letter and what prints below the pass mark.`);
    }
    return { id, name, bands: sorted };
  });
  if (scales.length === 0) say('scales', 'Keep at least one letter scale.');
  if (scales.length > LIMITS.scales) say('scales', `Keep to ${LIMITS.scales} letter scales.`);
  if (firstRepeat(scales.map((s) => s.id))) say('scales', 'Two letter scales share an id. Reload the page and try again.');
  const scaleTwice = firstRepeat(scales.map((s) => s.name));
  if (scaleTwice) say('scales', `Two letter scales are called ${scaleTwice}.`);
  const knownScale = (v: unknown) => (scales.some((s) => s.id === v) ? String(v) : scales[0]?.id ?? 'letters');

  const rawGrades = isObj(raw.grades) ? raw.grades : {};
  const grades: Record<string, GradeRule> = {};
  for (const grade of GRADED) {
    const r = isObj(rawGrades[grade]) ? (rawGrades[grade] as Raw) : {};
    if (!SHOWS.includes(r.report as MarkShow)) say(`grade:${grade}`, `Choose what Grade ${grade} report cards show.`);
    if (r.online !== 'same' && !SHOWS.includes(r.online as MarkShow)) say(`grade:${grade}`, `Choose what Grade ${grade} families see online.`);
    grades[grade] = { report: r.report as MarkShow, online: r.online as OnlineShow, scaleId: knownScale(r.scaleId) };
  }

  const rawK = isObj(raw.kindergarten) ? raw.kindergarten : {};
  const rating = (grade: KindergartenGrade, docType: DocType): SkillRating => {
    const at = `kindergarten:${grade}:${docType}`;
    const what = `${grade} ${docType === 'report_card' ? 'report card' : 'progress report'}`;
    const ofGrade = isObj(rawK[grade]) ? (rawK[grade] as Raw) : {};
    const r = isObj(ofGrade[docType]) ? (ofGrade[docType] as Raw) : {};
    const kind = r.kind as RatingKind;
    const levels = list(r.levels).map((l, i): SkillLevel => {
      const description = str(l.description).slice(0, LIMITS.description);
      return {
        id: ID.test(String(l.id)) ? String(l.id) : `l${i + 1}`,
        code: str(l.code),
        label: str(l.label),
        ...(description ? { description } : {}),
        tone: TONE_LIST.includes(l.tone as RatingTone) ? (l.tone as RatingTone) : 'steady',
      };
    });
    if (!['levels', 'letters', 'percent'].includes(kind)) say(at, `Choose how the ${what} is rated.`);
    if (kind === 'levels') {
      if (levels.length === 0) say(at, `The ${what} needs at least one rating.`);
      if (levels.length > LIMITS.levels) say(at, `The ${what} can have at most ${LIMITS.levels} ratings.`);
      if (levels.some((l) => !l.code)) say(at, `Every rating on the ${what} needs a code.`);
      const long = levels.find((l) => l.code.length > LIMITS.code || l.label.length > LIMITS.label);
      if (long) say(at, `"${long.code.slice(0, 30)}" is too long: keep a code to ${LIMITS.code} characters and its meaning to ${LIMITS.label}.`);
      const twice = firstRepeat(levels.map((l) => l.code).filter(Boolean));
      if (twice) say(at, `${twice} is on the ${what} twice.`);
      if (firstRepeat(levels.map((l) => l.id))) say(at, `Two ratings on the ${what} share an id. Reload the page and try again.`);
    }
    return { kind, scaleId: knownScale(r.scaleId), levels };
  };
  const kindergarten = {
    JK: { progress_report: rating('JK', 'progress_report'), report_card: rating('JK', 'report_card') },
    SK: { progress_report: rating('SK', 'progress_report'), report_card: rating('SK', 'report_card') },
  };

  const noMark = str(raw.noMark);
  if (!noMark) say('noMark', 'Say what prints when a student has no marks yet.');
  else if (noMark.length > LIMITS.letter) say('noMark', `Keep what prints for no marks to ${LIMITS.letter} characters.`);

  if (problems.length > 0) return { ok: false, value: null, problems };
  return {
    ok: true,
    problems: [],
    value: { version: 1, scales, grades, below, noMark, decimals: raw.decimals === 0 ? 0 : 1, kindergarten },
  };
}

/** A stored grading, or the starting one when there is none or it can't be read. */
export function readGrading(stored: unknown): SchoolGrading {
  const read = stored ? checkGrading(stored) : null;
  return read?.ok ? read.value : startingGrading();
}
