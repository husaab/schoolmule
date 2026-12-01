import { describe, expect, it } from 'vitest'
import { DEFAULT_PANEL_SIZE, dragSheetTop, panelSizeKey, readPanelSize, settleSheet, sheetStops } from './panelSize'

describe('Muley panel size', () => {
  it('opens as the compact window until the person picks a size', () => {
    expect(DEFAULT_PANEL_SIZE).toBe('compact')
    expect(readPanelSize(null)).toBe('compact')
    expect(readPanelSize(undefined)).toBe('compact')
    expect(readPanelSize('')).toBe('compact')
    expect(readPanelSize('huge')).toBe('compact')
  })

  it('remembers the size the person picked', () => {
    expect(readPanelSize('full')).toBe('full')
    expect(readPanelSize('compact')).toBe('compact')
  })

  it('keeps each person’s choice apart on a shared computer', () => {
    expect(panelSizeKey('u1')).toBe('sm.muleySize:u1')
    expect(panelSizeKey('u2')).not.toBe(panelSizeKey('u1'))
  })
})

describe('the phone sheet, dragged by its top', () => {
  // An 800-tall phone screen, the sheet's tall stop 12 below the top.
  const stops = sheetStops(800, 12)

  it('stops nearly at the top, or halfway down so the screen above shows', () => {
    expect(stops).toEqual({ tall: 12, short: 400 })
    // A very short screen never puts the half stop above the tall one.
    expect(sheetStops(20, 12).short).toBe(12)
  })

  it('follows the finger, never above the tall stop and never off the screen', () => {
    expect(dragSheetTop(200, stops, 800)).toBe(200)
    expect(dragSheetTop(-50, stops, 800)).toBe(12)
    expect(dragSheetTop(790, stops, 800)).toBe(800 - 96)
  })

  it('settles at the nearer stop when let go slowly', () => {
    expect(settleSheet(150, 0, stops)).toBe('tall')
    expect(settleSheet(300, 0, stops)).toBe('short')
    expect(settleSheet(430, 0, stops)).toBe('short')
  })

  it('follows a flick: up to tall, down to half', () => {
    expect(settleSheet(350, -0.8, stops)).toBe('tall')
    expect(settleSheet(60, 0.8, stops)).toBe('short')
  })

  it('closes when pulled well below the half stop, or flicked down from it', () => {
    expect(settleSheet(400 + 97, 0, stops)).toBe('close')
    expect(settleSheet(410, 0.8, stops)).toBe('close')
  })
})
