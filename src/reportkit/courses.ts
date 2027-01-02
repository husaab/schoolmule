/**
 * The two Grades 9–12 blocks: a student's courses with their mark in every
 * reporting period, and what they have toward the diploma. The marks arrive
 * locked and already worked out (ReportData.courses and .graduation); this
 * only draws them.
 */
import { dataHtml, tableOpen, type Flowable, type RenderCtx, type TableRow } from './blocks';
import { barCss, num, px, safeColor, tableCss } from './style';
import { COURSE_SKILLS, type CoursePart, type CourseReport, type CourseRow, type CoursesBlock, type GraduationBlock, type GraduationRow } from './types';
import { escapeHtml } from './util';

const GREY = '#e6e7e9';
const shown = (v: number | string | null | undefined): string => (v === null || v === undefined ? '' : String(v));

const box = (ticked: boolean): string =>
  `&nbsp;<span style="display:inline-block;width:10px;height:10px;border:1px solid currentColor;vertical-align:-1px;text-align:center;font-size:9px;line-height:9px;font-weight:700">${ticked ? '✕' : ''}</span>`;

/** The marks of one report, or blanks while it isn't in. */
function values(r: CourseReport, course: CourseRow) {
  const on = r.reported;
  return {
    mark: on ? shown(r.mark) : '',
    median: on ? shown(r.median) : '',
    credit: on || course.withdrawn ? shown(r.credit) : '',
    skill: (key: (typeof COURSE_SKILLS)[number]['key']) => (on ? (r.skills[key] ?? '') : ''),
    classes: on && r.total ? `${shown(r.missed ?? 0)} / ${r.total}` : '',
    late: on && r.total ? shown(r.late ?? 0) : '',
  };
}

/** The reports a course shows: all it gets this year, or only those up to this one. */
const reportsShown = (block: CoursesBlock, course: CourseRow): CourseReport[] => {
  const upTo = course.reports.findIndex((r) => r.current);
  const list = block.upcoming || upTo < 0 ? course.reports : course.reports.slice(0, upTo + 1);
  return list.length > 0 ? list : [{ id: 'none', label: '', period: '', current: true, final: false, reported: false, mark: null, median: null, credit: null, skills: {}, missed: null, total: null, late: null }];
};

// ─────────────────────────────────────────────────────── one big table ──

function grid(block: CoursesBlock, courses: CourseRow[], has: (p: CoursePart) => boolean, ctx: RenderCtx): Flowable {
  const head = barCss({ align: 'center', ...block.headerBar }, GREY, ctx.doc.theme);
  const th = (label: string, span = '') => `<th class="rk-c" ${span} style="${head}">${label}</th>`;
  const up = (label: string, span = '') => `<th class="rk-vertical" ${span} style="${head};font-weight:400"><span>${escapeHtml(label)}</span></th>`;
  const both = 'rowspan="2"';
  const top = [
    th('Courses', both),
    up('Reporting Period', both),
    up('Percentage Mark', both),
    has('median') ? up('Course Median', both) : '',
    has('credit') ? up('Credit Earned', both) : '',
    has('skills') ? th('<span style="font-weight:400">Learning Skills and Work Habits</span>', 'colspan="6"') : '',
    has('comment')
      ? th(`${escapeHtml(block.commentLabel ?? 'Comments')}${block.commentNote ? `<div style="font-weight:400;margin-top:4px">${escapeHtml(block.commentNote)}</div>` : ''}`, both)
      : '',
    has('attendance') ? th('<span style="font-weight:400">Attendance</span>', 'colspan="2"') : '',
  ].join('');
  const second = [has('skills') ? COURSE_SKILLS.map((s) => up(s.label)).join('') : '', has('attendance') ? up('Classes Missed / Total') + up('Times Late') : ''].join('');
  // The second row is what the turned words stand in: room for the longest of them.
  const headHtml = `<thead><tr>${top}</tr><tr style="height:${has('skills') || has('attendance') ? 108 : 0}px">${second}</tr></thead>`;

  const narrow = 2.6;
  const widths = [has('comment') ? 20 : 40, 4, narrow + 0.6, ...(has('median') ? [narrow + 0.2] : []), ...(has('credit') ? [narrow + 0.2] : []), ...(has('skills') ? COURSE_SKILLS.map(() => narrow) : []), ...(has('comment') ? [0] : []), ...(has('attendance') ? [5.4, narrow + 0.2] : [])];
  if (has('comment')) widths[widths.indexOf(0)] = Math.max(20, 100 - widths.reduce((a, b) => a + b, 0));

  const reportFill = safeColor(block.reportBackground, GREY);
  const rowHeight = num(block.rowHeight, 32, 0, 200);
  const rows: TableRow[] = courses.flatMap((course) => {
    const reports = reportsShown(block, course);
    const span = `rowspan="${reports.length}"`;
    const line = (label: string, value: string) => `<div style="margin-bottom:2px">${label}: <strong>${escapeHtml(value)}</strong></div>`;
    const about = [
      line('Course Title', course.title),
      course.code ? line('Course Code', course.code) : '',
      has('teacher') ? line('Teacher', course.teacher) : '',
      has('flags') ? `<div style="display:flex;gap:16px;margin-top:3px;white-space:nowrap"><span>ESL/ELD${box(course.esl)}</span><span>IEP${box(course.iep)}</span></div>` : '',
    ].join('');
    return reports.map((r, i) => {
      const v = values(r, course);
      const c = (text: string, strong = false) => `<td class="rk-c" style="padding-left:1px;padding-right:1px">${strong ? `<strong>${escapeHtml(text)}</strong>` : escapeHtml(text)}</td>`;
      const comment = course.comment ? dataHtml(course.comment) : escapeHtml(block.emptyCommentText ?? '');
      return {
        html: `<tr style="height:${rowHeight}px">${i === 0 ? `<td ${span} style="vertical-align:top">${about}</td>` : ''}<td class="rk-c" style="background:${reportFill};padding-left:1px;padding-right:1px">${escapeHtml(r.label)}</td>${c(v.mark, true)}${has('median') ? c(v.median) : ''}${has('credit') ? c(v.credit) : ''}${has('skills') ? COURSE_SKILLS.map((s) => c(v.skill(s.key))).join('') : ''}${
          has('comment') && i === 0 ? `<td ${span} style="vertical-align:top">${comment}</td>` : ''
        }${has('attendance') ? c(v.classes) + c(v.late) : ''}</tr>`,
        // A course is never split over two pages.
        keepWithNext: i < reports.length - 1,
      };
    });
  });
  return {
    kind: 'table',
    block,
    open: `${tableOpen('', tableCss(block, ctx.doc.theme), widths)}${headHtml}<tbody>`,
    head: headHtml,
    rows,
    close: '</tbody></table>',
    breakBefore: !!block.breakBefore,
    keepTogether: !!block.keepTogether,
  };
}

