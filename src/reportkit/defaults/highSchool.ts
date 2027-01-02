import type { BlockElement, CanvasBlock, CoursesBlock, ColumnsBlock, GraduationBlock, SignaturesBlock, TableBlock, TableCellDef, TemplateDoc, TextBlock, TextStyle } from '../types';
import { HONOUR, MARGIN, WIDTH, honourPageTop, honourSubjectBar, honourTitleBand } from './honourRoll';
import { block, cell, cornerLogo, id, rect, resetIds, template, text, zone } from './kit';

/**
 * The two Grades 9–12 report cards. Both print the same record: one is laid
 * out like the Ministry's Provincial Report Card (forms 83-0470E and
 * 83-0472E, 2026/09), the other in the school's own look.
 */

const SIDE = 34;
const WIDE = 1056 - 2 * SIDE;
const FINAL_REPORT = { field: 'graduation', op: 'notEmpty' } as const;

const LEARNING_SKILLS: Array<[string, string]> = [
  ['Responsibility', 'Meets commitments, hands work in on time and manages their own behaviour.'],
  ['Organization', 'Plans the steps of a task, sets priorities and uses time and resources well.'],
  ['Independent Work', 'Works without reminders, follows instructions and checks their own progress.'],
  ['Collaboration', 'Does a fair share in a group, respects other views and helps settle disagreements.'],
  ['Initiative', 'Starts things, is curious, and meets new tasks with a positive attitude.'],
  ['Self-Regulation', 'Sets goals, asks for help when it is needed and keeps going when work is hard.'],
];
const MARKS: Array<[string, string]> = [
  ['80–100', 'Level 4: above the provincial standard'],
  ['70–79', 'Level 3: at the provincial standard'],
  ['60–69', 'Level 2: below the provincial standard, but approaching it'],
  ['50–59', 'Level 1: below the provincial standard, and a pass'],
  ['Below 50', 'Not a pass: no credit is earned'],
  ['I', 'Not enough evidence for a mark (Grade 9 and 10 courses only)'],
  ['W', 'The student withdrew from the course'],
];
const TERMS: Array<[string, string]> = [
  ['Course Median', 'Half of the students in the course have a higher mark and half a lower one.'],
  ['ESL/ELD', 'The course’s expectations were modified to support English language learning.'],
  ['IEP', 'The student has an Individual Education Plan for this course.'],
];

/** What the letters, marks and boxes mean, side by side: the last page of both cards. */
function guide(look: { bar: string; ink: string; line: string; size: number }): ColumnsBlock {
  const head = (t: string, colSpan = 2): TableCellDef => cell(t, { colSpan, background: look.bar, style: { fontWeight: 700, color: look.ink } });
  const base = { borderColor: look.line, borderWidth: 1, cellPadding: 5, fontSize: look.size, lineHeight: 1.35, verticalAlign: 'top' as const };
  const pair = ([a, b]: [string, string]) => ({ cells: [cell(a, { style: { fontWeight: 700 } }), cell(b)] });
  return block<ColumnsBlock>({
    type: 'columns',
    name: 'What the marks mean',
    gap: 16,
    marginTop: 14,
    keepTogether: true,
    columns: [
      {
        width: 50,
        blocks: [
          block<TableBlock>({
            type: 'table',
            name: 'Learning skills',
            columns: [30, 70],
            ...base,
            rows: [{ cells: [head('Learning Skills and Work Habits')] }, { cells: [cell('E – Excellent, G – Good, S – Satisfactory, N – Needs Improvement', { colSpan: 2 })] }, ...LEARNING_SKILLS.map(pair)],
          }),
        ],
      },
      {
        width: 50,
        blocks: [block<TableBlock>({ type: 'table', name: 'Marks', columns: [26, 74], ...base, rows: [{ cells: [head('Percentage Marks')] }, ...MARKS.map(pair), ...TERMS.map(pair)] })],
      },
    ],
  });
}

