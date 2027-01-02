import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES, defaultTemplate } from './defaults';
import { SCALE_PRESETS, startingGrading } from './grading';
import type { SchoolGrading } from './grading';
import { sampleReportData } from './sample';
import { validateTemplate } from './validate';

/** The built-in designs with a school's own grading in them (Admin Panel → Grading). */
const edit = (fn: (g: SchoolGrading) => void): SchoolGrading => {
  const g = startingGrading();
  fn(g);
  return g;
};
const json = (key: string, g?: SchoolGrading, grade?: string) => JSON.stringify(defaultTemplate(key, g, grade));
const names = (key: string, g?: SchoolGrading) => defaultTemplate(key, g)!.blocks.map((b) => b.name);

describe('built-in designs', () => {
  it('are the same with the starting grading as with none, whatever families see online', () => {
    for (const d of DEFAULT_TEMPLATES) {
      const plain = JSON.stringify(d.build());
      expect(JSON.stringify(d.build(startingGrading())), d.key).toBe(plain);
      expect(JSON.stringify(d.build(startingGrading('percent'), '5')), d.key).toBe(plain);
    }
  });

  it('stay valid with letters and with percentages for JK and SK', () => {
    for (const kind of ['letters', 'percent'] as const) {
      const g = edit((x) => {
        for (const grade of ['JK', 'SK'] as const) for (const doc of ['progress_report', 'report_card'] as const) x.kindergarten[grade][doc].kind = kind;
      });
      for (const d of DEFAULT_TEMPLATES) expect(validateTemplate(d.build(g)), `${d.key} ${kind}`).toEqual({ ok: true, errors: [] });
    }
  });
});

describe('the JK and SK keys', () => {
  const own = edit((g) => {
    g.kindergarten.JK.progress_report.levels = [
      { id: 'a', code: 'Yes', label: 'Does it alone', description: 'Every time.', tone: 'strong' },
      { id: 'b', code: 'Soon', label: '', tone: 'starting' },
    ];
    g.kindergarten.JK.report_card.levels[0].label = 'Starting out';
    g.kindergarten.SK.report_card.levels = [{ id: 'a', code: '★', label: 'Shines', tone: 'strong' }];
  });

  it("print the school's own words", () => {
    expect(json('progress-jk', own)).toContain('**Yes - Does it alone:** Every time.\\n**Soon**');
    expect(json('progress-jk', own)).not.toContain('Developing');
    expect(json('report-card-sk', own)).toContain('Shines');
    expect(json('report-card-sk', own)).not.toContain('Progressing');
  });

  it("explain a JK card's ratings once they are the school's own", () => {
    expect(names('report-card-jk')).not.toContain('Rating scale');
    expect(names('report-card-jk', own)).toContain('Rating scale');
    expect(json('report-card-jk', own)).toContain('Starting');
  });

  it('are left out for percentages', () => {
    const g = edit((x) => {
      for (const grade of ['JK', 'SK'] as const) for (const doc of ['progress_report', 'report_card'] as const) x.kindergarten[grade][doc].kind = 'percent';
    });
    expect(names('progress-sk', g)).not.toContain('Evaluation key');
    for (const key of ['progress-jk', 'report-card-jk', 'report-card-sk']) expect(names(key, g).length, key).toBeLessThanOrEqual(names(key).length);
    expect(json('progress-jk', g)).not.toContain('Improvement needed');
  });
});

describe('the achievement chart', () => {
  const chart = (g: SchoolGrading, grade = '1') => {
    const doc = JSON.stringify(defaultTemplate('report-card-standard', g, grade));
    return { level4: doc.includes('Level 4'), has: (s: string) => doc.includes(JSON.stringify(s).slice(1, -1)) };
  };

  it("lists the school's letters and what each covers", () => {
    const g = edit((x) => {
      x.scales[0].bands = SCALE_PRESETS.find((p) => p.key === 'a-f')!.bands;
      x.below.enabled = false;
    });
    const c = chart(g);
    expect(c.level4).toBe(false);
    expect(c.has('90-100')).toBe(true);
    expect(c.has('0-59')).toBe(true);
  });

  it('is the one for the grade that prints', () => {
    const g = edit((x) => {
      x.scales.push({ id: 'levels', name: 'Levels', bands: SCALE_PRESETS.find((p) => p.key === 'levels')!.bands });
      x.grades['2'].scaleId = 'levels';
    });
    expect(chart(g, '2').has('Meets the expectations for the grade')).toBe(true);
    expect(chart(g, '2').has('Below 50')).toBe(true);
    expect(chart(g, '1').has('Meets the expectations for the grade')).toBe(false);
  });
});

describe('sample reports', () => {
  it("use ratings from the school's own scale", () => {
    const g = edit((x) => {
      x.kindergarten.JK.progress_report.levels = [{ id: 'a', code: 'Yes', label: '', tone: 'strong' }, { id: 'b', code: 'Soon', label: '', tone: 'starting' }];
      x.kindergarten.SK.progress_report.kind = 'percent';
    });
    const used = (key: 'JK' | 'SK') => new Set(sampleReportData(key, 'progress_report', 'neutral', g).skills.flatMap((s) => s.items.map((i) => i.rating)));
    expect([...used('JK')].sort()).toEqual(['Soon', 'Yes']);
    expect([...used('SK')].every((r) => r.endsWith('%'))).toBe(true);
  });
});
