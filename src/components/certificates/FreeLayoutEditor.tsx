'use client';

// The certificate's free layout: every piece placed by hand. The certificate
// on screen is still the backend's own drawing (CertificatePreview); this
// lays a transparent sheet over it for picking, dragging and resizing, and
// moves the piece inside the drawing while the pointer is down so it follows
// at once. Letting go commits the change and the backend redraws.
//
// Moving, resizing and snapping are the report designer's own arithmetic
// (components/report-designer/geometry.ts); the layout's rules are in
// lib/certificateLayout.ts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ArrowUpTrayIcon,
  DocumentDuplicateIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import CertificatePreview from './CertificatePreview';
import { Group, Segmented, Swatches, Toggle } from './CertificateControls';
import { Button, inputClass, textareaClass } from '@/components/shared/modalKit';
import { useNotificationStore } from '@/store/useNotificationStore';
import { uploadCertificatePicture } from '@/services/certificateTemplateService';
import type {
  CertificateColorRef,
  CertificateDesign,
  CertificateLayout,
  CertificatePiece,
  CertificateSetup,
  CertificateTextFont,
} from '@/services/types/certificateTemplate';
import {
  ACCENT_COLORS,
  DATE_FORMAT_LABEL,
  PAPER_LABEL,
  TEXT_COLORS,
  isHexColor,
  todayIso,
  withSuggested,
} from '@/lib/certificateDesign';
import {
  LAYOUT_BLANKS,
  MAX_PIECES,
  NEW_PIECES,
  addPiece,
  boxOf,
  centrePiece,
  changePiece,
  duplicatePiece,
  newPiece,
  newPieceId,
  nudgePiece,
  pagePx,
  pieceAt,
  pieceName,
  placeOf,
  pointsPerUnit,
  removePiece,
  restackPiece,
  uploadedPiece,
  type NewPieceKind,
} from '@/lib/certificateLayout';
import { guidesFor, resizeBox, snapBox, type Box, type Handle } from '@/components/report-designer/geometry';

const FONT_LABEL: Record<CertificateTextFont, string> = { classic: 'Classic', modern: 'Modern', elegant: 'Elegant', script: 'Script' };
const ALL_HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HANDLE_AT: Record<Handle, { left: string; top: string; cursor: string }> = {
  nw: { left: '0%', top: '0%', cursor: 'nwse-resize' },
  n: { left: '50%', top: '0%', cursor: 'ns-resize' },
  ne: { left: '100%', top: '0%', cursor: 'nesw-resize' },
  e: { left: '100%', top: '50%', cursor: 'ew-resize' },
  se: { left: '100%', top: '100%', cursor: 'nwse-resize' },
  s: { left: '50%', top: '100%', cursor: 'ns-resize' },
  sw: { left: '0%', top: '100%', cursor: 'nesw-resize' },
  w: { left: '0%', top: '50%', cursor: 'ew-resize' },
};
const SNAP_SCREEN_PX = 6;
// The lines that show a piece lining up with the page or another piece.
const GUIDE = '#db2777';
const HISTORY = 100;
const COALESCE_MS = 900;
const UPLOAD_TYPES = 'image/png,image/jpeg,image/webp';

interface Props {
  /** A design with a layout. */
  design: CertificateDesign;
  setup: CertificateSetup;
  onChange: (next: CertificateDesign) => void;
  name: string;
}

type Drag = {
  id: string;
  mode: 'move' | Handle;
  startX: number;
  startY: number;
  start: Box;
  scale: number;
  moved: boolean;
};
type Live = { id: string; box: Box; lines: { x: number[]; y: number[] } };