/**
 * Laid out like the Provincial Report Card, Grades 9–12. The principal signs it
 * by hand: the Ministry doesn't accept a printed or stamped signature on it.
 */
export function provincialCardTemplate(): TemplateDoc {
  resetIds();
  const small: TextStyle = { fontSize: 11, lineHeight: 1.3 };
  const title = (x: number, size: number) => text(x, 22, 520, 34, 'Provincial Report Card, Grades 9–12', { fontSize: size, fontWeight: 700, lineHeight: 1.2 }, { name: 'Title' });
  // Built once per header: every item in a template has an id of its own.
  const period = () => block<TableBlock>({
    type: 'table',
    name: 'Reporting period',
    columns: [26, 46, 28],
    borderWidth: 1,
    cellPadding: 3,
    fontSize: 11,
    rows: [{ cells: [['Semester', '{{reporting.term}}'], ['Reporting Period', '{{reporting.period}}'], ['Date', '{{meta.reportDate|medium}}']].map(([label, value]) => cell(value, { label, labelStyle: { fontSize: 9.5 }, style: { fontWeight: 700 } })) }],
  });
  const periodBox = (): BlockElement => ({ id: id('p'), name: 'Reporting period', type: 'block', x: 1056 - SIDE - 400, y: 20, w: 400, h: 42, block: period() });

  const field = (label: string, value: string, extra: Partial<TableCellDef> = {}): TableCellDef => cell(value, { label, labelStyle: { fontSize: 9.5 }, style: { fontWeight: 600 }, ...extra });
  const grid = { borderWidth: 1, cellPadding: 3, cellPaddingX: 7, fontSize: 11.5, lineHeight: 1.25, verticalAlign: 'top' as const };
  const student = block<TableBlock>({
    type: 'table',
    name: 'Student',
    columns: [36, 15, 8, 18, 23],
    ...grid,
    marginBottom: 6,
    rows: [{ cells: [field('STUDENT', '{{student.name}}', { style: { fontWeight: 700, fontSize: 13 } }), field('OEN', '{{student.oen}}'), field('Grade', '{{student.grade}}'), field('Homeroom', '{{student.homeroomTeacher}}'), field('Principal', '{{school.principal}}')] }],
  });
  const school = block<TableBlock>({
    type: 'table',
    name: 'School',
    columns: [26, 34, 13, 13, 14],
    ...grid,
    marginBottom: 8,
    rows: [{ cells: [field('SCHOOL', '{{school.name}}', { style: { fontWeight: 700 } }), field('Address', '{{school.address}}'), field('Telephone', '{{school.phone}}'), field('Board', '{{school.board}}'), field('Website', '{{school.website}}')] }],
  });
  const courses = block<CoursesBlock>({
    type: 'courses',
    name: 'Courses',
    layout: 'grid',
    upcoming: true,
    commentLabel: 'Comments',
    commentNote: 'Strengths/Next Steps for Improvement',
    headerBar: { background: '#e6e7e9', fontSize: 11 },
    reportBackground: '#e6e7e9',
    rowHeight: 34,
    borderWidth: 1,
    outerBorderWidth: 1.5,
    cellPadding: 4,
    fontSize: 10.5,
    lineHeight: 1.25,
  });
  const graduation = block<GraduationBlock>({
    type: 'graduation',
    name: 'Completion of requirements for graduation',
    headerBar: { background: '#d2d3d5', fontSize: 12 },
    borderWidth: 1,
    outerBorderWidth: 1.5,
    cellPadding: 3.2,
    fontSize: 11,
    lineHeight: 1.25,
    schoolUse: 44,
    showWhen: FINAL_REPORT,
    hideWhenEmpty: true,
  });
  const sign = (showWhen: TextBlock['showWhen']) => block<CanvasBlock>({
    type: 'canvas',
    name: 'Principal’s signature',
    height: 46,
    marginTop: 8,
    showWhen,
    elements: [
      text(0, 26, 130, 18, '**Principal’s Signature**', small),
      rect(132, 42, 380, 1, '#000000', { name: 'Signature line' }),
      text(560, 26, 40, 18, '**Date**', small),
      rect(600, 42, 200, 1, '#000000', { name: 'Date line' }),
    ],
  });

  return template({
    docType: 'report_card',
    size: 'letter',
    orientation: 'landscape',
    margin: { left: SIDE, right: SIDE, top: 0, bottom: 0 },
    theme: { fontFamily: 'Open Sans', fontSize: 11.5, color: '#000000', borderColor: '#000000', accent: '#000000' },
    scales: [],
    firstHeader: zone(76, [title(SIDE, 23), periodBox()]),
    header: zone(84, [
      title(SIDE, 17),
      text(SIDE, 46, 560, 20, '**{{student.name}}**[[ · OEN {{student.oen}}]] · Grade {{student.grade}}[[ · Homeroom {{student.homeroomTeacher}}]]', small, { name: 'Student' }),
      periodBox(),
    ]),
    footer: zone(40, [
      text(SIDE, 6, 800, 30, 'Keep this copy for your records. The original, or an exact copy, is in the student’s Ontario Student Record (OSR).', { fontSize: 9, lineHeight: 1.3 }, { name: 'Note' }),
      text(1056 - SIDE - 160, 6, 160, 18, 'Page {{page.number}} of {{page.count}}', { fontSize: 9.5, align: 'right' }, { name: 'Page number' }),
    ]),
    blocks: [
      student,
      school,
      courses,
      sign({ field: 'graduation', op: 'empty' }),
      block<TextBlock>({ type: 'text', name: 'Graduation heading', breakBefore: true, keepWithNext: true, showWhen: FINAL_REPORT, marginBottom: 6, text: '**Completion of Requirements for Graduation**\n{{graduation.rules}}', style: { fontSize: 13, lineHeight: 1.3 } }),
      graduation,
      sign(FINAL_REPORT),
      guide({ bar: '#58595b', ink: '#ffffff', line: '#000000', size: 10.5 }),
    ],
  });
}

