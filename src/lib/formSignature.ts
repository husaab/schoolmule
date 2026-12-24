// src/lib/formSignature.ts
// A drawn signature as pen strokes on a fixed-size sheet, so it looks the same
// on the phone it was drawn on and the computer it is read on. Pure.
import type { SignatureAnswer } from '@/services/types/registration'

export const SHEET = { width: 600, height: 220 }
/** Points nearer than this to the last one add nothing. */
const MIN_STEP = 2
const MAX_POINTS = 15000

const round = (n: number) => Math.round(n * 10) / 10

/** The strokes with a new one begun at a point. */
export const beginStroke = (strokes: number[][], x: number, y: number): number[][] => [...strokes, [round(x), round(y)]]

/** The strokes with the last one carried on to a point, kept on the sheet. */
export function extendStroke(strokes: number[][], x: number, y: number): number[][] {
  const last = strokes[strokes.length - 1]
  if (!last || strokes.reduce((n, s) => n + s.length / 2, 0) >= MAX_POINTS) return strokes
  const px = Math.min(Math.max(x, 0), SHEET.width)
  const py = Math.min(Math.max(y, 0), SHEET.height)
  if (Math.hypot(px - last[last.length - 2], py - last[last.length - 1]) < MIN_STEP) return strokes
  return [...strokes.slice(0, -1), [...last, round(px), round(py)]]
}

/** One stroke as an SVG path; a single tap is a dot. */
export function strokePath(points: number[]): string {
  if (points.length < 4) return `M${points[0]} ${points[1]}l0.1 0`
  let d = `M${points[0]} ${points[1]}`
  for (let i = 2; i < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`
  return d
}

const inkLength = (strokes: number[][]): number =>
  strokes.reduce((sum, s) => {
    let length = 0
    for (let i = 2; i < s.length; i += 2) length += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1])
    return sum + length
  }, 0)

export interface SignatureDraft {
  method: 'drawn' | 'typed'
  name: string
  strokes: number[][]
}

export const EMPTY_SIGNATURE: SignatureDraft = { method: 'drawn', name: '', strokes: [] }

/** Whether anything has been entered at all. */
export const signatureStarted = (d: SignatureDraft): boolean => d.name.trim() !== '' || (d.method === 'drawn' && d.strokes.length > 0)

/** Why a signature isn't ready to send, or null. */
export function signatureProblem(draft: SignatureDraft, required: boolean): string | null {
  if (!signatureStarted(draft)) return required ? 'Your signature is required' : null
  // A stray tap is not a signature (the server's rule too).
  if (draft.method === 'drawn' && inkLength(draft.strokes) < SHEET.width * 0.05) return 'Sign in the box, or type your name instead'
  if (!draft.name.trim()) return 'Type your full name'
  return null
}

/** The signature as it is sent, or null when left empty. */
export function signatureAnswer(draft: SignatureDraft): SignatureAnswer | null {
  if (!signatureStarted(draft)) return null
  const name = draft.name.trim()
  return draft.method === 'typed' ? { name, method: 'typed' } : { name, method: 'drawn', drawing: { ...SHEET, strokes: draft.strokes } }
}
