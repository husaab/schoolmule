// Pure rules of the certificate's free layout editor: the pieces that can be
// added, moving and ordering them, and the arithmetic between a piece's
// place (percent of the page) and the page in CSS pixels the pointer moves
// in. The backend checks and draws every layout
// (schoolmule-backend/services/certificates/design.js, templates/certificateTemplate.js);
// nothing here decides what prints.

import type {
  CertificateDesign,
  CertificateLayout,
  CertificatePiece,
  CertificateTextPiece,
} from '@/services/types/certificateTemplate';

/** A place in page pixels (the shape the report designer's geometry works in). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_PIECES = 80;

/** The page in CSS pixels (96 per inch), as the backend draws it. */
export function pagePx(design: Pick<CertificateDesign, 'paper' | 'layout'>): { width: number; height: number } {
  const [long, short] = design.paper === 'a4' ? [1123, 794] : [1056, 816];
  return design.layout?.orientation === 'portrait' ? { width: short, height: long } : { width: long, height: short };
}

/** Points in one hundredth of the page's width (the unit text sizes are in). */
export function pointsPerUnit(design: Pick<CertificateDesign, 'paper' | 'layout'>): number {
  return (pagePx(design).width * 0.75) / 100;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A piece's place in page pixels. */
export const boxOf = (piece: CertificatePiece, page: { width: number; height: number }): Box => ({
  x: (piece.x / 100) * page.width,
  y: (piece.y / 100) * page.height,
  w: (piece.w / 100) * page.width,
  h: (piece.h / 100) * page.height,
});

/** A box in page pixels as a place in percent, kept on the page. */
export function placeOf(box: Box, page: { width: number; height: number }): Pick<CertificatePiece, 'x' | 'y' | 'w' | 'h'> {
  const w = clamp((box.w / page.width) * 100, 0.5, 100);
  const h = clamp((box.h / page.height) * 100, 0.5, 100);
  return {
    w: round2(w),
    h: round2(h),
    x: round2(clamp((box.x / page.width) * 100, 0, 100 - w)),
    y: round2(clamp((box.y / page.height) * 100, 0, 100 - h)),
  };
}

/**
 * The piece under a point (percent of the page): the smallest one there, so a
 * small piece on top of a big one can be picked. An empty box is only picked
 * by its border, never by the page-sized hole in its middle.
 */
export function pieceAt(layout: CertificateLayout, px: number, py: number, aspect: number): CertificatePiece | null {
  let best: CertificatePiece | null = null;
  for (const piece of layout.elements) {
    const inside = px >= piece.x && px <= piece.x + piece.w && py >= piece.y && py <= piece.y + piece.h;
    if (!inside) continue;
    if (piece.type === 'box' && piece.fill === 'none') {
      // The border's band, at least a comfortable 1.2% of the page's width.
      const bandX = Math.max(1.2, piece.thick);
      const bandY = bandX * aspect;
      const nearEdge =
        px - piece.x <= bandX || piece.x + piece.w - px <= bandX || py - piece.y <= bandY || piece.y + piece.h - py <= bandY;
      if (!nearEdge) continue;
    }
    // Later pieces are on top: on a tie the later one wins.
    if (!best || piece.w * piece.h <= best.w * best.h) best = piece;
  }
  return best;
}

export type NewPieceKind =
  | 'text' | 'student' | 'award' | 'message' | 'grade' | 'average' | 'date' | 'school' | 'principal'
  | 'logo' | 'signature' | 'stamp' | 'line' | 'box';

/** What can be added, in the order the rail lists it. */
export const NEW_PIECES: { kind: NewPieceKind; label: string; group: 'Words' | 'Filled in for each student' | 'Pictures' | 'Shapes' }[] = [
  { kind: 'text', label: 'Text', group: 'Words' },
  { kind: 'student', label: 'Student name', group: 'Filled in for each student' },
  { kind: 'award', label: 'Award title', group: 'Filled in for each student' },
  { kind: 'message', label: 'Message', group: 'Filled in for each student' },
  { kind: 'grade', label: 'Grade', group: 'Filled in for each student' },
  { kind: 'average', label: 'Average', group: 'Filled in for each student' },
  { kind: 'date', label: 'Date', group: 'Filled in for each student' },
  { kind: 'school', label: 'School name', group: 'Words' },
  { kind: 'principal', label: "Principal's name", group: 'Words' },
  { kind: 'logo', label: 'Logo', group: 'Pictures' },
  { kind: 'signature', label: 'Signature', group: 'Pictures' },
  { kind: 'stamp', label: 'Stamp', group: 'Pictures' },
  { kind: 'line', label: 'Line', group: 'Shapes' },
  { kind: 'box', label: 'Box or frame', group: 'Shapes' },
];

/** Blanks a text piece can hold, as the backend fills them. */
export const LAYOUT_BLANKS: { key: string; label: string }[] = [
  { key: 'student', label: 'Student name' },
  { key: 'gradeline', label: 'Grade' },
  { key: 'average', label: 'Average' },
  { key: 'award', label: 'View name' },
  { key: 'message', label: 'View description' },
  { key: 'date', label: 'Date' },
  { key: 'school', label: 'School name' },
  { key: 'principal', label: 'Principal' },
];

/** An id no piece of the layout has: letters and digits, short. */
export function newPieceId(layout: CertificateLayout, random: () => number = Math.random): string {
  const taken = new Set(layout.elements.map((e) => e.id));
  for (let i = 0; i < 50; i++) {
    const id = `p${Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0')}`;
    if (!taken.has(id)) return id;
  }
  return `p${taken.size}x${Date.now().toString(36)}`.slice(0, 24);
}

const centred = (w: number, h: number, y = 50 - h / 2) => ({ x: round2((100 - w) / 2), y: round2(y), w, h });
const words = (id: string, place: ReturnType<typeof centred>, text: string, over: Partial<CertificateTextPiece> = {}): CertificateTextPiece => ({
  id, type: 'text', ...place, text, font: 'classic', size: 1.6, bold: false, italic: false, caps: false, align: 'center', color: 'text', fit: false, ...over,
});

/** A new piece of a kind, in the middle of the page. */
export function newPiece(kind: NewPieceKind, id: string): CertificatePiece {
  switch (kind) {
    case 'text': return words(id, centred(40, 6), 'New text', { size: 2 });
    case 'student': return words(id, centred(70, 9), '{student}', { size: 4.1, fit: true });
    case 'award': return words(id, centred(80, 8.5), '{award}', { size: 4.1, bold: true, fit: true });
    case 'message': return words(id, centred(70, 5.6), '{message}');
    case 'grade': return words(id, centred(40, 3.4), '{gradeline}', { size: 1.55 });
    case 'average': return words(id, centred(50, 4), 'Achieved Average: {average}%', { size: 1.7 });
    case 'date': return words(id, centred(27, 3.8), '{date}', { size: 1.65 });
    case 'school': return words(id, centred(80, 5), '{school}', { size: 2.2, bold: true, caps: true });
    case 'principal': return words(id, centred(27, 3.8), '{principal}', { size: 1.65 });
    case 'logo': return { id, type: 'image', ...centred(26, 14), source: 'logo', fit: 'contain' };
    case 'signature': return { id, type: 'image', ...centred(19, 10.4), source: 'signature', fit: 'contain' };
    case 'stamp': return { id, type: 'image', ...centred(10.5, 13.6), source: 'stamp', fit: 'contain' };
    case 'line': return { id, type: 'line', ...centred(30, 1.6), color: 'text', thick: 0.13 };
    case 'box': return { id, type: 'box', ...centred(50, 40), color: 'accent', thick: 0.2, fill: 'none' };
  }
}

/** A picture the school uploaded, placed in the middle. */
export const uploadedPiece = (id: string, path: string): CertificatePiece => ({ id, type: 'image', ...centred(40, 40), source: 'upload', path, fit: 'contain' });

const withElements = (layout: CertificateLayout, elements: CertificatePiece[]): CertificateLayout => ({ ...layout, elements });

/** The layout with a piece added on top (nothing changes once it is full). */
export const addPiece = (layout: CertificateLayout, piece: CertificatePiece): CertificateLayout =>
  layout.elements.length >= MAX_PIECES ? layout : withElements(layout, [...layout.elements, piece]);

/** The layout with one piece changed. */
export function changePiece(layout: CertificateLayout, id: string, change: Partial<CertificatePiece>): CertificateLayout {
  return withElements(layout, layout.elements.map((e) => (e.id === id ? ({ ...e, ...change } as CertificatePiece) : e)));
}

export const removePiece = (layout: CertificateLayout, id: string): CertificateLayout =>
  withElements(layout, layout.elements.filter((e) => e.id !== id));

/** A copy of a piece, a little down and to the right, on top. */
export function duplicatePiece(layout: CertificateLayout, id: string, newId: string): CertificateLayout {
  const piece = layout.elements.find((e) => e.id === id);
  if (!piece || layout.elements.length >= MAX_PIECES) return layout;
  const copy = { ...piece, id: newId, x: round2(Math.min(piece.x + 2, 100 - piece.w)), y: round2(Math.min(piece.y + 3, 100 - piece.h)) } as CertificatePiece;
  return withElements(layout, [...layout.elements, copy]);
}

/** One step forward (towards the top) or back in the pile. */
export function restackPiece(layout: CertificateLayout, id: string, direction: 'forward' | 'back'): CertificateLayout {
  const from = layout.elements.findIndex((e) => e.id === id);
  const to = direction === 'forward' ? from + 1 : from - 1;
  if (from < 0 || to < 0 || to >= layout.elements.length) return layout;
  const elements = [...layout.elements];
  const [piece] = elements.splice(from, 1);
  elements.splice(to, 0, piece);
  return withElements(layout, elements);
}

/** Moved by a step (percent), kept on the page. */
export function nudgePiece(layout: CertificateLayout, id: string, dx: number, dy: number): CertificateLayout {
  const piece = layout.elements.find((e) => e.id === id);
  if (!piece) return layout;
  return changePiece(layout, id, { x: round2(clamp(piece.x + dx, 0, 100 - piece.w)), y: round2(clamp(piece.y + dy, 0, 100 - piece.h)) });
}

/** Centred across the page. */
export function centrePiece(layout: CertificateLayout, id: string): CertificateLayout {
  const piece = layout.elements.find((e) => e.id === id);
  return piece ? changePiece(layout, id, { x: round2((100 - piece.w) / 2) }) : layout;
}

/** A short name for a piece, for the inspector's heading and screen readers. */
export function pieceName(piece: CertificatePiece): string {
  if (piece.type === 'text') {
    const blank = /^\{(\w+)\}$/.exec(piece.text.trim());
    if (blank) return LAYOUT_BLANKS.find((b) => b.key === blank[1])?.label ?? 'Text';
    const first = piece.text.trim().split('\n')[0];
    return first ? (first.length > 28 ? `${first.slice(0, 27)}…` : first) : 'Text';
  }
  if (piece.type === 'image') return { logo: 'Logo', signature: 'Signature', stamp: 'Stamp', upload: 'Your picture' }[piece.source];
  return piece.type === 'line' ? 'Line' : piece.fill === 'none' ? 'Frame' : 'Box';
}
