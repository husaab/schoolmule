import { strokePath } from '@/lib/formSignature';
import type { SignatureDrawing as Drawing } from '@/services/types/registration';

/** Pen strokes, the same on the pad and on the response. */
export function Strokes({ strokes }: { strokes: number[][] }) {
  return (
    <g fill="none" stroke="#0f172a" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      {strokes.map((s, i) => <path key={i} d={strokePath(s)} />)}
    </g>
  );
}

/** A typed signature's lettering. */
export const TYPED_SIGNATURE = 'text-3xl text-slate-900 [font-family:"Snell_Roundhand","Segoe_Script","Dancing_Script",cursive]';

export default function SignatureDrawing({ drawing, label }: { drawing: Drawing; label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${drawing.width} ${drawing.height}`} className="h-auto w-full max-w-sm">
      <Strokes strokes={drawing.strokes} />
    </svg>
  );
}
