import type { DocType, ReportWording, TemplateDoc } from '../types';
import { jkProgressTemplate } from './jkProgress';
import { skProgressTemplate } from './kindergartenProgress';
import { kindergartenReportCardTemplate } from './kindergartenReportCard';
import { progressStandardTemplate } from './progressStandard';
import { reportCardStandardTemplate } from './reportCardStandard';

const GRADES_1_TO_8 = ['1', '2', '3', '4', '5', '6', '7', '8'];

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
  build: () => TemplateDoc;
}

export const DEFAULT_TEMPLATES: DefaultTemplateDef[] = [
  {
    key: 'progress-jk',
    name: 'JK progress report',
    description: 'Junior Kindergarten (A4): the banner, student grid and D/B/I/N key, each skill section in its own colour with its icon, then the Teacher’s Comments, signatures, date and stamp.',
    docType: 'progress_report',
    grades: ['JK'],
    build: () => jkProgressTemplate(),
  },
  {
    key: 'progress-sk',
    name: 'SK progress report',
    description: 'Senior Kindergarten (Letter): the student grid with the E/G/S/NI/NA key, learning skills by subject, then the Strengths/Next Steps rows and signatures.',
    docType: 'progress_report',
    grades: ['SK'],
    build: () => skProgressTemplate(),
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
    build: () => reportCardStandardTemplate('standard'),
  },
  // Same grades as the standard card but listed after it, so it is never the
  // automatic default: it prints only for an explicit assignment.
  {
    key: 'report-card-t1t2final',
    name: 'Report card — First, Second and Final Term',
    description: 'Grades 1–8 final card: each subject shows First, Second and Final Term marks with each term’s work habits and behaviour.',
    docType: 'report_card',
    grades: GRADES_1_TO_8,
    build: () => reportCardStandardTemplate('t1t2final'),
  },
  {
    key: 'report-card-jk',
    name: 'JK report card',
    description: 'Junior Kindergarten: learning goals by domain for Term 1 and Term 2 with comments, then the Learning Skills page and signatures.',
    docType: 'report_card',
    grades: ['JK'],
    build: () => kindergartenReportCardTemplate('JK'),
  },
  {
    key: 'report-card-sk',
    name: 'SK report card',
    description: 'Senior Kindergarten: the E/P/DV/EM/NI rating scale, standards by subject for Term 1 and Term 2, strengths and next steps, and signatures.',
    docType: 'report_card',
    grades: ['SK'],
    build: () => kindergartenReportCardTemplate('SK'),
  },
];

/** The built-in a grade prints with when the school has assigned none: the first that fits its wording. */
export function defaultTemplateFor(docType: DocType, grade: string, wording: ReportWording): DefaultTemplateDef | null {
  return DEFAULT_TEMPLATES.find((d) => d.docType === docType && d.grades.includes(grade) && (!d.wording || d.wording === wording)) ?? null;
}

export function defaultTemplate(key: string): TemplateDoc | null {
  return DEFAULT_TEMPLATES.find((d) => d.key === key)?.build() ?? null;
}