export default function FreeLayoutEditor({ design, setup, onChange, name }: Props) {
  const notify = useNotificationStore((s) => s.showNotification);
  const layout = design.layout as CertificateLayout;
  const page = useMemo(() => pagePx(design), [design]);
  const points = pointsPerUnit(design);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [uploading, setUploading] = useState(false);
  const selected = layout.elements.find((e) => e.id === selectedId) ?? null;

  // ── undo and redo ──
  const past = useRef<CertificateDesign[]>([]);
  const future = useRef<CertificateDesign[]>([]);
  const lastKey = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });
  const [, setTick] = useState(0);
  const apply = useCallback(
    (next: CertificateDesign, key?: string) => {
      const now = Date.now();
      // Typing in one box, or dragging one slider, is one step to undo.
      const sameStep = !!key && lastKey.current.key === key && now - lastKey.current.at < COALESCE_MS;
      if (!sameStep) {
        past.current.push(design);
        if (past.current.length > HISTORY) past.current.shift();
      }
      future.current = [];
      lastKey.current = { key: key ?? null, at: now };
      setTick((t) => t + 1);
      onChange(next);
    },
    [design, onChange],
  );
  const commit = useCallback((next: CertificateLayout, key?: string) => apply({ ...design, layout: next }, key), [apply, design]);
  const undo = useCallback(() => {
    const previous = past.current.pop();
    if (!previous) return;
    future.current.push(design);
    lastKey.current = { key: null, at: 0 };
    setTick((t) => t + 1);
    onChange(previous);
  }, [design, onChange]);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(design);
    lastKey.current = { key: null, at: 0 };
    setTick((t) => t + 1);
    onChange(next);
  }, [design, onChange]);

  // ── the drawing, and moving a piece inside it while dragging ──
  const frame = useRef<HTMLIFrameElement | null>(null);
  const onFrame = useCallback((node: HTMLIFrameElement | null) => {
    frame.current = node;
  }, []);
  const moveInDrawing = (id: string, box: Box) => {
    const node = frame.current?.contentDocument?.querySelector<HTMLElement>(`[data-el="${id}"]`);
    if (!node) return;
    node.style.left = `${(box.x / page.width) * 100}%`;
    node.style.top = `${(box.y / page.height) * 100}%`;
    node.style.width = `${(box.w / page.width) * 100}%`;
    node.style.height = `${(box.h / page.height) * 100}%`;
  };

  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const pointOf = (e: React.PointerEvent) => {
    const rect = sheet.current!.getBoundingClientRect();
    return { px: ((e.clientX - rect.left) / rect.width) * 100, py: ((e.clientY - rect.top) / rect.height) * 100, scale: rect.width / page.width };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const { px, py, scale } = pointOf(e);
    const handle = (e.target as HTMLElement).dataset.handle as Handle | undefined;
    const piece = handle && selected ? selected : pieceAt(layout, px, py, page.width / page.height);
    sheet.current?.focus({ preventScroll: true });
    if (!piece) {
      setSelectedId(null);
      return;
    }
    setSelectedId(piece.id);
    drag.current = { id: piece.id, mode: handle ?? 'move', startX: e.clientX, startY: e.clientY, start: boxOf(piece, page), scale, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) {
      const { px, py } = pointOf(e);
      const under = pieceAt(layout, px, py, page.width / page.height);
      if ((under?.id ?? null) !== hoverId) setHoverId(under?.id ?? null);
      return;
    }
    const dx = (e.clientX - d.startX) / d.scale;
    const dy = (e.clientY - d.startY) / d.scale;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 2 / d.scale) return;
    d.moved = true;
    const piece = layout.elements.find((p) => p.id === d.id);
    if (!piece) return;
    let box: Box = d.mode === 'move' ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy } : resizeBox(d.start, d.mode, dx, dy, e.shiftKey);
    let lines = { x: [] as number[], y: [] as number[] };
    // Alt (or ⌘) lets a piece sit just off a guide.
    if (!e.altKey && !e.metaKey) {
      const others = layout.elements.filter((p) => p.id !== d.id).map((p) => boxOf(p, page));
      const snapped = snapBox(box, guidesFor({ w: page.width, h: page.height }, others), SNAP_SCREEN_PX / d.scale, d.mode);
      box = snapped.box;
      lines = snapped.lines;
    }
    if (d.mode === 'move') {
      box = { ...box, x: Math.min(Math.max(0, box.x), page.width - box.w), y: Math.min(Math.max(0, box.y), page.height - box.h) };
    }
    moveInDrawing(d.id, box);
    setLive({ id: d.id, box, lines });
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.moved && live && live.id === d.id) commit(changePiece(layout, d.id, placeOf(live.box, page)));
    setLive(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (!selected) return;
    const step = e.shiftKey ? 2 : 0.25;
    const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (move[e.key]) {
      e.preventDefault();
      commit(nudgePiece(layout, selected.id, move[e.key][0], move[e.key][1]), `nudge:${selected.id}`);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      commit(removePiece(layout, selected.id));
      setSelectedId(null);
    } else if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      copySelected();
    } else if (e.key === 'Escape') {
      setSelectedId(null);
    }
  };

  // A piece that undo removed is no longer selected.
  useEffect(() => {
    if (selectedId && !layout.elements.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [layout, selectedId]);

  // ── adding, copying, uploading ──
  const full = layout.elements.length >= MAX_PIECES;
  const add = (kind: NewPieceKind) => {
    if (full) return notify(`A certificate can hold up to ${MAX_PIECES} pieces. Delete one first.`, 'error');
    const piece = newPiece(kind, newPieceId(layout));
    commit(addPiece(layout, piece));
    setSelectedId(piece.id);
    sheet.current?.focus({ preventScroll: true });
  };
  function copySelected() {
    if (!selected) return;
    if (full) return notify(`A certificate can hold up to ${MAX_PIECES} pieces. Delete one first.`, 'error');
    const id = newPieceId(layout);
    commit(duplicatePiece(layout, selected.id, id));
    setSelectedId(id);
  }
  const fileInput = useRef<HTMLInputElement>(null);
  // The picture goes into the selected picture piece, or becomes a new piece.
  const uploadInto = useRef<string | null>(null);
  const pickFile = (intoId: string | null) => {
    uploadInto.current = intoId;
    fileInput.current?.click();
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!uploadInto.current && full) return notify(`A certificate can hold up to ${MAX_PIECES} pieces. Delete one first.`, 'error');
    setUploading(true);
    try {
      const { path } = await uploadCertificatePicture(file);
      if (uploadInto.current) {
        commit(changePiece(layout, uploadInto.current, { source: 'upload', path }));
      } else {
        const piece = uploadedPiece(newPieceId(layout), path);
        commit(addPiece(layout, piece));
        setSelectedId(piece.id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The picture could not be saved', 'error');
    } finally {
      setUploading(false);
    }
  };

  // ── what the sheet draws ──
  const pct = (box: Box) => ({
    left: `${(box.x / page.width) * 100}%`,
    top: `${(box.y / page.height) * 100}%`,
    width: `${(box.w / page.width) * 100}%`,
    height: `${(box.h / page.height) * 100}%`,
  });
  const selectedBox = selected ? (live && live.id === selected.id ? live.box : boxOf(selected, page)) : null;
  const hovered = hoverId && hoverId !== selectedId && !live ? layout.elements.find((p) => p.id === hoverId) : null;
  const handles: Handle[] = selected?.type === 'line' ? ['e', 'w'] : ALL_HANDLES;
  const groups = useMemo(() => {
    const out: { group: string; items: typeof NEW_PIECES }[] = [];
    for (const item of NEW_PIECES) {
      const found = out.find((g) => g.group === item.group);
      if (found) found.items.push(item);
      else out.push({ group: item.group, items: [item] });
    }
    return out;
  }, []);
  const change = (patch: Partial<CertificatePiece>, key?: string) => selected && commit(changePiece(layout, selected.id, patch), key ? `${key}:${selected.id}` : undefined);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <div className="flex gap-1.5">
          <ToolButton label="Undo" disabled={past.current.length === 0} onClick={undo} icon={ArrowUturnLeftIcon} />
          <ToolButton label="Redo" disabled={future.current.length === 0} onClick={redo} icon={ArrowUturnRightIcon} />
        </div>
        <p className="text-xs text-slate-500">
          Drag a piece to move it, a corner to resize it. Arrow keys nudge, Delete removes. Pink lines show where it lines up.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[176px_minmax(0,1fr)_288px]">
        {/* what can be added */}
        <div className="flex min-w-0 flex-col gap-4 border-b border-slate-200 p-3 lg:border-b-0 lg:border-r">
          {groups.map((g) => (
            <div key={g.group} className="min-w-0">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{g.group}</div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
                {g.items.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => add(item.kind)}
                    className="truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-sm text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                  >
                    {item.label}
                  </button>
                ))}
                {g.group === 'Pictures' && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => pickFile(null)}
                    className="inline-flex items-center gap-1.5 truncate rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1.5 text-left text-sm text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:opacity-60"
                  >
                    <ArrowUpTrayIcon className="h-4 w-4 shrink-0" aria-hidden="true" /> {uploading ? 'Uploading' : 'Your picture'}
                  </button>
                )}
              </div>
            </div>
          ))}
          <input ref={fileInput} type="file" accept={UPLOAD_TYPES} className="hidden" onChange={onFile} aria-hidden="true" tabIndex={-1} />
        </div>

        {/* the page */}
        <div className="min-w-0 bg-slate-100 p-3 sm:p-5">
          <div className="mx-auto" style={{ maxWidth: design.layout?.orientation === 'portrait' ? 520 : undefined }}>
            <CertificatePreview request={{ design }} debounceMs={60} onFrame={onFrame} label={`Free layout of ${name || 'the certificate'}`}>
              <div
                ref={sheet}
                tabIndex={0}
                role="application"
                aria-label={`Certificate page with ${layout.elements.length} pieces. ${selected ? `${pieceName(selected)} is selected.` : 'Click a piece to select it.'}`}
                data-testid="free-layout-sheet"
                className="absolute inset-0 z-[5] touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500"
                style={{ cursor: live ? 'grabbing' : hovered || (hoverId && hoverId === selectedId) ? 'move' : 'default' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onPointerLeave={() => !drag.current && setHoverId(null)}
                onKeyDown={onKeyDown}
              >
                {hovered && <div className="pointer-events-none absolute outline-dashed outline-1 outline-slate-400" style={pct(boxOf(hovered, page))} />}
                {selectedBox && (
                  <div className="pointer-events-none absolute outline outline-[1.5px] outline-cyan-600" style={pct(selectedBox)}>
                    {handles.map((h) => (
                      <span
                        key={h}
                        data-handle={h}
                        className="pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-[1.5px] border-cyan-600 bg-white"
                        style={HANDLE_AT[h]}
                      />
                    ))}
                  </div>
                )}
                {live?.lines.x.map((x, i) => (
                  <div key={`x${i}`} className="pointer-events-none absolute bottom-0 top-0 w-px" style={{ left: `${(x / page.width) * 100}%`, backgroundColor: GUIDE }} />
                ))}
                {live?.lines.y.map((y, i) => (
                  <div key={`y${i}`} className="pointer-events-none absolute left-0 right-0 h-px" style={{ top: `${(y / page.height) * 100}%`, backgroundColor: GUIDE }} />
                ))}
              </div>
            </CertificatePreview>
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
            <span>
              {PAPER_LABEL[design.paper]}, {layout.orientation}
            </span>
            <span>
              {layout.elements.length} of {MAX_PIECES} pieces · sample student
            </span>
          </div>
        </div>

        {/* the selected piece, or the page */}
        <div className="min-w-0 border-t border-slate-200 lg:border-l lg:border-t-0">
          {selected ? (
            <PiecePanel
              key={selected.id}
              piece={selected}
              design={design}
              setup={setup}
              points={points}
              uploading={uploading}
              onChange={change}
              onUpload={() => pickFile(selected.id)}
              onCentre={() => commit(centrePiece(layout, selected.id))}
              onRestack={(direction) => commit(restackPiece(layout, selected.id, direction))}
              onCopy={copySelected}
              onRemove={() => {
                commit(removePiece(layout, selected.id));
                setSelectedId(null);
              }}
            />
          ) : (
            <PagePanel design={design} setup={setup} onChange={(patch, key) => apply({ ...design, ...patch }, key)} onLayout={(patch) => commit({ ...layout, ...patch })} />
          )}
        </div>
      </div>
    </div>
  );
}

