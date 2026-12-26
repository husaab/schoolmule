import { describe, expect, it } from 'vitest'
import { cornerPlace, type Rect } from './corner'

const desk = { screen: { width: 1440, height: 900 }, pageLeft: 288, side: 'right' as const, width: 360, height: 440, above: 0 }
const phone = { screen: { width: 390, height: 800 }, pageLeft: 0, side: 'right' as const, width: 360, height: 64, above: 0 }
const button: Rect = { left: 1352, top: 812, right: 1416, bottom: 876 }
const covers = (p: { left: number; width: number; bottom: number }, height: number, screen: number, m: Rect) =>
  p.left < m.right && p.left + p.width > m.left && screen - p.bottom > m.top && screen - p.bottom - height < m.bottom

describe('the bottom corners', () => {
  it('without Muley, the corner itself', () => {
    expect(cornerPlace({ ...desk, muley: null })).toEqual({ left: 1064, width: 360, bottom: 16 })
    expect(cornerPlace({ ...desk, side: 'left', muley: button })).toEqual({ left: 304, width: 360, bottom: 16 })
    expect(cornerPlace({ ...phone, muley: null })).toEqual({ left: 12, width: 366, bottom: 12 })
  })
  it('never covers Muley’s button or panel, on a computer or a phone', () => {
    const panel: Rect = { left: 1036, top: 236, right: 1416, bottom: 876 }
    const lifted: Rect = { left: 1352, top: 600, right: 1416, bottom: 664 }
    const onLeft: Rect = { left: 312, top: 812, right: 376, bottom: 876 }
    for (const muley of [button, panel, lifted, onLeft]) for (const side of ['left', 'right'] as const) {
      expect(covers(cornerPlace({ ...desk, side, muley }), desk.height, 900, muley)).toBe(false)
    }
    const low: Rect = { left: 310, top: 720, right: 374, bottom: 784 }
    const slim = cornerPlace({ ...phone, muley: low })
    expect(slim).toEqual({ left: 12, width: 286, bottom: 12 })
    // Opened, it goes over the button at its full width.
    expect(cornerPlace({ ...phone, height: 480, muley: low })).toEqual({ left: 12, width: 366, bottom: 92 })
  })
})
