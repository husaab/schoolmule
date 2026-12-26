// src/lib/media/corner.ts
// Where the upload panel and the Undo message sit along the bottom, clear of
// Muley's button or panel wherever that is. Pure.

export interface Rect { left: number; top: number; right: number; bottom: number }
export interface CornerInput {
  screen: { width: number; height: number }
  /** Where the page starts: the edge of a docked sidebar. */
  pageLeft: number
  side: 'left' | 'right'
  width: number
  /** The tallest it gets. */
  height: number
  /** What already stands under it at the bottom. */
  above: number
  muley: Rect | null
}
const GAP = 12

export function cornerPlace({ screen, pageLeft, side, width, height, above, muley }: CornerInput): { left: number; width: number; bottom: number } {
  const phone = screen.width < 640
  const edge = phone ? GAP : 16
  const from = pageLeft + edge
  const to = screen.width - edge
  const wide = phone ? to - from : Math.min(width, to - from)
  const bottom = above + edge
  const start = side === 'left' ? from : to - wide
  const inTheWay = muley
    && muley.left < start + wide + GAP && muley.right > start - GAP
    && muley.bottom > screen.height - bottom - height - GAP && muley.top < screen.height - bottom + GAP
  if (!inTheWay) return { left: start, width: wide, bottom }
  // Beside it, on whichever side has more room; a phone's gets narrower instead.
  const before = muley.left - GAP - from
  const after = to - (muley.right + GAP)
  const room = Math.max(before, after)
  if (room >= wide || (phone && height <= 90 && room >= 200)) {
    const w = Math.min(wide, room)
    return { left: before >= after ? muley.left - GAP - w : muley.right + GAP, width: w, bottom }
  }
  // No room beside it: over it, unless that would leave the screen.
  const over = screen.height - muley.top + GAP
  return over + 120 < screen.height ? { left: start, width: wide, bottom: over } : { left: start, width: wide, bottom }
}
