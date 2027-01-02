import { describe, expect, it } from 'vitest';
import { blockFlowables, type RenderCtx } from './blocks';
import { FIELD_CATALOG } from './catalog';
import { DEFAULT_TEMPLATES, defaultTemplate, defaultTemplateFor } from './defaults';
import { blankTemplate, createBlock, usesBlock } from './factory';
import { sampleReportData, type SampleKey } from './sample';
import { pageSizeOf, type CoursesBlock, type GraduationBlock, type ReportData } from './types';
import { validateTemplate } from './validate';

/** Report cards for Grades 9 to 12: courses by reporting period, and the diploma page. */

const PROVINCIAL = defaultTemplate('report-card-high-provincial')!;
const OWN = defaultTemplate('report-card-high')!;

const ctxFor = (data: ReportData): RenderCtx => ({
  doc: { ...blankTemplate('report_card'), blocks: [] },
  data,
  scope: { ...data, page: { number: 1, count: 1 } },
  mode: 'print',
  scales: new Map(),
  warnings: [],
  contentWidth: 900,
  image: () => null,
});
const card = (key: SampleKey) => sampleReportData(key, 'report_card');
const html = (block: CoursesBlock | GraduationBlock, data: ReportData) =>
  blockFlowables(block, ctxFor(data)).map((f) => ('html' in f ? f.html : f.kind === 'table' ? f.open + f.rows.map((r) => r.html).join('') + f.close : '')).join('');
const courses = (fields: Partial<CoursesBlock> = {}) => ({ ...(createBlock('courses') as CoursesBlock), ...fields });
const graduation = () => createBlock('graduation') as GraduationBlock;

describe('the two designs', () => {
  it('are valid, made for Grades 9 to 12, and the provincial one lies on its side', () => {
    for (const t of [PROVINCIAL, OWN]) {
      expect(validateTemplate(t).errors).toEqual([]);
      expect(usesBlock(t, 'courses') && usesBlock(t, 'graduation')).toBe(true);
    }
    expect(pageSizeOf(PROVINCIAL.page).width).toBeGreaterThan(pageSizeOf(PROVINCIAL.page).height);
    expect(pageSizeOf(OWN.page).width).toBeLessThan(pageSizeOf(OWN.page).height);
  });

  it('the provincial one is only for a school that grants credits, and no other grade changes', () => {
    for (const g of ['9', '10', '11', '12']) {
      expect(defaultTemplateFor('report_card', g, 'neutral', true)?.key).toBe('report-card-high-provincial');
      expect(defaultTemplateFor('report_card', g, 'neutral')?.key).toBe('report-card-high');
      expect(defaultTemplateFor('progress_report', g, 'neutral', true)).toBeFalsy();
    }
    for (const t of DEFAULT_TEMPLATES.filter((d) => !d.key.startsWith('report-card-high'))) {
      expect(t.grades.some((g) => Number(g) > 8)).toBe(false);
      expect(usesBlock(defaultTemplate(t.key)!, 'courses')).toBe(false);
    }
  });

  it('say nothing that is the Ministry’s own: no form number, copyright line or trillium', () => {
    expect(JSON.stringify(PROVINCIAL)).not.toMatch(/83-04|King.s Printer|Queen.s Printer|ontario\.ca/i);
  });
});

describe('courses', () => {
  it('prints each report of a course, with the ones to come left blank', () => {
    const data = card('9');
    const first = data.courses![0];
    const out = html(courses({ layout: 'grid', upcoming: true }), data);
    expect(out).toContain(first.title);
    expect(out).toContain(first.code);
    for (const r of first.reports) expect(out).toContain(`>${r.label}</td>`);
    const now = html(courses({ layout: 'grid', upcoming: false }), data);
    expect(now.match(/<tr/g)!.length).toBeLessThan(out.match(/<tr/g)!.length + 1);
  });

  it('keeps the rows of a course on one page', () => {
    const [flow] = blockFlowables(courses({ layout: 'grid', upcoming: true }), ctxFor(card('9')));
    if (flow.kind !== 'table') throw new Error('expected a table');
    const perCourse = card('9').courses!.map((c) => c.reports.length);
    expect(flow.rows.map((r) => r.keepWithNext)).toEqual(perCourse.flatMap((n) => Array.from({ length: n }, (_, i) => i < n - 1)));
  });

  it('a withdrawal prints W beside its mark, and a mark of 0 is printed', () => {
    const data = card('11');
    const gone = data.courses![0];
    Object.assign(gone, { withdrawn: true, reports: gone.reports.map((r) => (r.current ? { ...r, mark: 41, credit: 'W' } : r)) });
    data.courses![1].reports = data.courses![1].reports.map((r) => (r.current ? { ...r, mark: 0, credit: 0 } : r));
    const out = html(courses({ layout: 'grid' }), { ...data, courses: data.courses!.slice(0, 2) });
    expect(out).toMatch(/<strong>41<\/strong>.*?>W<\/td>/);
    expect(out).toMatch(/<strong>0<\/strong>.*?>0<\/td>/);
  });

  it('leaves credits out at a school that can’t grant them', () => {
    const data = card('11');
    const without = { ...data, reporting: { ...data.reporting!, credits: false } };
    for (const layout of ['grid', 'cards'] as const) {
      expect(html(courses({ layout }), data)).toContain('Credit');
      expect(html(courses({ layout }), without)).not.toContain('Credit');
    }
  });

  it('draws what teachers typed as text, never as markup', () => {
    const data = card('9');
    Object.assign(data.courses![0], { title: '<img src=x>', comment: 'Fine <script>alert(1)</script>', teacher: 'A & B' });
    for (const layout of ['grid', 'cards'] as const) {
      const out = html(courses({ layout }), data);
      expect(out).not.toMatch(/<img|<script/);
      expect(out).toContain('A &amp; B');
    }
  });

  it('prints nothing for a student without courses', () => {
    for (const block of [courses(), graduation()]) expect(blockFlowables(block, ctxFor(card('4')))).toEqual([]);
  });
});

describe('the diploma page', () => {
  it('is on a final report only', () => {
    expect(card('11').graduation).toBeTruthy();
    expect(card('9').graduation ?? null).toBeNull();
  });

  it('says what is needed, earned now and earned so far, and ticks what is done or doesn’t apply', () => {
    const data = card('11');
    data.graduation!.rows = [
      { key: 'total', label: 'Total', bold: true, needed: '30', earned: '4', toDate: '19' },
      { key: 'online', label: 'Online', needed: '', earned: '', toDate: '', notApplicable: true },
      { key: 'literacy', label: 'Literacy', needed: '', earned: '', toDate: '', done: true },
    ];
    const out = html(graduation(), data);
    expect(out).toMatch(/Total.*30.*4.*19/);
    expect(out).toMatch(/Online.*N\/A.*✕/);
    expect(out).toMatch(/Completed.*✕/);
  });
});

describe('the designer', () => {
  it('offers the fields of Grades 9 to 12 apart from the others', () => {
    expect(FIELD_CATALOG.filter((f) => f.highSchool).map((f) => f.path)).toEqual(expect.arrayContaining(['reporting.term', 'graduation.rules']));
  });
});
