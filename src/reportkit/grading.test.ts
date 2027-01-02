import { describe, expect, it } from 'vitest';
import { DEFAULT_MARK_RULES, formatMark } from './format';
import {
  GRADED, SCALE_PRESETS, bandRanges, checkGrading, isRating, keepsOwnMarks, letterFor, marksFor, onlineMark, printsLikeBefore,
  ratingOptions, ratingScaleFor, ratingText, ratingTone, readGrading, reportMark, sameMarks, startingGrading, withGrading,
} from './grading';
import type { SchoolGrading } from './grading';
import { SCALES } from './defaults/scales';
import { blankTemplate } from './factory';

const edit = (fn: (g: SchoolGrading) => void): SchoolGrading => {
  const g = startingGrading();
  fn(g);
  return g;
};
const messages = (g: unknown) => checkGrading(g).problems.map((p) => p.message);
const usePreset = (g: SchoolGrading, key: string) => {
  const p = SCALE_PRESETS.find((x) => x.key === key)!;
  g.scales[0].bands = p.bands;
  g.below = { ...p.below };
};

describe('the starting grading', () => {
  it('passes its own check, from both starting points and through JSON', () => {
    for (const g of [startingGrading(), startingGrading('percent')]) {
      expect(checkGrading(JSON.parse(JSON.stringify(g)))).toEqual({ ok: true, problems: [], value: g });
    }
  });

  it('prints every mark of every grade as the old rules did', () => {
    const rules = marksFor(startingGrading());
    for (const grade of GRADED) {
      for (let p = 0; p <= 1000; p += 1) expect(formatMark(p / 10, grade, rules)).toBe(formatMark(p / 10, grade, DEFAULT_MARK_RULES));
      expect(formatMark('I', grade, rules)).toBe('I');
      expect(formatMark(null, grade, rules)).toBe('—');
    }
    expect(printsLikeBefore(startingGrading())).toBe(true);
    expect(printsLikeBefore(startingGrading('percent'))).toBe(true);
  });

  it('has the four JK and SK scales the reports printed', () => {
    const g = startingGrading();
    expect(ratingScaleFor(g, 'JK', 'progress_report')).toEqual(SCALES.jkProgress);
    expect(ratingScaleFor(g, 'JK', 'report_card')).toEqual(SCALES.jkCard);
    expect(ratingScaleFor(g, 'SK', 'progress_report')).toEqual(SCALES.skProgress);
    expect(ratingScaleFor(g, 'SK', 'report_card')).toEqual(SCALES.skCard);
  });
});

describe('letters', () => {
  it('rounds to a whole percent, then finds the letter; the pass mark looks at the exact mark', () => {
    const g = startingGrading();
    expect(letterFor(89.6, '2', g)).toBe('A+');
    expect(letterFor(89.4, '2', g)).toBe('A');
    expect(letterFor(50, '2', g)).toBe('D-');
    expect(letterFor(49.6, '2', g)).toBe('R');
  });

  it("follows the school's own cut-offs", () => {
    const g = edit((x) => usePreset(x, 'a-f'));
    expect([100, 90, 89.4, 80, 60, 59.4, 0].map((p) => letterFor(p, '5', g))).toEqual(['A', 'A', 'B', 'B', 'D', 'F', 'F']);
    expect(reportMark(42, '2', g)).toBe('F');
    expect(printsLikeBefore(g)).toBe(false);
  });

  it('gives a grade its own scale, and prints both the letter and the number', () => {
    const g = edit((x) => {
      x.scales.push({ id: 'levels', name: 'Levels', bands: SCALE_PRESETS[3].bands });
      x.grades['1'] = { report: 'letter', online: 'same', scaleId: 'levels' };
      x.grades['7'] = { report: 'both', online: 'same', scaleId: 'letters' };
    });
    expect(reportMark(83, '1', g)).toBe('4');
    expect(reportMark(83, '2', g)).toBe('A-');
    expect(reportMark(82.44, '7', g)).toBe('A- (82.4%)');
    expect(reportMark(42, '7', g)).toBe('R');
  });

  it('every preset covers every mark and passes the check', () => {
    for (const p of SCALE_PRESETS) {
      const g = edit((x) => usePreset(x, p.key));
      expect(checkGrading(g).ok, p.key).toBe(true);
      for (let m = 0; m <= 200; m += 1) expect(letterFor(m / 2, '3', g), `${p.key} ${m / 2}`).not.toBe('');
    }
  });

  it('works out the range each letter covers', () => {
    const g = startingGrading();
    const ranges = bandRanges(g.scales[0], g.below);
    expect(ranges[0]).toMatchObject({ label: 'A+', from: 90, to: 100 });
    expect(ranges[1]).toMatchObject({ label: 'A', from: 85, to: 89 });
    expect(ranges.at(-1)).toMatchObject({ label: 'D-', from: 50, to: 52 });
    const high = edit((x) => { x.below.threshold = 60; });
    expect(bandRanges(high.scales[0], high.below).at(-1)).toMatchObject({ label: 'C-', from: 60 });
  });
});