// ───────────────────────────────────────────────────── a card per course ──

function card(block: CoursesBlock, course: CourseRow, has: (p: CoursePart) => boolean, ctx: RenderCtx): string {
  const theme = ctx.doc.theme;
  const headBar = barCss(block.headerBar, theme.accent || '#2c5aa0', theme);
  const flags = has('flags') ? [course.esl ? 'ESL/ELD' : '', course.iep ? 'IEP' : ''].filter(Boolean).join(', ') : '';
  const side = [course.code, has('teacher') ? course.teacher : '', flags].filter(Boolean).map(escapeHtml).join(' · ');
  const small = 'font-size:.84em;line-height:1.2';
  const th = (label: string) => `<th class="rk-c" style="${small}">${escapeHtml(label)}</th>`;
  const fill = safeColor(block.reportBackground);
  const head = `<tr><th style="${small};padding-left:10px">Report</th>${th('Mark')}${has('median') ? th('Class median') : ''}${has('credit') ? th('Credit') : ''}${has('attendance') ? th('Classes missed') + th('Times late') : ''}</tr>`;
  const reports = reportsShown(block, course);
  const rows = reports
    .map((r) => {
      const v = values(r, course);
      const bg = fill && r.current ? ` style="background:${fill}"` : '';
      const c = (text: string) => `<td class="rk-c"${bg}>${escapeHtml(text)}</td>`;
      const mark = v.mark && /^\d/.test(v.mark) ? `${v.mark}%` : v.mark;
      return `<tr style="height:${num(block.rowHeight, 26, 0, 200)}px"><td style="padding-left:10px${fill && r.current ? `;background:${fill}` : ''}">${escapeHtml(r.period || r.label)}</td><td class="rk-c"${bg}><strong style="font-size:${r.current ? '1.15em' : '1em'}">${escapeHtml(mark)}</strong></td>${
        has('median') ? c(v.median ? `${v.median}%` : '') : ''
      }${has('credit') ? c(v.credit) : ''}${has('attendance') ? c(v.classes.replace('/', 'of')) + c(v.late) : ''}</tr>`;
    })
    .join('');
  const widths = [34, 13, ...(has('median') ? [13] : []), ...(has('credit') ? [13] : []), ...(has('attendance') ? [14, 13] : [])];
  const table = `${tableOpen('', 'width:100%', widths)}<thead>${head}</thead><tbody>${rows}</tbody></table>`;
  // This report's learning skills in a strip of their own: six columns beside
  // the marks would leave no room for their names.
  const now = reports.find((r) => r.current);
  const skills =
    has('skills') && now && COURSE_SKILLS.some((s) => now.skills[s.key])
      ? `${tableOpen('', 'width:100%;margin-top:-1px', COURSE_SKILLS.map(() => 1))}<tbody><tr>${COURSE_SKILLS.map((s) => `<td class="rk-c" style="padding-left:2px;padding-right:2px"><div style="font-size:.8em;line-height:1.25">${escapeHtml(s.label)}</div><strong>${escapeHtml(values(now, course).skill(s.key))}</strong></td>`).join('')}</tr></tbody></table>`
      : '';
  const comment =
    has('comment') && (course.comment || block.emptyCommentText)
      ? `<div class="rk-card-body"><div class="rk-card-label">${escapeHtml(block.commentLabel ?? 'Teacher Comments')}</div>${course.comment ? dataHtml(course.comment) : `<em>${escapeHtml(block.emptyCommentText)}</em>`}</div>`
      : '';
  return `<div class="rk-card" style="${tableCss(block, theme)}"><div class="rk-card-head" style="${headBar};display:flex;justify-content:space-between;align-items:baseline;gap:12px"><span>${escapeHtml(course.title)}</span><span style="font-size:.8em;font-weight:400;text-align:right">${side}</span></div>${table}${skills}${comment}</div>`;
}

