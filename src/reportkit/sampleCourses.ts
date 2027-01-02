import type { CourseReport, CourseRow, CourseSkillKey, GraduationRow, ReportData } from './types';

/** The made-up Grade 9–12 courses behind the sample students (see sample.ts). Fictional names only. */

type Reports = Array<{ label: string; period: string; final?: boolean }>;
const SEMESTER: Reports = [{ label: 'First', period: 'Semester 1 Midterm' }, { label: 'Final', period: 'Semester 1 Final', final: true }];
const YEAR: Reports = [{ label: '1st', period: 'Semester 1 Midterm' }, { label: '2nd', period: 'Semester 1 Final' }, { label: 'Final', period: 'Semester 2 Final', final: true }];

const COURSES: Record<'9' | '11', Array<[code: string, title: string, teacher: string, credit: number, reports: Reports]>> = {
  '9': [
    ['ENL1W', 'English', 'Ms. Layla Saleh', 1, SEMESTER],
    ['MTH1W', 'Mathematics', 'Mr. Karim Aziz', 1, SEMESTER],
    ['CGC1W', 'Exploring Canadian Geography', 'Ms. Huda Nasser', 1, SEMESTER],
    ['PPL1O', 'Healthy Active Living Education', 'Mr. Tariq Rahman', 1, YEAR],
  ],
  '11': [
    ['ENG3U', 'English', 'Ms. Layla Saleh', 1, SEMESTER],
    ['MCR3U', 'Functions', 'Mr. Karim Aziz', 1, SEMESTER],
    ['SBI3U', 'Biology', 'Ms. Dalal Youssef', 1, SEMESTER],
    ['BAF3M', 'Financial Accounting Fundamentals', 'Mr. Tariq Rahman', 1, SEMESTER],
    ['HSP3U', 'Introduction to Anthropology, Psychology, and Sociology', 'Ms. Huda Nasser', 1, YEAR],
  ],
};
const MARKS = [84, 76, 91, 68, 88, 73];
const MEDIANS = [77, 74, 79, 71, 78, 75];
const LETTERS = ['E', 'G', 'G', 'S', 'E', 'G', 'N'];
const SKILL_KEYS: CourseSkillKey[] = ['responsibility', 'organization', 'independentWork', 'collaboration', 'initiative', 'selfRegulation'];

const COMMENTS = [
  (n: string) => `${n} reads closely and supports ideas with well-chosen evidence. To improve, ${n} is encouraged to plan longer pieces before drafting them.`,
  (n: string) => `${n} solves multi-step problems with confidence and explains the steps clearly. Regular review of earlier units will help before the exam.`,
  (n: string) => `${n} asks thoughtful questions and contributes to every lab. The next step is to write conclusions that refer back to the data.`,
];
const LONG = (n: string) => ` ${n} has grown in confidence this semester, takes an active part in discussions and helps classmates who need support. ${n} should keep a weekly study plan, hand in drafts early enough to use the feedback, and ask for help as soon as something is unclear.`;

/** `upTo`: how many of a course's reports are in. */
export function sampleCourses(first: string, grade: '9' | '11', upTo: 1 | 2, long = false): CourseRow[] {
  const list = long ? [...COURSES['11'], ...COURSES['9']] : COURSES[grade];
  return list.map(([code, title, teacher, credit, reports], i) => ({
    id: `c${i}`,
    code,
    title,
    teacher,
    grade: code[3] === '1' ? '9' : '11',
    esl: false,
    iep: i === 1,
    withdrawn: false,
    comment: COMMENTS[i % COMMENTS.length](first) + (long ? LONG(first) : ''),
    reports: reports.map((r, k): CourseReport => {
      const reported = k < upTo;
      const mark = Math.min(100, MARKS[i % MARKS.length] + k * 2);
      return {
        id: `c${i}r${k}`,
        label: r.label,
        period: r.period,
        current: k === upTo - 1,
        final: !!r.final,
        reported,
        mark: reported ? mark : null,
        median: reported ? MEDIANS[i % MEDIANS.length] : null,
        credit: reported && r.final ? credit : null,
        skills: reported ? Object.fromEntries(SKILL_KEYS.map((s, n) => [s, LETTERS[(i + k + n) % LETTERS.length]])) : {},
        missed: reported ? (i * 2 + k) % 5 : null,
        total: reported ? 38 * (k + 1) : null,
        late: reported ? i % 3 : null,
      };
    }),
  }));
}

const row = (key: string, label: string, needed: string, earned: string, toDate: string, more: Partial<GraduationRow> = {}): GraduationRow => ({ key, label, needed, earned, toDate, ...more });
export const SAMPLE_GRADUATION: NonNullable<ReportData['graduation']> = {
  rules: 'Started Grade 9 in September 2024 or later',
  rows: [
    row('compulsory', 'Compulsory Credits', '17', '3', '14', { bold: true }),
    row('english', 'English (1 credit per grade)', '4', '1', '3'),
    row('math', 'Mathematics (Grade 9, Grade 10, and 1 credit in Grade 11 or 12)', '3', '1', '3'),
    row('science', 'Science', '2', '', '2'),
    row('tech', 'Technological education (1 credit in Grade 9 or 10)', '1', '', ''),
    row('history', 'Canadian history (Grade 10)', '1', '', '1'),
    row('geography', 'Canadian geography (Grade 9)', '1', '', '1'),
    row('arts', 'The arts', '1', '', '1'),
    row('health_pe', 'Health and physical education', '1', '', '1'),
    row('french', 'French as a second language', '1', '', '1'),
    row('civics', 'Civics and citizenship', '0.5', '', '0.5'),
    row('careers', 'Career studies', '0.5', '', '0.5'),
    row('stem', 'STEM-related course group', '1', '1', '1', { note: 'Business studies, computer studies, cooperative education, mathematics, science or technological education' }),
    row('optional', 'Optional Credits', '13', '1', '5', { bold: true }),
    row('total', 'Total Credits Required for Graduation', '30', '4', '19', { bold: true }),
    row('hours', 'Community Involvement', '40 hours', '6', '27.5', { bold: true }),
    row('online', 'Online Learning Graduation Requirement', '2', '', '1', { bold: true, notApplicable: false }),
    row('literacy', 'Ontario Secondary School Literacy Graduation Requirement', '', '', '', { bold: true, done: true }),
    row('financial_literacy', 'Ontario Financial Literacy Graduation Requirement', '', '', '', { bold: true, done: false, notApplicable: false }),
  ],
};
