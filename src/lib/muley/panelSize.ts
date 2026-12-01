// src/lib/muley/panelSize.ts
// How big Muley's panel is.
//
// On a computer or tablet, the person picks between a compact chat window at
// the bottom right and the full-height panel along the right edge. The choice
// is remembered per person on that device (the caller's storage: web
// localStorage, the app's localStore). Until they pick, it is compact.
//
// On a phone it is a sheet, and the person drags its top down to see the
// screen above it, and back up. The sheet stops nearly at the top (tall) or
// halfway down (short); pulled well below halfway, or flicked down from there,
// it closes. Pure: the components measure and animate.

export type PanelSize = 'compact' | 'full'

export const DEFAULT_PANEL_SIZE: PanelSize = 'compact'

export const panelSizeKey = (userId: string | null | undefined): string => `sm.muleySize:${userId ?? ''}`

/** A saved size; anything unreadable is the default. */
export const readPanelSize = (raw: string | null | undefined): PanelSize =>
  raw === 'full' || raw === 'compact' ? raw : DEFAULT_PANEL_SIZE

export type SheetStop = 'tall' | 'short'
/** Where the sheet's top edge sits at each stop, from the top of the screen. */
export type SheetStops = Record<SheetStop, number>

/** The most of the sheet that stays on screen while it is dragged down. */
const MIN_SHOWN = 96
/** How far below the short stop a slow pull closes the sheet. */
const CLOSE_PAST = 96
/** A let-go faster than this (screen points per millisecond) is a flick. */
const FLICK = 0.5

export const sheetStops = (screenHeight: number, topGap: number): SheetStops => ({
  tall: topGap,
  short: Math.max(topGap, Math.round(screenHeight / 2)),
})

/** Where the top edge goes while it follows a finger. */
export const dragSheetTop = (top: number, stops: SheetStops, screenHeight: number): number =>
  Math.min(Math.max(top, stops.tall), Math.max(stops.tall, screenHeight - MIN_SHOWN))

/** Where the sheet goes when it is let go; velocity is positive downwards. */
export const settleSheet = (top: number, velocity: number, stops: SheetStops): SheetStop | 'close' => {
  if (top > stops.short + CLOSE_PAST) return 'close'
  if (velocity > FLICK) return top >= stops.short ? 'close' : 'short'
  if (velocity < -FLICK) return 'tall'
  return top - stops.tall <= stops.short - top ? 'tall' : 'short'
}
