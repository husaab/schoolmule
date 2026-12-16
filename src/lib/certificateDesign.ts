// Pure rules of the certificate builder: the words for each choice, the
// starting looks, and what it means for a design to have changed. The backend
// is the one place a design is checked and drawn
// (schoolmule-backend/services/certificates/design.js); nothing here decides
// what prints. The app copies this file.

import type {
  CertificateDateFormat,
  CertificateDatePosition,
  CertificateDesign,
  CertificateFrame,
  CertificateHeader,
  CertificateLettering,
  CertificateNameSize,
  CertificatePaper,
} from '@/services/types/certificateTemplate';

export const FRAME_LABEL: Record<CertificateFrame, string> = {
  double: 'Double line',
  corners: 'Corners',
  band: 'Bands',
  plain: 'None',
};

export const LETTERING_LABEL: Record<CertificateLettering, string> = {
  classic: 'Classic',
  modern: 'Modern',
  script: 'Script name',
};

export const PAPER_LABEL: Record<CertificatePaper, string> = { letter: 'Letter', a4: 'A4' };

export const NAME_SIZE_LABEL: Record<CertificateNameSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

export const HEADER_LABEL: Record<CertificateHeader, string> = {
  auto: 'Logo',
  logo: 'Logo',
  name: 'School name',
  both: 'Both',
};
/** The choices offered for the top of the page ('logo' is stored as 'auto': the name stands in when there is no logo). */
export const HEADER_CHOICES: CertificateHeader[] = ['auto', 'name', 'both'];

export const DATE_POSITION_LABEL: Record<CertificateDatePosition, string> = {
  above: 'Above the line',
  below: 'Below the line',
};

/** A date format as its own example. */
export const DATE_FORMAT_LABEL: Record<CertificateDateFormat, string> = {
  long: 'December 16, 2026',
  dmy: '16 December 2026',
  iso: '2026-12-16',
};

/** Today as 'YYYY-MM-DD' in this device's own timezone (where "A date I choose" starts). */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Blanks a message can hold; each is filled in for every student when it prints. */
export const BLANKS: { key: string; label: string }[] = [
  { key: 'student', label: 'Student name' },
  { key: 'grade', label: 'Grade' },
  { key: 'average', label: 'Average' },
  { key: 'award', label: 'View name' },
  { key: 'school', label: 'School name' },
];

/** Text colours offered beside the one picked from the logo. */
export const TEXT_COLORS: { value: string; label: string }[] = [
  { value: '#062f6e', label: 'Navy' },
  { value: '#0f5f66', label: 'Deep teal' },
  { value: '#14532d', label: 'Forest green' },
  { value: '#7f1d1d', label: 'Burgundy' },
  { value: '#1f2937', label: 'Charcoal' },
];

export const ACCENT_COLORS: { value: string; label: string }[] = [
  { value: '#d6b25b', label: 'Gold' },
  { value: '#9aa5b1', label: 'Silver' },
];

/** The looks a new template can start from: a frame with the lettering that suits it. */
export const STARTING_LOOKS: { name: string; frame: CertificateFrame; lettering: CertificateLettering }[] = [
  { name: 'Formal', frame: 'double', lettering: 'classic' },
  { name: 'Flourish', frame: 'corners', lettering: 'script' },
  { name: 'Bold', frame: 'band', lettering: 'modern' },
  { name: 'Plain', frame: 'plain', lettering: 'classic' },
];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (v: string): boolean => HEX.test(v);

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Two colours nobody would tell apart as swatches. */
export function nearlySame(a: string, b: string): boolean {
  if (!isHexColor(a) || !isHexColor(b)) return false;
  const [x, y] = [channels(a), channels(b)];
  return x.every((v, i) => Math.abs(v - y[i]) <= 12);
}

/** Colour swatches with the logo's own first and no repeats (or near repeats). */
export function withSuggested(
  list: { value: string; label: string }[],
  suggested: string | null | undefined,
  label: string,
): { value: string; label: string }[] {
  if (!suggested || !isHexColor(suggested)) return list;
  const own = suggested.toLowerCase();
  return [{ value: own, label }, ...list.filter((c) => !nearlySame(c.value, own))];
}

/** Whether two designs print the same (the Save button's "nothing changed"). */
export function sameDesign(a: CertificateDesign | null, b: CertificateDesign | null): boolean {
  if (!a || !b) return a === b;
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([x], [y]) => x.localeCompare(y))
        .map(([k, v]) => [k, sorted(v)]),
    );
  }
  return value;
}

/** A message with a blank dropped in at the caret, and where the caret goes next. */
export function insertBlank(text: string, key: string, start: number, end: number, max = 400): { text: string; caret: number } {
  const blank = `{${key}}`;
  const from = Math.max(0, Math.min(start, text.length));
  const to = Math.max(from, Math.min(end, text.length));
  const next = (text.slice(0, from) + blank + text.slice(to)).slice(0, max);
  return { text: next, caret: Math.min(from + blank.length, next.length) };
}

/** The first signer (always there) and the optional second one. */
export function signersOf(design: CertificateDesign) {
  const [first, second] = design.signers;
  return {
    first: first ?? { principal: true, name: '', title: 'Principal', signature: true },
    second: second ?? null,
  };
}

/** A name for a copy that no other template has: "Honour Roll copy", "Honour Roll copy 2". */
export function copyName(name: string, taken: string[]): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()));
  const base = `${name.trim()} copy`.slice(0, 96);
  if (!used.has(base.toLowerCase())) return base;
  for (let i = 2; i < 100; i++) {
    const next = `${base} ${i}`;
    if (!used.has(next.toLowerCase())) return next;
  }
  return `${base} ${Date.now()}`;
}

/** How much of the page's width fits in a box: the scale a preview is drawn at. */
export function fitScale(boxWidth: number, pageWidth: number): number {
  if (!(boxWidth > 0) || !(pageWidth > 0)) return 1;
  return boxWidth / pageWidth;
}
