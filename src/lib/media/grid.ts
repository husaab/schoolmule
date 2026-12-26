// src/lib/media/grid.ts
// Where everything stands in the library's grid or list, worked out without
// drawing it: only the rows on screen are drawn, a box knows what it touches
// even after it has scrolled away, and the arrow keys know what is above and
// below. Folders come first, then the files; a cell's index runs over both.
// Files that aren't loaded yet have their place too. Pure.

import type { Section } from './listState'

export interface GridShape {
  width: number
  view: 'grid' | 'list'
  /** The narrowest a tile may get; there are as many side by side as fit. */
  tileMin: number
  folders: number
  sections: Section[]
}

export interface Row {
  kind: 'title' | 'folders' | 'heading' | 'files'
  top: number
  height: number
  /** The cells in it: from `from` up to, not including, `to`. For a heading, those under it. */
  from: number
  to: number
  section?: Section
}
export interface Layout {
  rows: Row[]
  height: number
  columns: number
  tile: number
  folderColumns: number
  folderWidth: number
  gap: number
}
export interface Box { left: number; top: number; right: number; bottom: number }

export const LIST_ROW = 48
export const FOLDER_ROW = 56
const TITLE = 32
const HEADING = 40
const NAME = 36

export function layoutGrid({ width, view, tileMin, folders, sections }: GridShape): Layout {
  const phone = width < 560
  const gap = phone ? 8 : 12
  const list = view === 'list'
  const columns = list ? 1 : Math.max(tileMin >= 200 ? 2 : 3, Math.floor((width + gap) / (tileMin + gap)))
  const tile = list ? width : Math.floor((width - gap * (columns - 1)) / columns)
  const folderColumns = list ? 1 : Math.max(phone && width < 420 ? 1 : 2, Math.floor((width + gap) / (220 + gap)))
  const folderWidth = list ? width : Math.floor((width - gap * (folderColumns - 1)) / folderColumns)
  const rows: Row[] = []
  let top = 0
  const push = (kind: Row['kind'], height: number, from: number, to: number, after = 0, section?: Section) => {
    rows.push({ kind, top, height, from, to, section })
    top += height + after
  }
  for (let i = 0; i < folders; i += folderColumns) push('folders', list ? LIST_ROW : FOLDER_ROW, i, Math.min(folders, i + folderColumns), list ? 0 : gap)
  if (folders && sections.length && !list) {
    top += 4
    if (!sections[0].label) push('title', TITLE, folders, folders)
  }
  for (const section of sections) {
    const start = folders + section.start
    const end = start + section.count
    if (section.label && !list) push('heading', HEADING, start, end, 0, section)
    for (let i = start; i < end; i += columns) push('files', list ? LIST_ROW : tile + NAME, i, Math.min(end, i + columns), list ? 0 : gap)
    if (!list) top += 8
  }
  return { rows, height: top, columns, tile, folderColumns, folderWidth, gap }
}

/** The first row that ends below `y`. */
function rowAt(rows: Row[], y: number): number {
  let low = 0
  let high = rows.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (rows[mid].top + rows[mid].height <= y) low = mid + 1
    else high = mid
  }
  return low
}

/** The rows between two heights, as a range of `layout.rows`. */
export function rowsBetween(layout: Layout, top: number, bottom: number): { first: number; end: number } {
  const first = rowAt(layout.rows, top)
  let end = first
  while (end < layout.rows.length && layout.rows[end].top < bottom) end += 1
  return { first, end }
}

const cellsOf = (row: Row) => row.kind === 'folders' || row.kind === 'files'
const widthIn = (layout: Layout, row: Row) => (row.kind === 'folders' ? layout.folderWidth : layout.tile)

/** The cells a box touches. */
export function cellsIn(layout: Layout, box: Box): number[] {
  const { first, end } = rowsBetween(layout, box.top, box.bottom)
  const out: number[] = []
  for (const row of layout.rows.slice(first, end)) {
    if (!cellsOf(row)) continue
    const width = widthIn(layout, row)
    for (let i = row.from; i < row.to; i += 1) {
      const left = (i - row.from) * (width + layout.gap)
      if (left < box.right && left + width > box.left) out.push(i)
    }
  }
  return out
}

/** Where one cell is. */
export function boxOf(layout: Layout, index: number): Box | null {
  // Rows run in the order of their cells, so this is a search by index.
  let low = 0
  let high = layout.rows.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    const row = layout.rows[mid]
    if (index >= row.to && !(row.kind === 'title')) low = mid + 1
    else if (index < row.from) high = mid - 1
    else if (!cellsOf(row)) low = mid + 1
    else {
      const width = widthIn(layout, row)
      const left = (index - row.from) * (width + layout.gap)
      return { left, right: left + width, top: row.top, bottom: row.top + row.height }
    }
  }
  return null
}

export type Arrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
/** The cell an arrow key goes to, staying in the column as well as it can. The same cell at an edge. */
export function step(layout: Layout, index: number, arrow: Arrow, total: number): number {
  if (arrow === 'ArrowLeft') return Math.max(0, index - 1)
  if (arrow === 'ArrowRight') return Math.min(total - 1, index + 1)
  const at = layout.rows.findIndex((r) => cellsOf(r) && index >= r.from && index < r.to)
  if (at < 0) return index
  const by = arrow === 'ArrowDown' ? 1 : -1
  let next = at + by
  while (next >= 0 && next < layout.rows.length && !cellsOf(layout.rows[next])) next += by
  const row = layout.rows[next]
  if (!row) return index
  const here = layout.rows[at]
  const middle = (index - here.from + 0.5) * (widthIn(layout, here) + layout.gap)
  const column = Math.floor(middle / (widthIn(layout, row) + layout.gap))
  return Math.min(total - 1, row.to - 1, row.from + column)
}
