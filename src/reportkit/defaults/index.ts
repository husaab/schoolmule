import type { SchoolGrading } from '../grading';
import type { DocType, ReportWording, TemplateDoc } from '../types';
import { provincialCardTemplate, schoolCardTemplate } from './highSchool';
import { jkProgressTemplate } from './jkProgress';
import { skProgressTemplate } from './kindergartenProgress';
import { kindergartenReportCardTemplate } from './kindergartenReportCard';
import { progressStandardTemplate } from './progressStandard';
import { reportCardStandardTemplate } from './reportCardStandard';

const GRADES_1_TO_8 = ['1', '2', '3', '4', '5', '6', '7', '8'];
const GRADES_9_TO_12 = ['9', '10', '11', '12'];

/**
 * SchoolMule's built-in templates. A school starts on these; "Customize"
 * copies one into the school's own editable template. `key` is stable —
 * stored on materialised versions and assignments.
 */
export interface DefaultTemplateDef {
  key: string;
  name: string;
  description: string;
  docType: DocType;
  /** Grades this default prints for when nothing else is assigned. */
  grades: string[];
  /** Offered to, and printed by itself for, only the schools with this wording; left out = every school. */
  wording?: ReportWording;
  /** Prints only at a school that grants Ontario credits. */
  needsCredits?: true;
  /**
   * The design with a school's grading in it (its marks, JK and SK ratings,
   * keys and letter chart); left out = the grading a school starts with.
   * `grade`: the grade that prints, where grades have letters of their own.
   */
  build: (grading?: SchoolGrading, grade?: string) => TemplateDoc;
}

export const DEFAULT_TEMPLATES: DefaultTemplateDef[] = [
  {
    key: 'progress-jk',
    name: 'JK progress report',
    description: 'Junior Kindergarten (A4): the banner, student grid and D/B/I/N key, each skill section in its own colour with its icon, then the Teacher’s Comments, signatures, date and stamp.',
    docType: 'progress_report',
    grades: ['JK'],
    build: (g) => jkProgressTemplate(g),
  },
  {
    key: 'progress-sk',
    name: 'SK progress report',
    description: 'Senior Kindergarten (Letter): the student grid with the E/G/S/NI/NA key, learning skills by subject, then the Strengths/Next Steps rows and signatures.',
    docType: 'progress_report',
    grades: ['SK'],
    build: (g) => skProgressTemplate(g),
  },
  {
    key: 'progress-standard-neutral',
    name: 'Progress report',
    description: 'Grades 1–8: work habits and behaviour per subject as coloured tiles, curriculum expectations and teacher comments.',
    docType: 'progress_report',
    grades: GRADES_1_TO_8,
    wording: 'neutral',
    build: () => progressStandardTemplate('neutral'),
  },
  {
    key: 'progress-standard',
    name: 'Progress report',
    description: 'Grades 1–8: work habits and behaviour per subject as coloured tiles, Islamic conduct in the legend, core standards and teacher comments.',
    docType: 'progress_report',
    grades: GRADES_1_TO_8,
    wording: 'islamic',
    build: () => progressStandardTemplate('islamic'),
  },
  {
    key: 'report-card-standard',
    name: 'Report card',
    description: 'Grades 1–8: the work habits key and Ontario achievement chart, then each subject’s mark, work habits, behaviour and comments, two subjects per page.',
    docType: 'report_card',
    grades: GRADES_1_TO_8,
    build: (g, grade) => reportCardStandardTemplate('standard', g, grade),
  },
  // Same grades as the standard card but listed after it, so it is never the
  // automatic default: it prints only for an explicit assignment.
  {
    key: 'report-card-t1t2final',
    name: 'Report card — First, Second and Final Term',
    description: 'Grades 1–8 final card: each subject shows First, Second and Final Term marks with each term’s work habits and behaviour.',
    docType: 'report_card',
    grades: GRADES_1_TO_8,
    build: (g, grade) => reportCardStandardTemplate('t1t2final', g, grade),
  },
  {
    key: 'report-card-jk',
    name: 'JK report card',
    description: 'Junior Kindergarten: learning goals by domain for Term 1 and Term 2 with comments, then the Learning Skills page and signatures.',
    docType: 'report_card',
    grades: ['JK'],
    build: (g) => kindergartenReportCardTemplate('JK', g),
  },
  {
    key: 'report-card-sk',
    name: 'SK report card',
    description: 'Senior Kindergarten: the E/P/DV/EM/NI rating scale, standards by subject for Term 1 and Term 2, strengths and next steps, and signatures.',
    docType: 'report_card',
    grades: ['SK'],
    build: (g) => kindergartenReportCardTemplate('SK', g),
  },
  // Grades 9–12 print a report card per reporting period. A school that grants
  // credits gets the provincial layout first, any other its own.
  {
    key: 'report-card-high-provincial',
    name: 'High school report card, provincial layout',
    description: 'Grades 9–12, landscape: laid out like the Ministry’s form, with every course’s mark, median, credit, learning skills, comment and attendance, and the diploma page on a final report.',
    docType: 'report_card',
    grades: GRADES_9_TO_12,
    needsCredits: true,
    build: () => provincialCardTemplate(),
  },
  {
    key: 'report-card-high',
    name: 'High school report card',
    description: 'Grades 9–12: your logo and school name, then a card for each course with its marks, learning skills and comment.',
    docType: 'report_card',
    grades: GRADES_9_TO_12,
    build: () => schoolCardTemplate(),
  },
];

/** The built-in a grade prints with when the school has assigned none: the first that fits its wording (and, for Grades 9–12, its credits). */
export function defaultTemplateFor(docType: DocType, grade: string, wording: ReportWording, credits = false): DefaultTemplateDef | null {
  return DEFAULT_TEMPLATES.find((d) => d.docType === docType && d.grades.includes(grade) && (!d.wording || d.wording === wording) && (!d.needsCredits || credits)) ?? null;
}

export function defaultTemplate(key: string, grading?: SchoolGrading, grade?: string): TemplateDoc | null {
  return DEFAULT_TEMPLATES.find((d) => d.key === key)?.build(grading, grade) ?? null;
}
