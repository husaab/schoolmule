// src/lib/schoolUtils.ts

import { ALL_GRADES, gradeRank, gradesUpTo } from '@/lib/grades';

export const schoolDisplayNames: Record<string, string> = {
  PLAYGROUND:             'Playground School',
  ALHAADIACADEMY:         'Al Haadi Academy',
  JCC:                    'Jaffari Community Centre',
  ALZAHRAINSTITUTE:       'Al-Zahra Institute',
  PETERBOROUGHMONTESSORI: 'Peterborough Montessori',
  BLISSCARMANPS:          'Bliss Carman Public School',
  GREENHILLISLAMICSCHOOL: 'Greenhill Islamic School',
  // A school created in Observe → Schools needs no entry: its name comes with
  // the session (user.schoolName) and the signup directory.
};

/**
 * Static public path to each school's logo (served from /public).
 * Used for app chrome (header lockup) where we want a synchronous, no-flicker
 * asset — distinct from the dynamic Supabase-bucket assets used on report cards.
 */
export const schoolLogos: Record<string, string> = {
  ALHAADIACADEMY:         '/schools/alhaadiacademy/AlHaadiAcademyLogo.avif',
  JCC:                    '/schools/jcc/JaffariCommunityCentreLogo.webp',
  ALZAHRAINSTITUTE:       '/schools/alzahrainstitute/AlZahraInstituteLogo.webp',
  PETERBOROUGHMONTESSORI: '/schools/peterboroughmontessori/PeterboroughMontessoriLogo.webp',
  // Wordmark is landscape; the square mark (bird + sun) reads better at avatar size.
  BLISSCARMANPS:          '/schools/blisscarmanps/BlissCarmanMark.webp',
  GREENHILLISLAMICSCHOOL: '/schools/greenhillislamicschool/GreenhillIslamicSchoolLogo.webp',
  // A logo uploaded in Observe → Schools needs no entry (resolveSchoolLogo).
};

/**
 * The emblem alone, cut from the logo above, for small places where the
 * school's name is written beside it (the sidebar, the phone's top bar): the
 * words inside a whole logo can't be read there and leave the emblem tiny.
 */
export const schoolMarks: Record<string, string> = {
  ALHAADIACADEMY:         '/schools/alhaadiacademy/AlHaadiAcademyMark.webp',
  JCC:                    '/schools/jcc/JaffariCommunityCentreMark.webp',
  ALZAHRAINSTITUTE:       '/schools/alzahrainstitute/AlZahraInstituteMark.webp',
  PETERBOROUGHMONTESSORI: '/schools/peterboroughmontessori/PeterboroughMontessoriMark.webp',
  BLISSCARMANPS:          '/schools/blisscarmanps/BlissCarmanMark.webp',
  GREENHILLISLAMICSCHOOL: '/schools/greenhillislamicschool/GreenhillIslamicSchoolMark.webp',
};

/**
 * Get the static public path to a school's logo, or null if none is configured.
 */
export function getSchoolLogo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return schoolLogos[raw] ?? null;
}

/**
 * The logo to show for a school: the one uploaded in Observe → Schools (an
 * absolute URL from the session or the signup directory) wins, then the
 * built-in file above, else null (the caller shows the school's initial).
 */
export function resolveSchoolLogo(code: string | null | undefined, uploadedUrl?: string | null): string | null {
  return uploadedUrl || getSchoolLogo(code);
}

/** The emblem for a small place beside the school's name; a school without one shows its logo. */
export function resolveSchoolMark(code: string | null | undefined, uploadedUrl?: string | null): string | null {
  return uploadedUrl || (code ? schoolMarks[code] : undefined) || getSchoolLogo(code);
}

/**
 * Convert a School enum value into its user-friendly display name.
 * Falls back to capitalizing and spacing the raw enum if no mapping exists.
 */