export function coursesFlowables(block: CoursesBlock, ctx: RenderCtx): Flowable[] {
  const courses = ctx.data.courses ?? [];
  if (courses.length === 0) {
    if (block.hideWhenEmpty || ctx.mode === 'print') return [];
    return [{ kind: 'atomic', block, html: '<div class="rk-placeholder" style="height:60px">Courses, for a student in Grades 9 to 12</div>', breakBefore: !!block.breakBefore }];
  }
  const hidden = new Set(block.hide ?? []);
  // Credits mean nothing at a school that can't grant them.
  const has = (p: CoursePart) => !hidden.has(p) && (p !== 'credit' || !!ctx.data.reporting?.credits);
  if (block.layout === 'grid') return [grid(block, courses, has, ctx)];
  const gap = px(block.cardGap, 14, 0, 200);
  return courses.map((course, i) => ({
    kind: 'atomic',
    block,
    html: `<div style="margin-bottom:${i < courses.length - 1 ? gap : 0}">${card(block, course, has, ctx)}</div>`,
    breakBefore: i === 0 && !!block.breakBefore,
  }));
}

// ──────────────────────────────────────────────────────────── the diploma ──

export function graduationTable(block: GraduationBlock, ctx: RenderCtx): Flowable | null {
  const rows = ctx.data.graduation?.rows ?? [];
  if (rows.length === 0 && (block.hideWhenEmpty || ctx.mode === 'print')) return null;
  const labels = { requirement: 'Diploma Requirements', needed: 'Total Required', earned: 'Earned This Report', toDate: 'Earned to Date', ...(block.labels ?? {}) };
  const bar = barCss(block.headerBar, '#d2d3d5', ctx.doc.theme);
  const th = (label: string, cls = 'rk-c') => `<th class="${cls}" style="${bar};text-align:${cls ? 'center' : 'left'}">${escapeHtml(label)}</th>`;
  const head = `<thead><tr>${th(labels.requirement, '')}${th(labels.needed)}${th(labels.earned)}${th(labels.toDate)}</tr></thead>`;
  const row = (r: GraduationRow): TableRow => {
    const strong = (v: string) => (r.bold ? `<strong>${escapeHtml(v)}</strong>` : escapeHtml(v));
    const na = r.notApplicable === undefined ? '' : ` <span style="margin-left:12px;white-space:nowrap">N/A${box(r.notApplicable)}</span>`;
    const label = `<td>${strong(r.label)}${na}${r.note ? `<span class="rk-caption">${escapeHtml(r.note)}</span>` : ''}</td>`;
    const c = (v: string) => `<td class="rk-c">${strong(v)}</td>`;
    const counts = r.done === undefined ? c(r.earned) + c(r.toDate) : `<td colspan="2" class="rk-c">Completed${box(r.done)}</td>`;
    return { html: `<tr>${label}${c(r.needed)}${counts}</tr>`, keepWithNext: false };
  };
  const height = num(block.schoolUse, 0, 0, 400);
  return {
    kind: 'table',
    block,
    open: `${tableOpen('', tableCss(block, ctx.doc.theme), [58, 14, 14, 14])}${head}<tbody>`,
    head,
    rows: [...rows.map(row), ...(height ? [{ html: `<tr style="height:${height}px"><td colspan="4" style="vertical-align:top"><strong>For School Use</strong></td></tr>`, keepWithNext: false }] : [])],
    close: '</tbody></table>',
    breakBefore: !!block.breakBefore,
    keepTogether: !!block.keepTogether,
  };
}