describe('what families see', () => {
  it('shows percentages without a grading, for JK to SK and 9 to 12, and where the school chose them', () => {
    expect(onlineMark(87.25, '2', null)).toBe('87.3%');
    expect(onlineMark(87, '9', startingGrading())).toBe('87%');
    expect(onlineMark(42, '2', startingGrading('percent'))).toBe('42%');
    expect(onlineMark(null, '2', startingGrading())).toBe('—');
  });
  it('follows the report card, or its own choice', () => {
    const g = edit((x) => { x.grades['5'].online = 'both'; });
    expect(onlineMark(87.25, '2', g)).toBe('A');
    expect(onlineMark(42, '4', g)).toBe('42%');
    expect(onlineMark(42, '5', g)).toBe('R (42%)');
  });
});

describe('JK and SK ratings', () => {
  it("accepts the school's codes and nothing else", () => {
    const g = startingGrading();
    expect(isRating('BG', g, 'JK', 'report_card')).toBe(true);
    expect(isRating('BG', g, 'JK', 'progress_report')).toBe(false);
    for (const blank of ['', null, undefined]) expect(isRating(blank, g, 'SK', 'report_card')).toBe(true);
    expect(isRating(85, g, 'SK', 'report_card')).toBe(false);
  });
  it('can be letters', () => {
    const g = edit((x) => { x.kindergarten.JK.report_card.kind = 'letters'; });
    expect(ratingOptions(g, 'JK', 'report_card')[0]).toEqual({ value: 'A+', label: '90-100%', tone: 'strong' });
    expect(ratingOptions(g, 'JK', 'report_card').at(-1)).toEqual({ value: 'R', label: 'Below 50%', tone: 'concern' });
    expect(isRating('A-', g, 'JK', 'report_card')).toBe(true);
    expect(isRating('DV', g, 'JK', 'report_card')).toBe(false);
  });
  it('can be percentages', () => {
    const g = edit((x) => { x.kindergarten.SK.progress_report.kind = 'percent'; });
    for (const ok of ['0', '7', '85', '100']) expect(isRating(ok, g, 'SK', 'progress_report'), ok).toBe(true);
    for (const no of ['101', '8.5', '-1', 'A', '007']) expect(isRating(no, g, 'SK', 'progress_report'), no).toBe(false);
    expect(ratingText('85', g, 'SK', 'progress_report')).toBe('85%');
    expect(ratingText('85', g, 'SK', 'report_card')).toBe('85');
    expect(ratingTone('85', g, 'SK', 'progress_report')).toBe('strong');
    expect(ratingScaleFor(g, 'SK', 'progress_report').levels).toEqual([]);
  });
});

