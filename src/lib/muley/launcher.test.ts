import { describe, expect, it } from 'vitest'
import { DEFAULT_LAUNCHER, dropLauncher, launcherKey, placeLauncher, readLauncher, writeLauncher, type LauncherArea } from './launcher'

// A 1000 x 800 screen with no sidebar, a 64-point button, 24 points from every edge.
const AREA: LauncherArea = { left: 0, width: 1000, height: 800, size: 64, edge: 24, top: 24, bottom: 24 }
// The same screen with a 288-point sidebar docked at the left: the page starts beside it.
const DOCKED: LauncherArea = { ...AREA, left: 288 }

describe('the remembered spot', () => {
  it('starts at the bottom right, shown', () => {
    expect(readLauncher(null)).toEqual({ side: 'right', lift: 0, tucked: false })
    expect(DEFAULT_LAUNCHER).toEqual({ side: 'right', lift: 0, tucked: false })
  })

  it('reads back what was written', () => {
    const spot = { side: 'left', lift: 0.4, tucked: true } as const
    expect(readLauncher(writeLauncher(spot))).toEqual(spot)
  })

  it('falls back on anything it cannot read', () => {
    expect(readLauncher('not json')).toEqual(DEFAULT_LAUNCHER)
    expect(readLauncher('"left"')).toEqual(DEFAULT_LAUNCHER)
    expect(readLauncher(JSON.stringify({ side: 'top', lift: 'high', tucked: 'yes' }))).toEqual(DEFAULT_LAUNCHER)
  })

  it('keeps a height between the bottom and the top', () => {
    expect(readLauncher(JSON.stringify({ side: 'left', lift: 1.7 })).lift).toBe(1)
    expect(readLauncher(JSON.stringify({ side: 'left', lift: -2 })).lift).toBe(0)
  })

  it('is kept per person', () => {
    expect(launcherKey('u1')).toBe('sm.muleyLauncher:u1')
    expect(launcherKey(null)).not.toBe(launcherKey('u1'))
  })
})

describe('placing the button', () => {
  it('sits at the bottom right by default', () => {
    expect(placeLauncher({ side: 'right', lift: 0 }, AREA)).toEqual({ x: 912, y: 712 })
  })

  it('goes up the left edge as it is lifted', () => {
    expect(placeLauncher({ side: 'left', lift: 1 }, AREA)).toEqual({ x: 24, y: 24 })
    expect(placeLauncher({ side: 'left', lift: 0.5 }, AREA)).toEqual({ x: 24, y: 368 })
  })

  it('stays on a screen too short for it to move', () => {
    const short = { ...AREA, height: 100 }
    expect(placeLauncher({ side: 'right', lift: 1 }, short)).toEqual({ x: 912, y: 12 })
    expect(dropLauncher(500, 0, short)).toEqual({ side: 'right', lift: 0 })
  })
})

describe('dropping the button', () => {
  it('snaps to the nearer side, at the height it was let go', () => {
    expect(dropLauncher(100, 368, AREA)).toEqual({ side: 'left', lift: 0.5 })
    expect(dropLauncher(600, 712, AREA)).toEqual({ side: 'right', lift: 0 })
  })

  it('goes by the middle of the button, not its corner', () => {
    expect(dropLauncher(460, 368, AREA).side).toBe('left')
    expect(dropLauncher(470, 368, AREA).side).toBe('right')
  })

  it('never leaves the screen', () => {
    expect(dropLauncher(-300, 2000, AREA)).toEqual({ side: 'left', lift: 0 })
    expect(dropLauncher(1400, -90, AREA)).toEqual({ side: 'right', lift: 1 })
  })

  it('keeps the left side beside a docked sidebar, never under it', () => {
    expect(placeLauncher({ side: 'left', lift: 0 }, DOCKED)).toEqual({ x: 312, y: 712 })
    expect(placeLauncher({ side: 'right', lift: 0 }, DOCKED)).toEqual({ x: 912, y: 712 })
    // The middle of the page, not of the screen, decides the side.
    expect(dropLauncher(600, 400, DOCKED).side).toBe('left')
    expect(dropLauncher(620, 400, DOCKED).side).toBe('right')
    expect(dropLauncher(10, 400, DOCKED).side).toBe('left')
  })

  it('lands back where it was dropped', () => {
    const dropped = dropLauncher(40, 200, AREA)
    expect(placeLauncher(dropped, AREA)).toEqual({ x: 24, y: 200 })
  })
})