function ToolButton({ label, onClick, disabled, icon: Icon }: { label: string; onClick: () => void; disabled?: boolean; icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  );
}

/** A piece's colour: the design's text colour or accent (which follow the page's), or one of its own. */
function ColorPick({ value, design, onChange, none = false, label }: { value: CertificateColorRef; design: CertificateDesign; onChange: (v: CertificateColorRef) => void; none?: boolean; label: string }) {
  const options: { value: CertificateColorRef; label: string; color: string }[] = [
    { value: 'text', label: 'Text colour', color: design.color },
    { value: 'accent', label: 'Accent', color: design.accent },
  ];
  const own = isHexColor(value) ? value : null;
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {none && (
        <button
          type="button"
          aria-pressed={value === 'none'}
          onClick={() => onChange('none')}
          className={`rounded-lg border px-2.5 py-1 text-sm ${value === 'none' ? 'border-cyan-600 bg-cyan-50 font-semibold text-cyan-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'}`}
        >
          None
        </button>
      )}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.label}
          aria-label={`${label}: ${o.label}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-8 w-8 rounded-full border-2 border-white transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 ${
            value === o.value ? 'shadow-[0_0_0_2px_#0891b2]' : 'shadow-[0_0_0_1px_#cbd5e1] hover:shadow-[0_0_0_2px_#94a3b8]'
          }`}
          style={{ backgroundColor: o.color }}
        />
      ))}
      <input
        type="color"
        aria-label={`${label}: any colour`}
        title="Any colour"
        value={own ?? design.color}
        onChange={(e) => onChange(e.target.value)}
        className={`h-9 w-9 cursor-pointer rounded-lg border bg-white p-0.5 ${own ? 'border-cyan-600 ring-1 ring-cyan-600' : 'border-slate-300'}`}
      />
    </div>
  );
}

