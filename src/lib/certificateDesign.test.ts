import { describe, expect, it } from 'vitest';
import { copyName, fitScale, insertBlank, sameDesign, signersOf, todayIso, withSuggested, TEXT_COLORS } from './certificateDesign';
import type { CertificateDesign } from '@/services/types/certificateTemplate';

const design = (over: Partial<CertificateDesign> = {}): CertificateDesign => ({
  paper: 'letter',
  header: 'auto',
  color: '#062f6e',
  accent: '#d6b25b',
  frame: 'double',
  lettering: 'classic',
  nameSize: 'medium',
  title: '',
  presented: 'is proudly presented to',
  body: '',
  showGrade: true,
  showMetric: true,
  metricLabel: 'Achieved Average',
  datePosition: 'above',
  dateFormat: 'long',
  dateLabel: 'Date',
  dateFixed: '',
  signers: [{ principal: true, name: '', title: 'Principal', signature: true }],
  stamp: false,
  layout: null,
  ...over,
});

describe('sameDesign', () => {
  it('ignores the order of keys and sees every change', () => {
    const a = design();
    const shuffled = Object.fromEntries(Object.entries(a).reverse()) as CertificateDesign;
    expect(sameDesign(a, shuffled)).toBe(true);
    expect(sameDesign(a, design({ frame: 'band' }))).toBe(false);
    expect(sameDesign(a, design({ signers: [{ principal: true, name: '', title: 'Head of School', signature: true }] }))).toBe(false);
    expect(sameDesign(a, null)).toBe(false);
    expect(sameDesign(null, null)).toBe(true);
  });
});

describe('insertBlank', () => {
  it('drops the blank in at the caret and moves the caret past it', () => {
    expect(insertBlank('For  this term.', 'student', 4, 4)).toEqual({ text: 'For {student} this term.', caret: 13 });
  });
  it('replaces a selection and keeps to the limit', () => {
    expect(insertBlank('For NAME.', 'student', 4, 8).text).toBe('For {student}.');
    const full = insertBlank('x'.repeat(398), 'grade', 398, 398);
    expect(full.text).toHaveLength(400);
    expect(full.caret).toBe(400);
  });
});

describe('withSuggested', () => {
  it("puts the logo's colour first and never twice", () => {
    const list = withSuggested(TEXT_COLORS, '#062F6E', 'From your logo');
    expect(list[0]).toEqual({ value: '#062f6e', label: 'From your logo' });
    expect(list.filter((c) => c.value === '#062f6e')).toHaveLength(1);
    // A logo colour a shade off a preset replaces it instead of sitting beside it.
    const close = withSuggested(TEXT_COLORS, '#052e6e', 'From your logo');
    expect(close.map((c) => c.value)).not.toContain('#062f6e');
    expect(close).toHaveLength(TEXT_COLORS.length);
    expect(withSuggested(TEXT_COLORS, null, 'x')).toBe(TEXT_COLORS);
    expect(withSuggested(TEXT_COLORS, 'red', 'x')).toBe(TEXT_COLORS);
  });
});

describe('signersOf', () => {
  it('always has a first signer and only sometimes a second', () => {
    expect(signersOf(design()).second).toBeNull();
    expect(signersOf(design({ signers: [] })).first.title).toBe('Principal');
    const two = design({ signers: [{ principal: true, name: '', title: 'Principal', signature: true }, { principal: false, name: 'Ms. Rahman', title: 'Teacher', signature: false }] });
    expect(signersOf(two).second?.name).toBe('Ms. Rahman');
  });
});

describe('copyName', () => {
  it('finds a name no other template has', () => {
    expect(copyName('Honour Roll', ['Honour Roll'])).toBe('Honour Roll copy');
    expect(copyName('Honour Roll', ['honour roll COPY'])).toBe('Honour Roll copy 2');
  });
});

describe('todayIso', () => {
  it("writes the device's own day, padded", () => {
    expect(todayIso(new Date(2027, 5, 8, 23, 30))).toBe('2027-06-08');
  });
});

describe('fitScale', () => {
  it('is the share of the page that fits the box', () => {
    expect(fitScale(528, 1056)).toBe(0.5);
    expect(fitScale(0, 1056)).toBe(1);
  });
});