/** The same record in the look of the grades 1–8 card (see honourRoll.ts). */
export function schoolCardTemplate(): TemplateDoc {
  resetIds();
  const label = (t: string): TableCellDef => cell(t, { style: { fontWeight: 600, color: HONOUR.NAVY } });
  const student = block<TableBlock>({
    type: 'table',
    name: 'Student information',
    columns: [110, 268, 120, 160],
    rules: 'rows',
    borderWidth: 1,
    outerBorderWidth: 1,
    borderColor: HONOUR.GOLD_SOFT,
    cellPadding: 6,
    fontSize: 13.33,
    lineHeight: 1.35,
    marginBottom: 20,
    rows: [
      { cells: [label('Student:'), cell('{{student.name}}', { style: { fontFamily: HONOUR.HEADING_FONT, fontSize: 14, fontWeight: 700, color: HONOUR.NAVY } }), label('Grade:'), cell('{{student.grade}}')] },
      { showWhen: { field: 'student.oen', op: 'notEmpty' }, cells: [label('OEN:'), cell('{{student.oen}}'), label('Homeroom:'), cell('{{student.homeroomTeacher}}')] },
      { showWhen: { field: 'student.oen', op: 'empty' }, cells: [label('Homeroom:'), cell('{{student.homeroomTeacher}}', { colSpan: 3 })] },
      { cells: [label('Report:'), cell('{{reporting.period}}'), label('Date:'), cell('{{meta.reportDate|long}}')] },
    ],
  });
  const courses = block<CoursesBlock>({
    type: 'courses',
    name: 'Courses',
    layout: 'cards',
    commentLabel: 'Teacher Comments',
    headerBar: honourSubjectBar(14),
    reportBackground: HONOUR.GOLD_TINT,
    borderColor: HONOUR.GOLD_SOFT,
    borderWidth: 1,
    cellPadding: 5,
    fontSize: 12.5,
    lineHeight: 1.4,
    color: HONOUR.INK,
    cardGap: 18,
  });
  const heading = block<TextBlock>({ type: 'text', name: 'Diploma heading', showWhen: FINAL_REPORT, keepWithNext: true, breakBefore: true, marginBottom: 8, text: 'Progress Toward the Diploma', style: { fontFamily: HONOUR.HEADING_FONT, fontSize: 16, fontWeight: 700, color: HONOUR.NAVY } });
  const graduation = block<GraduationBlock>({
    type: 'graduation',
    name: 'Progress toward the diploma',
    labels: { requirement: 'Requirement', needed: 'Needed', earned: 'This report', toDate: 'To date' },
    headerBar: { background: HONOUR.GOLD_TINT, color: HONOUR.NAVY, fontSize: 12.5, fontWeight: 700 },
    borderColor: HONOUR.GOLD_SOFT,
    borderWidth: 1,
    cellPadding: 5,
    fontSize: 12.5,
    lineHeight: 1.35,
    color: HONOUR.INK,
    showWhen: FINAL_REPORT,
    hideWhenEmpty: true,
  });
  return template({
    docType: 'report_card',
    size: 'letter',
    margin: { left: 79, right: 79, top: 0, bottom: 0 },
    theme: { fontFamily: HONOUR.TEXT_FONT, fontSize: 13.33, color: HONOUR.INK, borderColor: HONOUR.GOLD_SOFT, accent: HONOUR.NAVY },
    scales: [],
    firstHeader: shiftZone(
      zone(238, [
        cornerLogo(794, 190, 64),
        text(MARGIN, 112, WIDTH, 34, '{{school.name}}', { fontFamily: HONOUR.HEADING_FONT, fontSize: 24, fontWeight: 700, uppercase: true, letterSpacing: 2, color: HONOUR.NAVY, align: 'center', lineHeight: 1.3 }, { name: 'School name', overflow: 'shrink' }),
        text(MARGIN, 147, WIDTH, 16, '{{school.address}}[[ | {{school.phone}}]][[ | {{school.email}}]]', { fontSize: 11, color: HONOUR.GREY, align: 'center', lineHeight: 1.4 }, { name: 'Contact line' }),
        ...honourTitleBand(172, 33, 'REPORT CARD {{meta.schoolYear}}'),
      ]),
    ),
    header: shiftZone(honourPageTop()),
    footer: zone(52, [
      text(79, 12, 440, 18, '{{student.name}} · {{reporting.period}}', { fontSize: 10.5, color: HONOUR.GREY }, { name: 'Student' }),
      text(816 - 79 - 160, 12, 160, 18, 'Page {{page.number}} of {{page.count}}', { fontSize: 10.5, color: HONOUR.GREY, align: 'right' }, { name: 'Page number' }),
    ]),
    blocks: [
      student,
      courses,
      heading,
      graduation,
      block<SignaturesBlock>({
        type: 'signatures',
        name: 'Signature and stamp',
        marginTop: 26,
        showWhen: { op: 'or', conditions: [{ field: 'assets.principalSignature', op: 'notEmpty' }, { field: 'assets.stamp', op: 'notEmpty' }] },
        slots: [
          { label: "Principal's Signature", image: { kind: 'asset', asset: 'principalSignature' } },
          { label: 'School Stamp', image: { kind: 'asset', asset: 'stamp' } },
        ],
        imageHeight: 55,
        lineWidth: 150,
        style: { fontSize: 12, color: HONOUR.GREY, lineHeight: 1.4 },
      }),
      guide({ bar: HONOUR.GOLD_TINT, ink: HONOUR.NAVY, line: HONOUR.GOLD_SOFT, size: 11 }),
    ],
  });
}

/** The Honour Roll pieces are placed for A4, 22 px narrower than Letter: move them to the middle, and the logo to the edge. */
function shiftZone(z: ReturnType<typeof zone>): ReturnType<typeof zone> {
  return { ...z, elements: z.elements.map((e) => ({ ...e, x: e.x + (e.type === 'image' ? 22 : 11) })) };
}