function Slider({ id, value, min, max, step, onChange, readout }: { id: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; readout: string }) {
  return (
    <div className="flex items-center gap-3">
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1 accent-cyan-600" />
      <output htmlFor={id} className="w-14 shrink-0 text-right text-xs tabular-nums text-slate-500">
        {readout}
      </output>
    </div>
  );
}

interface PiecePanelProps {
  piece: CertificatePiece;
  design: CertificateDesign;
  setup: CertificateSetup;
  points: number;
  uploading: boolean;
  onChange: (patch: Partial<CertificatePiece>, key?: string) => void;
  onUpload: () => void;
  onCentre: () => void;
  onRestack: (direction: 'forward' | 'back') => void;
  onCopy: () => void;
  onRemove: () => void;
}

function PiecePanel({ piece, design, setup, points, uploading, onChange, onUpload, onCentre, onRestack, onCopy, onRemove }: PiecePanelProps) {
  const body = useRef<HTMLTextAreaElement>(null);
  const addBlank = (key: string) => {
    if (piece.type !== 'text') return;
    const el = body.current;
    const [from, to] = el ? [el.selectionStart ?? piece.text.length, el.selectionEnd ?? piece.text.length] : [piece.text.length, piece.text.length];
    const blank = `{${key}}`;
    onChange({ text: (piece.text.slice(0, from) + blank + piece.text.slice(to)).slice(0, 400) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(from + blank.length, from + blank.length);
    });
  };
  const missing =
    piece.type === 'image' &&
    ((piece.source === 'logo' && !setup.has.logo) || (piece.source === 'signature' && !setup.has.principalSignature) || (piece.source === 'stamp' && !setup.has.stamp));

  return (
    <div className="flex flex-col gap-5 p-4">
      <h2 className="truncate text-sm font-semibold text-slate-900">{pieceName(piece)}</h2>

      {piece.type === 'text' && (
        <>
          <Group label="What it says" htmlFor="piece-text" hint="A blank is filled in for each student. A piece whose blank is empty for a student is left off their certificate.">
            <textarea id="piece-text" ref={body} className={textareaClass} rows={2} maxLength={400} value={piece.text} onChange={(e) => onChange({ text: e.target.value }, 'text')} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LAYOUT_BLANKS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => addBlank(b.key)}
                  className="rounded-full border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-solid hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                >
                  {b.label}
                </button>
              ))}
            </div>
          </Group>
          <Group label="Lettering">
            <Segmented
              value={piece.font}
              options={(setup.options.textFonts ?? (['classic', 'modern', 'elegant', 'script'] as CertificateTextFont[])).map((f) => ({ value: f, label: FONT_LABEL[f] }))}
              onChange={(v) => onChange({ font: v })}
            />
          </Group>
          <Group label="Size" htmlFor="piece-size">
            <Slider id="piece-size" value={piece.size} min={0.6} max={12} step={0.05} onChange={(v) => onChange({ size: v }, 'size')} readout={`${Math.round(piece.size * points)} pt`} />
          </Group>
          <Group label="Style">
            <div className="flex flex-wrap gap-1.5">
              <Pill on={piece.bold} onClick={() => onChange({ bold: !piece.bold })} label="Bold" />
              <Pill on={piece.italic} onClick={() => onChange({ italic: !piece.italic })} label="Italic" />
              <Pill on={piece.caps} onClick={() => onChange({ caps: !piece.caps })} label="Capitals" />
            </div>
          </Group>
          <Group label="Line up">
            <Segmented
              value={piece.align}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'center', label: 'Centre' },
                { value: 'right', label: 'Right' },
              ]}
              onChange={(v) => onChange({ align: v })}
            />
          </Group>
          <Group label="Colour">
            <ColorPick label="Colour" value={piece.color} design={design} onChange={(v) => onChange({ color: v }, 'color')} />
          </Group>
          <Toggle id="piece-fit" checked={piece.fit} onChange={(v) => onChange({ fit: v })} label="Keep on one line (a long name is set smaller)" />
        </>
      )}

      {piece.type === 'image' && (
        <>
          <Group label="Which picture" hint={missing ? 'Nothing is on file for this yet, so it prints empty. Add it in School Assets.' : undefined}>
            <Segmented
              value={piece.source === 'upload' ? ('' as 'logo') : piece.source}
              options={[
                { value: 'logo' as const, label: 'Logo' },
                { value: 'signature' as const, label: 'Signature' },
                { value: 'stamp' as const, label: 'Stamp' },
              ]}
              onChange={(v) => onChange({ source: v, path: undefined })}
            />
            <div className="mt-2">
              <Button variant="secondary" className="!px-3 !py-1.5" loading={uploading} onClick={onUpload}>
                {!uploading && <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />} {piece.source === 'upload' ? 'Replace your picture' : 'Use your own picture'}
              </Button>
            </div>
          </Group>
          <Group label="In its box">
            <Segmented
              value={piece.fit}
              options={[
                { value: 'contain', label: 'Fit inside' },
                { value: 'cover', label: 'Fill the box' },
              ]}
              onChange={(v) => onChange({ fit: v })}
            />
          </Group>
        </>
      )}

      {piece.type === 'line' && (
        <>
          <Group label="Thickness" htmlFor="piece-thick">
            <Slider id="piece-thick" value={piece.thick} min={0.03} max={2} step={0.01} onChange={(v) => onChange({ thick: v }, 'thick')} readout={`${(piece.thick * points).toFixed(1)} pt`} />
          </Group>
          <Group label="Colour">
            <ColorPick label="Colour" value={piece.color} design={design} onChange={(v) => onChange({ color: v }, 'color')} />
          </Group>
        </>
      )}

      {piece.type === 'box' && (
        <>
          <Group label="Border" htmlFor="piece-thick" hint="Slide to nothing for a box with no border.">
            <Slider id="piece-thick" value={piece.thick} min={0} max={3} step={0.01} onChange={(v) => onChange({ thick: v }, 'thick')} readout={piece.thick === 0 ? 'None' : `${(piece.thick * points).toFixed(1)} pt`} />
          </Group>
          <Group label="Border colour">
            <ColorPick label="Border colour" value={piece.color} design={design} onChange={(v) => onChange({ color: v }, 'color')} />
          </Group>
          <Group label="Filled with">
            <ColorPick label="Fill" none value={piece.fill} design={design} onChange={(v) => onChange({ fill: v }, 'fill')} />
          </Group>
        </>
      )}

      <hr className="border-slate-200" />
      <Group label="Place">
        <div className="flex flex-wrap gap-1.5">
          <Pill onClick={onCentre} label="Centre across" />
          <Pill onClick={() => onRestack('forward')} label="Bring forward" />
          <Pill onClick={() => onRestack('back')} label="Send back" />
        </div>
      </Group>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className="!px-3 !py-1.5" onClick={onCopy}>
          <DocumentDuplicateIcon className="h-4 w-4" aria-hidden="true" /> Duplicate
        </Button>
        <Button variant="secondary" className="!border-rose-200 !px-3 !py-1.5 !text-rose-700 hover:!bg-rose-50" onClick={onRemove}>
          <TrashIcon className="h-4 w-4" aria-hidden="true" /> Delete
        </Button>
      </div>
    </div>
  );
}