describe('checkGrading', () => {
  it('refuses a mark with no letter', () => {
    expect(messages(edit((g) => { g.below.enabled = false; }))).toEqual(['Marks under 50% have no letter. Start D- at 0%, or add a letter for them.']);
    expect(messages(edit((g) => { g.below.threshold = 40; }))).toEqual(['Marks from 40% to 49% have no letter. Start D- at 40% or less.']);
  });
  it('refuses repeated, blank, long and out-of-range letters', () => {
    expect(messages(edit((g) => { g.scales[0].bands[1].label = 'a+'; }))).toEqual(['a+ is there twice.']);
    expect(messages(edit((g) => { g.scales[0].bands[1].label = ' '; }))).toEqual(['Every row of Letters needs a letter.']);
    expect(messages(edit((g) => { g.scales[0].bands[1].min = 90; }))).toEqual(['Two letters start at 90%.']);
    expect(messages(edit((g) => { g.scales[0].bands[0].min = 101; }))).toEqual(['A+ has to start at a whole number from 0 to 100.']);
    expect(messages(edit((g) => { g.scales[0].bands[0].min = 89.5; }))).toEqual(['A+ has to start at a whole number from 0 to 100.']);
    expect(messages(edit((g) => { g.scales[0].bands[0].label = 'R'; }))).toEqual(['R is both a letter and what prints below the pass mark.']);
  });
  it('refuses ratings that share a code, and a grade with no choice', () => {
    expect(messages(edit((g) => { g.kindergarten.SK.report_card.levels[1].code = 'e'; }))).toEqual(['e is on the SK report card twice.']);
    expect(messages(edit((g) => { g.grades['4'].report = 'stars' as never; }))).toEqual(['Choose what Grade 4 report cards show.']);
  });
  it('never throws on rubbish, and drops what it does not know', () => {
    for (const bad of [null, 5, 'x', [], {}, { scales: [null, 3], grades: [], kindergarten: 'no' }]) expect(checkGrading(bad).ok).toBe(false);
    const g = { ...startingGrading(), extra: '<script>' };
    expect(checkGrading(g).value).toEqual(startingGrading());
    expect(readGrading({ nonsense: true })).toEqual(startingGrading());
    expect(readGrading(null)).toEqual(startingGrading());
  });
  it('sends a rule whose scale was removed back to the first scale', () => {
    expect(checkGrading(edit((g) => { g.grades['3'].scaleId = 'gone'; })).value?.grades['3'].scaleId).toBe('letters');
  });
});

describe("a school's own designs", () => {
  const af = edit((x) => usePreset(x, 'a-f'));
  it('follow the Grading page, saved before it existed or not', () => {
    const doc = blankTemplate('report_card');
    expect(keepsOwnMarks(doc.marks)).toBe(false);
    expect(sameMarks(withGrading(doc, af).marks, marksFor(af))).toBe(true);
  });
  it('keep their own rules when they were changed or say so', () => {
    const doc = blankTemplate('report_card');
    doc.marks.below.text = 'Needs work';
    expect(withGrading(doc, af).marks).toBe(doc.marks);
    doc.marks.own = false;
    expect(sameMarks(withGrading(doc, af).marks, marksFor(af))).toBe(true);
    const own = blankTemplate('report_card');
    own.marks.own = true;
    expect(withGrading(own, af).marks).toBe(own.marks);
  });
  it("print the school's JK and SK codes in the colours the design gave them", () => {
    const doc = blankTemplate('progress_report');
    const jk = doc.scales.find((s) => s.id === 'jk-progress')!;
    jk.levels[0].color = '#aabbcc';
    const g = edit((x) => { x.kindergarten.JK.progress_report.levels.splice(1, 1); });
    const levels = withGrading(doc, g).scales.find((s) => s.id === 'jk-progress')!.levels;
    expect(levels.map((l) => l.code)).toEqual(['D', 'I', 'N']);
    expect(levels[0].color).toBe('#aabbcc');
  });
});