export function getSchoolName(raw: string): string {
  if (schoolDisplayNames[raw]) {
    return schoolDisplayNames[raw];
  }
  // fallback: e.g. "MY_SCHOOL_ENUM" → "My School Enum"
  return raw
    .toLowerCase()
    .split(/[_\s]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * The signed-in person's school by name: the schools table's name from the
 * session (a school made in Observe → Schools has no entry above), else the
 * built-in name.
 */
export function userSchoolName(user: { school?: string | null; schoolName?: string | null }): string | null {
  return user.schoolName?.trim() || (user.school ? getSchoolName(user.school) : null);
}

/**
 * A school as presented in the public signup directory. The list comes from
 * the public `GET /public/schools` (Observe → Schools decides who is on it and
 * in what order); `logoUrl` is an uploaded logo, absent for built-in ones.
 */
export interface SignupSchool {
  schoolCode: string;
  name: string;
  logoUrl?: string | null;
  /** Its highest grade where it has a high school; null or absent is JK to 8. */
  topGrade?: string | null;
}

/**
 * The signup directory as it stood when this build was made: shown until the
 * live list arrives, and instead of it when the server can't be reached.
 * Test/demo tenants (e.g. PLAYGROUND) are intentionally excluded.
 */
export const SIGNUP_SCHOOLS: SignupSchool[] = [
  { schoolCode: 'ALHAADIACADEMY',         name: 'Al Haadi Academy' },
  { schoolCode: 'GREENHILLISLAMICSCHOOL', name: 'Greenhill Islamic School' },
  { schoolCode: 'JCC',                    name: 'Jaffari Community Centre (JCC)' },
  { schoolCode: 'ALZAHRAINSTITUTE',       name: 'Al-Zahra Institute' },
  { schoolCode: 'PETERBOROUGHMONTESSORI', name: 'Peterborough Montessori' },
  { schoolCode: 'BLISSCARMANPS',          name: 'Bliss Carman Public School' },
];

/**
 * URL-friendly slug for a school, used in deep-linkable signup routes
 * (e.g. "ALHAADIACADEMY" → "alhaadiacademy"). Mirrors the /public/schools/<code>/
 * asset-folder convention.
 */
export function getSchoolSlug(code: string): string {
  return code.toLowerCase();
}

/**
 * Reverse-resolve a signup slug back to its school by matching against each
 * school's computed slug. Robust against codes containing separators, unlike a
 * naive toUpperCase(). Returns null when no school matches.
 */
export function findSignupSchoolBySlug(slug: string, schools: SignupSchool[] = SIGNUP_SCHOOLS): SignupSchool | null {
  const target = slug.toLowerCase();
  return schools.find(s => getSchoolSlug(s.schoolCode) === target) ?? null;
}

/**
 * The live directory (GET /public/schools) as SignupSchools. JCC keeps the
 * short form families know it by; every other name is the school's own.
 */
const DIRECTORY_LABELS: Record<string, string> = { JCC: 'Jaffari Community Centre (JCC)' };
export function signupSchoolsFrom(rows: { code: string; name: string; logoUrl: string | null; topGrade?: string | null }[]): SignupSchool[] {
  return rows.map(r => ({ schoolCode: r.code, name: DIRECTORY_LABELS[r.code] ?? r.name, logoUrl: r.logoUrl, topGrade: r.topGrade ?? null }));
}

/**
 * The schools a search on /signup shows: the directory's that match, then
 * those the server found that are not in it (a school made on /start isn't).
 * With nothing typed, the directory as it is.
 */
export function searchSignupSchools(directory: SignupSchool[], query: string, found: SignupSchool[]): SignupSchool[] {
  const q = query.trim().toLowerCase();
  if (!q) return directory;
  const matches = (s: SignupSchool) => (s.name || getSchoolName(s.schoolCode)).toLowerCase().includes(q);
  const listed = new Set(directory.map(s => s.schoolCode));
  return [...directory, ...found.filter(s => !listed.has(s.schoolCode))].filter(matches);
}

// Grade types and utilities
export type GradeValue = 'JK' | 'SK' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface GradeOption {
  value: GradeValue;
  label: string;
  numericValue?: number;
}

/** Every grade there is. A picker shows only the school's own: useSchoolGrades(). */
export const GRADE_OPTIONS: GradeOption[] = ALL_GRADES.map((g) => ({
  value: (/^\d/.test(g) ? Number(g) : g) as GradeValue,
  label: g,
  numericValue: gradeRank(g) as number,
}));

/**
 * The grades of a school whose highest is `topGrade`; without one, JK to 8.
 */
export function getGradeOptions(topGrade: string | null = null): GradeOption[] {
  const grades: readonly string[] = gradesUpTo(topGrade);
  return GRADE_OPTIONS.filter((o) => grades.includes(o.label));
}

/**
 * Convert a grade value to its display label
 */
export function getGradeLabel(grade: GradeValue | number | null | undefined): string {
  if (grade === null || grade === undefined) return '';
  
  const option = GRADE_OPTIONS.find(opt => opt.value === grade);
  return option ? option.label : String(grade);
}

/**
 * Check if a grade is JK or SK (Junior/Senior Kindergarten)
 */
export function isJKSK(grade: GradeValue | string | number | null | undefined): boolean {
  return grade === 'JK' || grade === 'SK';
}

/**
 * Check if a grade is specifically JK (Junior Kindergarten)
 */
export function isJK(grade: GradeValue | string | number | null | undefined): boolean {
  return grade === 'JK';
}

/**
 * Check if a grade is specifically SK (Senior Kindergarten)
 */
export function isSK(grade: GradeValue | string | number | null | undefined): boolean {
  return grade === 'SK';
}

/**
 * Get the full display name for a grade.
 * JK → "Junior Kindergarten", SK → "Senior Kindergarten", 1 → "Grade 1", etc.
 * Use this instead of `Grade ${label}` to handle JK/SK properly.
 */
export function getGradeDisplayName(grade: GradeValue | string | number | null | undefined): string {
  if (grade === null || grade === undefined) return '';
  if (grade === 'JK') return 'Junior Kindergarten';
  if (grade === 'SK') return 'Senior Kindergarten';
  return `Grade ${grade}`;
}

/**
 * Convert a grade value to its numeric equivalent for sorting/comparison
 */
export function getGradeNumericValue(grade: GradeValue | number | string | null | undefined): number {
  if (grade === null || grade === undefined) return -999;
  
  // First try exact match
  let option = GRADE_OPTIONS.find(opt => opt.value === grade);
  
  // If no exact match and it's a string, try converting to number and matching again
  if (!option && typeof grade === 'string') {
    const numericGrade = parseInt(grade, 10);
    if (!isNaN(numericGrade)) {
      option = GRADE_OPTIONS.find(opt => opt.value === numericGrade);
    }
  }
  
  return option ? option.numericValue! : typeof grade === 'number' ? grade : -999;
}