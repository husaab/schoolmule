// Where Muley's round button sits, and whether it is tucked away. A person
// drags it anywhere; let go, it snaps to the nearer side of the page at the
// height it was dropped, so it never ends up over the middle of a page. The
// left side is beside a docked sidebar, never under it. The height is kept as
// a share of the way from its lowest spot (0, the corner it starts in) to its
// highest (1), so it stays put when the window changes size.
// Tucked, it is a thin tab on that edge at the same height, until pressed.
// Remembered per person on the device (hooks/useMuleyLauncher). Copied to the
// app.

export type LauncherSide = 'left' | 'right'
export type LauncherSpot = { side: LauncherSide; lift: number; tucked: boolean }

export const DEFAULT_LAUNCHER: LauncherSpot = { side: 'right', lift: 0, tucked: false }

/** How far a press has to move before it is a drag and not a press. */
export const LAUNCHER_DRAG_SLOP = 6

export const launcherKey = (userId: string | null | undefined): string => `sm.muleyLauncher:${userId ?? ''}`

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

export const readLauncher = (raw: string | null | undefined): LauncherSpot => {
  let saved: unknown
  try {
    saved = raw ? JSON.parse(raw) : null
  } catch {
    return DEFAULT_LAUNCHER
  }
  if (!saved || typeof saved !== 'object') return DEFAULT_LAUNCHER
  const { side, lift, tucked } = saved as Record<string, unknown>
  return {
    side: side === 'left' ? 'left' : 'right',
    lift: typeof lift === 'number' && Number.isFinite(lift) ? clamp(lift, 0, 1) : 0,
    tucked: tucked === true,
  }
}

export const writeLauncher = (spot: LauncherSpot): string => JSON.stringify(spot)

/**
 * The screen, where the page starts on it (the right edge of a docked sidebar,
 * else 0), the button's size, and the gaps it keeps from each edge (the bottom
 * gap is its starting corner's).
 */
export type LauncherArea = { left: number; width: number; height: number; size: number; edge: number; top: number; bottom: number }

/** The lowest and highest the button's top may be. */
const track = (area: LauncherArea) => {
  const low = area.height - area.bottom - area.size
  return { low, high: Math.min(area.top, low) }
}

/** The button's top-left corner for a side and height. */
export const placeLauncher = (spot: Pick<LauncherSpot, 'side' | 'lift'>, area: LauncherArea): { x: number; y: number } => {
  const { low, high } = track(area)
  return {
    x: spot.side === 'left' ? area.left + area.edge : area.width - area.edge - area.size,
    y: Math.round(low - clamp(spot.lift, 0, 1) * (low - high)),
  }
}

/** Where a button let go with its top-left corner at (x, y) settles. */
export const dropLauncher = (x: number, y: number, area: LauncherArea): Pick<LauncherSpot, 'side' | 'lift'> => {
  const { low, high } = track(area)
  const lift = low > high ? clamp((low - y) / (low - high), 0, 1) : 0
  return { side: x + area.size / 2 < (area.left + area.width) / 2 ? 'left' : 'right', lift: Math.round(lift * 10_000) / 10_000 }
}