function Pill({ label, onClick, on }: { label: string; onClick: () => void; on?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...(on === undefined ? {} : { 'aria-pressed': on })}
      className={`rounded-lg border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
        on ? 'border-cyan-600 bg-cyan-50 font-semibold text-cyan-700' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
      }`}
    >
      {label}
    </button>
  );
}

function PagePanel({
  design,
  setup,
  onChange,
  onLayout,
}: {
  design: CertificateDesign;
  setup: CertificateSetup;
  onChange: (patch: Partial<CertificateDesign>, key?: string) => void;
  onLayout: (patch: Partial<CertificateLayout>) => void;
}) {
  const layout = design.layout as CertificateLayout;
  return (
    <div className="flex flex-col gap-5 p-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">The page</h2>
        <p className="mt-1 text-xs text-slate-500">Click a piece on the certificate to change it, or add one from the left.</p>
      </div>
      <Group label="Paper">
        <Segmented value={design.paper} options={setup.options.papers.map((p) => ({ value: p, label: PAPER_LABEL[p] }))} onChange={(v) => onChange({ paper: v })} />
      </Group>
      <Group label="Direction" hint="Pieces keep their place on the page when it turns.">
        <Segmented
          value={layout.orientation}
          options={[
            { value: 'landscape', label: 'Landscape' },
            { value: 'portrait', label: 'Portrait' },
          ]}
          onChange={(v) => onLayout({ orientation: v })}
        />
      </Group>
      <Group label="Text colour" hint="Every piece set to the text colour follows this.">
        <Swatches value={design.color} options={withSuggested(TEXT_COLORS, setup.suggested?.color, 'From your logo')} onChange={(v) => onChange({ color: v }, 'page-color')} custom="Any text colour" />
      </Group>
      <Group label="Accent">
        <Swatches value={design.accent} options={withSuggested(ACCENT_COLORS, setup.suggested?.accent, 'From your logo')} onChange={(v) => onChange({ accent: v }, 'page-accent')} custom="Any accent colour" />
      </Group>
      <hr className="border-slate-200" />
      <Group label="The date blank prints">
        <Segmented
          value={design.dateFixed ? 'fixed' : 'printed'}
          options={[
            { value: 'printed', label: 'The day it is printed' },
            { value: 'fixed', label: 'A date I choose' },
          ]}
          onChange={(v) => onChange({ dateFixed: v === 'fixed' ? design.dateFixed || todayIso() : '' })}
        />
        {design.dateFixed && (
          <input
            type="date"
            aria-label="The date on the certificate"
            className={`${inputClass} mt-2 max-w-52`}
            value={design.dateFixed}
            onChange={(e) => e.target.value && onChange({ dateFixed: e.target.value })}
          />
        )}
        <div className="mt-2">
          <Segmented value={design.dateFormat} options={setup.options.dateFormats.map((f) => ({ value: f, label: DATE_FORMAT_LABEL[f] }))} onChange={(v) => onChange({ dateFormat: v })} />
        </div>
      </Group>
    </div>
  );
}
