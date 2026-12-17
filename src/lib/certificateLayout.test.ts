import { describe, expect, it } from 'vitest';
import {
  addPiece, boxOf, centrePiece, changePiece, duplicatePiece, newPiece, newPieceId, nudgePiece, pagePx, pieceAt, pieceName,
  placeOf, pointsPerUnit, removePiece, restackPiece, MAX_PIECES, NEW_PIECES,
} from './certificateLayout';
import type { CertificateLayout, CertificatePiece } from '@/services/types/certificateTemplate';

const frame: CertificatePiece = { id: 'frame', type: 'box', x: 2, y: 3, w: 96, h: 94, color: 'text', thick: 0.5, fill: 'none' };
const band: CertificatePiece = { id: 'band', type: 'box', x: 0, y: 0, w: 100, h: 5, color: 'text', thick: 0, fill: 'text' };
const name = newPiece('student', 'name');
const logo: CertificatePiece = { id: 'logo', type: 'image', x: 40, y: 45, w: 20, h: 10, source: 'logo', fit: 'contain' };
const layout = (elements: CertificatePiece[]): CertificateLayout => ({ orientation: 'landscape', elements });

describe('the page', () => {
  it('is landscape unless the layout is portrait, on Letter or A4', () => {
    expect(pagePx({ paper: 'letter', layout: null })).toEqual({ width: 1056, height: 816 });
    expect(pagePx({ paper: 'letter', layout: layout([]) })).toEqual({ width: 1056, height: 816 });
    expect(pagePx({ paper: 'a4', layout: { orientation: 'portrait', elements: [] } })).toEqual({ width: 794, height: 1123 });
    // 11 inches is 792 points.
    expect(pointsPerUnit({ paper: 'letter', layout: null })).toBeCloseTo(7.92, 5);
  });

  it('turns a place into pixels and back, keeping the piece on the page', () => {
    const page = { width: 1056, height: 816 };
    const box = boxOf(logo, page);
    expect([box.x, box.y, box.w, box.h].map((n) => Math.round(n * 10) / 10)).toEqual([422.4, 367.2, 211.2, 81.6]);
    expect(placeOf(boxOf(logo, page), page)).toEqual({ x: 40, y: 45, w: 20, h: 10 });
    expect(placeOf({ x: -50, y: 800, w: 211.2, h: 81.6 }, page)).toEqual({ x: 0, y: 90, w: 20, h: 10 });
  });
});

describe('pieceAt', () => {
  const aspect = 1056 / 816;
  it('picks the smallest piece under the pointer, the later one on a tie', () => {
    const l = layout([frame, name, logo]);
    expect(pieceAt(l, 50, 50, aspect)?.id).toBe('logo');
    expect(pieceAt(l, 20, 50, aspect)?.id).toBe('name');
    const twin = { ...logo, id: 'twin' };
    expect(pieceAt(layout([logo, twin]), 50, 50, aspect)?.id).toBe('twin');
  });

  it('picks an empty frame by its border only, and a filled box anywhere', () => {
    const l = layout([frame, band]);
    expect(pieceAt(l, 50, 50, aspect)).toBeNull();
    expect(pieceAt(l, 2.5, 50, aspect)?.id).toBe('frame');
    expect(pieceAt(l, 50, 96.5, aspect)?.id).toBe('frame');
    expect(pieceAt(l, 50, 2, aspect)?.id).toBe('band');
  });
});

describe('changing the layout', () => {
  it('adds on top until it is full, and never changes the layout it was given', () => {
    const start = layout([frame]);
    const more = addPiece(start, name);
    expect(more.elements.map((e) => e.id)).toEqual(['frame', 'name']);
    expect(start.elements).toHaveLength(1);
    const full = layout(Array.from({ length: MAX_PIECES }, (_, i) => ({ ...logo, id: `l${i}` })));
    expect(addPiece(full, name)).toBe(full);
  });

  it('changes, removes, copies, restacks, nudges and centres one piece', () => {
    const l = layout([frame, name, logo]);
    expect(changePiece(l, 'logo', { w: 30 }).elements[2]).toMatchObject({ id: 'logo', w: 30, x: 40 });
    expect(removePiece(l, 'name').elements.map((e) => e.id)).toEqual(['frame', 'logo']);
    const copied = duplicatePiece(l, 'logo', 'copy');
    expect(copied.elements.at(-1)).toMatchObject({ id: 'copy', x: 42, y: 48, source: 'logo' });
    expect(restackPiece(l, 'name', 'forward').elements.map((e) => e.id)).toEqual(['frame', 'logo', 'name']);
    expect(restackPiece(l, 'name', 'back').elements.map((e) => e.id)).toEqual(['name', 'frame', 'logo']);
    expect(restackPiece(l, 'logo', 'forward')).toBe(l);
    expect(nudgePiece(l, 'logo', -0.25, 2).elements[2]).toMatchObject({ x: 39.75, y: 47 });
    expect(nudgePiece(l, 'logo', 500, 500).elements[2]).toMatchObject({ x: 80, y: 90 });
    expect(centrePiece(changePiece(l, 'logo', { x: 3 }), 'logo').elements[2].x).toBe(40);
  });

  it('gives a new piece an id no other has', () => {
    const l = layout([{ ...logo, id: 'p00000a' }]);
    let turn = 0;
    // The first guess is taken; the second is free.
    const id = newPieceId(l, () => [10 / 36 ** 6, 0.5][turn++]);
    expect(id).toMatch(/^p[a-z0-9]{6}$/);
    expect(id).not.toBe('p00000a');
  });

  it('starts every kind of piece in the middle of the page', () => {
    for (const { kind } of NEW_PIECES) {
      const piece = newPiece(kind, 'x');
      expect(piece.x + piece.w / 2).toBeCloseTo(50, 1);
      expect(piece.y + piece.h / 2).toBeCloseTo(50, 1);
    }
    expect(newPiece('student', 'x')).toMatchObject({ text: '{student}', fit: true });
  });
});

describe('pieceName', () => {
  it('names a piece by what it is or says', () => {
    expect(pieceName(name)).toBe('Student name');
    expect(pieceName(newPiece('average', 'a'))).toBe('Achieved Average: {average}%');
    expect(pieceName(logo)).toBe('Logo');
    expect(pieceName(frame)).toBe('Frame');
    expect(pieceName(band)).toBe('Box');
    expect(pieceName({ ...name, text: 'A very long line of words that goes on and on' } as CertificatePiece)).toBe('A very long line of words t…');
  });
});
