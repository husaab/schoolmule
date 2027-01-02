import type { ExtraFieldDef } from './types';

/**
 * Every value a template can print ({{path}}) or test in a show/hide rule,
 * with the words an admin sees. `kind` drives the rule builder's operators.
 */
export type FieldKind = 'text' | 'number' | 'grade' | 'date' | 'list';

export interface CatalogField {
  path: string;
  label: string;
  group: 'Student' | 'School' | 'Report' | 'Page' | 'Lists' | 'Extra fields';
  kind: FieldKind;
  /** Usable as {{path}} in text. */
  printable: boolean;
  /** Usable in a show/hide rule. */
  testable: boolean;
  /** Empty for everyone below Grade 9, so offered only to a school with Grades 9 to 12. */
  highSchool?: true;
}

export const FIELD_CATALOG: CatalogField[] = [
  { path: 'student.name', label: 'Student name', group: 'Student', kind: 'text', printable: true, testable: false },
  { path: 'student.firstName', label: 'First name', group: 'Student', kind: 'text', printable: true, testable: false },
  { path: 'student.lastName', label: 'Last name', group: 'Student', kind: 'text', printable: true, testable: false },
  { path: 'student.grade', label: 'Grade', group: 'Student', kind: 'grade', printable: true, testable: true },
  { path: 'student.gradeLabel', label: 'Grade (in words)', group: 'Student', kind: 'text', printable: true, testable: false },
  { path: 'student.gradeNumber', label: 'Grade number (JK −1, SK 0)', group: 'Student', kind: 'number', printable: false, testable: true },
  { path: 'student.oen', label: 'OEN', group: 'Student', kind: 'text', printable: true, testable: true },
  { path: 'student.homeroomTeacher', label: 'Homeroom teacher', group: 'Student', kind: 'text', printable: true, testable: true },
  { path: 'student.teacherAssistant', label: 'Teacher assistant', group: 'Student', kind: 'text', printable: true, testable: true },
  { path: 'student.daysAbsent', label: 'Days absent', group: 'Student', kind: 'number', printable: true, testable: true },
  { path: 'school.name', label: 'School name', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.address', label: 'Address', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.phone', label: 'Phone', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.email', label: 'Email', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.website', label: 'Website', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.principal', label: 'Principal', group: 'School', kind: 'text', printable: true, testable: false },
  { path: 'school.board', label: 'Board', group: 'School', kind: 'text', printable: true, testable: false },
  // Images: only tested ("print this row when the school has a stamp").
  { path: 'assets.logo', label: 'School logo (uploaded)', group: 'School', kind: 'text', printable: false, testable: true },
  { path: 'assets.principalSignature', label: "Principal's signature (uploaded)", group: 'School', kind: 'text', printable: false, testable: true },
  { path: 'assets.stamp', label: 'School stamp (uploaded)', group: 'School', kind: 'text', printable: false, testable: true },
  { path: 'assets.teacherSignature', label: "Teacher's signature (saved)", group: 'Student', kind: 'text', printable: false, testable: true },
  { path: 'assets.teacherAssistantSignature', label: "Teacher assistant's signature (saved)", group: 'Student', kind: 'text', printable: false, testable: true },
  { path: 'meta.term', label: 'Term', group: 'Report', kind: 'text', printable: true, testable: true },
  { path: 'meta.termNumber', label: 'Term number', group: 'Report', kind: 'number', printable: true, testable: true },
  { path: 'meta.termLabel', label: 'Term in words (FIRST TERM)', group: 'Report', kind: 'text', printable: true, testable: false },
  { path: 'meta.schoolYear', label: 'School year', group: 'Report', kind: 'text', printable: true, testable: true },
  { path: 'meta.reportDate', label: 'Report date', group: 'Report', kind: 'date', printable: true, testable: false },
  { path: 'meta.generatedDate', label: 'Date generated', group: 'Report', kind: 'date', printable: true, testable: false },
  // The kindergarten progress reports' comment rows by position (JK: academic
  // achievement, socio-emotional development; SK: the nine Strengths/Next Steps rows).
  { path: 'comments.0.label', label: 'Comment row 1: heading', group: 'Report', kind: 'text', printable: true, testable: false },
  { path: 'comments.0.text', label: 'Comment row 1: comment', group: 'Report', kind: 'text', printable: true, testable: true },
  { path: 'comments.1.label', label: 'Comment row 2: heading', group: 'Report', kind: 'text', printable: true, testable: false },
  { path: 'comments.1.text', label: 'Comment row 2: comment', group: 'Report', kind: 'text', printable: true, testable: true },
  { path: 'reporting.term', label: 'Semester or term (Grades 9–12)', group: 'Report', kind: 'text', printable: true, testable: true, highSchool: true },
  { path: 'graduation.rules', label: 'Diploma rules the student is under (Grades 9–12, final reports)', group: 'Report', kind: 'text', printable: true, testable: true, highSchool: true },
  { path: 'page.number', label: 'Page number (header & footer)', group: 'Page', kind: 'number', printable: true, testable: false },
  { path: 'page.count', label: 'Page count (header & footer)', group: 'Page', kind: 'number', printable: true, testable: false },
  { path: 'subjects', label: 'Number of subjects', group: 'Lists', kind: 'list', printable: false, testable: true },
  { path: 'skills', label: 'Number of skill groups', group: 'Lists', kind: 'list', printable: false, testable: true },
  { path: 'comments', label: 'Number of comment rows', group: 'Lists', kind: 'list', printable: false, testable: true },
  { path: 'courses', label: 'Number of courses (Grades 9–12)', group: 'Lists', kind: 'list', printable: false, testable: true, highSchool: true },
  { path: 'learningSkills', label: 'Number of learning skills', group: 'Lists', kind: 'list', printable: false, testable: true },
];

/** The catalog plus the template's own extra fields. */
export function catalogFor(fields: ExtraFieldDef[] = []): CatalogField[] {
  return [
    ...FIELD_CATALOG,
    ...fields.map((f) => ({
      path: `extra.${f.key}`,
      label: f.label || f.key,
      group: 'Extra fields' as const,
      kind: (f.type === 'checkbox' ? 'text' : f.type === 'date' ? 'date' : 'text') as FieldKind,
      printable: true,
      testable: true,
    })),
  ];
}

export function fieldLabel(path: string, fields: ExtraFieldDef[] = []): string {
  return catalogFor(fields).find((f) => f.path === path)?.label ?? path;
}
