'use client';

import { useRef } from 'react';
import { beginStroke, extendStroke, SHEET, type SignatureDraft } from '@/lib/formSignature';
import { Strokes, TYPED_SIGNATURE } from '../SignatureDrawing';

interface Props {
  value: SignatureDraft;
  onChange: (update: (d: SignatureDraft) => SignatureDraft) => void;
  labelledBy: string;
  inputId: string;
}

// Sign with a finger or a mouse, or type a name (the way in for a keyboard or
// a screen reader). Either way the full name is typed underneath.
export default function SignatureField({ value, onChange, labelledBy, inputId }: Props) {
  const drawing = useRef(false);
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SHEET.width, ((e.clientY - box.top) / box.height) * SHEET.height] as const;
  };
  const typed = value.method === 'typed';

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-labelledby={labelledBy} className="inline-flex rounded-lg bg-slate-100 p-1">
        {([['drawn', 'Draw it'], ['typed', 'Type it']] as const).map(([method, name]) => (
          <label
            key={method}
            className={`flex min-h-9 cursor-pointer items-center rounded-md px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-cyan-500 ${value.method === method ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            <input type="radio" className="sr-only" checked={value.method === method} onChange={() => onChange((d) => ({ ...d, method }))} />
            {name}
          </label>
        ))}
      </div>

      {typed ? (
        <div className="flex min-h-24 items-end overflow-hidden rounded-xl border border-slate-300 bg-white px-4 pb-3" aria-hidden="true">
          <span className={`w-full truncate border-b border-slate-300 pb-1 ${TYPED_SIGNATURE}`}>{value.name || '\u00a0'}</span>
        </div>
      ) : (
        <div className="relative rounded-xl border border-slate-300 bg-white">
          <svg
            data-testid="signature-pad"
            role="img"
            aria-label={value.strokes.length > 0 ? 'Your drawn signature' : 'Box to draw your signature in. To use a keyboard, choose Type it.'}
            viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
            className="block h-auto w-full cursor-crosshair touch-none select-none"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drawing.current = true;
              const [x, y] = at(e);
              onChange((d) => ({ ...d, strokes: beginStroke(d.strokes, x, y) }));
            }}
            onPointerMove={(e) => {
              if (!drawing.current || !e.isPrimary) return;
              const [x, y] = at(e);
              onChange((d) => ({ ...d, strokes: extendStroke(d.strokes, x, y) }));
            }}
            onPointerUp={() => { drawing.current = false; }}
            onPointerCancel={() => { drawing.current = false; }}
          >
            <line x1={30} x2={SHEET.width - 30} y1={SHEET.height - 45} y2={SHEET.height - 45} stroke="#cbd5e1" strokeWidth={2} />
            <Strokes strokes={value.strokes} />
          </svg>
          {value.strokes.length === 0 ? (
            <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-xs text-slate-400">Sign above the line</span>
          ) : (
            <button
              type="button"
              onClick={() => onChange((d) => ({ ...d, strokes: [] }))}
              className="absolute right-1 top-1 min-h-9 cursor-pointer rounded-lg px-3 text-sm font-medium text-cyan-700 hover:bg-cyan-50"
            >
              Clear
            </button>
          )}
        </div>
      )}

      <div>
        <label htmlFor={inputId} className="mb-1 block text-sm text-slate-600">Your full name</label>
        <input
          id={inputId}
          type="text"
          autoComplete="name"
          maxLength={200}
          value={value.name}
          onChange={(e) => onChange((d) => ({ ...d, name: e.target.value }))}
          className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
      </div>
      <p className="text-xs text-slate-500">By signing you agree to this form as it reads on this page. The date and time are added when you submit.</p>
    </div>
  );
}
