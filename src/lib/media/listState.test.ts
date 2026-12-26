import { describe, expect, it } from 'vitest'
import type { MediaItem, MediaQuery } from '@/services/types/mediaLibrary'
import { belongs, insertItems, removeItems, replaceItem, sectionsOf, totalOf, type ListState } from './listState'
import { boxOf, cellsIn, layoutGrid, rowsBetween, step } from './grid'

const query = (over: Partial<MediaQuery> = {}): MediaQuery => ({ view: '', folder: null, q: '', type: '', by: '', sort: 'taken', dir: 'desc', ...over })
const item = (itemId: string, day: string, over: Partial<MediaItem> = {}) => ({
  itemId, folderId: null, kind: 'photo', name: `${itemId}.jpg`, sizeBytes: 1, pinned: false, takenAt: `${day}T10:00:00`, takenDay: day, addedAt: `${day}T12:00:00Z`, addedDay: day,
  addedBy: { userId: 'u', name: 'U' }, mine: true, deletedAt: null, ...over,
}) as MediaItem
const Q = query()
// Five loaded, ninety-odd still to come.
const partly = (): ListState => ({
  items: [item('p', '2026-01-01', { pinned: true }), item('e', '2026-05-03'), item('d', '2026-05-03'), item('c', '2026-05-02')],
  next: 'cursor',
  edge: item('c', '2026-05-02'),
  outline: [{ pinned: true, day: '2026-01-01', count: 1 }, { pinned: false, day: '2026-05-03', count: 2 }, { pinned: false, day: '2026-05-02', count: 40 }, { pinned: false, day: '2026-05-01', count: 50 }],
})
const shape = (s: ListState, q = Q) => sectionsOf(s, q).map((x) => [x.key, x.start, x.count])

describe('the files on screen', () => {
  it('hold room for what isn’t loaded, under the right headings', () => {
    expect(shape(partly())).toEqual([['pinned', 0, 1], ['2026-05-03', 1, 2], ['2026-05-02', 3, 40], ['2026-05-01', 43, 50]])
    expect(totalOf(sectionsOf(partly(), Q))).toBe(93)
    expect(shape({ ...partly(), next: null })).toEqual([['pinned', 0, 1], ['2026-05-03', 1, 2], ['2026-05-02', 3, 1]])
  })
  it('several pinned days are one heading', () => {
    const s: ListState = { items: [item('p', '2026-02-01', { pinned: true })], next: 'c', edge: null, outline: [{ pinned: true, day: '2026-02-01', count: 2 }, { pinned: true, day: '2026-01-01', count: 3 }, { pinned: false, day: '2026-01-01', count: 4 }] }
    expect(shape(s)).toEqual([['pinned', 0, 5], ['2026-01-01', 5, 4]])
  })
  it('a delete takes files off and keeps the count of the rest; putting them back restores it exactly', () => {
    const s = partly()
    const less = removeItems(s, new Set(['e', 'c']), Q)
    expect(less.items.map((i) => i.itemId)).toEqual(['p', 'd'])
    expect(shape(less)).toEqual([['pinned', 0, 1], ['2026-05-03', 1, 1], ['2026-05-02', 2, 39], ['2026-05-01', 41, 50]])
    const back = insertItems(less, [s.items[3], s.items[1]], Q)
    expect(back.items).toEqual(s.items)
    expect(back.outline).toEqual(s.outline)
    expect(removeItems(s, new Set(['zzz']), Q)).toBe(s)
  })
  it('a new file lands in its place, once; one past the loaded part is only counted', () => {
    const s = insertItems(partly(), [item('new', '2026-05-04'), item('old', '2026-05-01'), item('d', '2026-05-03')], Q)
    expect(s.items.map((i) => i.itemId)).toEqual(['p', 'new', 'e', 'd', 'c'])
    expect(shape(s)).toEqual([['pinned', 0, 1], ['2026-05-04', 1, 1], ['2026-05-03', 2, 2], ['2026-05-02', 4, 40], ['2026-05-01', 44, 51]])
    const all = insertItems<ListState>({ items: [], next: null, edge: null, outline: [] }, [item('a', '2026-05-01'), item('b', '2026-05-02')], query({ dir: 'asc' }))
    expect(all.items.map((i) => i.itemId)).toEqual(['a', 'b'])
  })
  it('a pin, a new name or a new date moves a file; a caption doesn’t', () => {
    const s = partly()
    expect(replaceItem(s, { ...s.items[3], pinned: true }, Q).items.map((i) => i.itemId)).toEqual(['c', 'p', 'e', 'd'])
    expect(replaceItem(s, { ...s.items[1], caption: 'x' }, Q).items[1].caption).toBe('x')
    const byName = query({ sort: 'name', dir: 'asc' })
    const named: ListState = { items: [item('a', '2026-05-01'), item('b', '2026-05-01')], next: null, edge: null, outline: [{ pinned: false, day: null, count: 2 }] }
    expect(replaceItem(named, { ...named.items[0], name: 'z.jpg' }, byName).items.map((i) => i.name)).toEqual(['b.jpg', 'z.jpg'])
    expect(shape(named, byName)).toEqual([['all', 0, 2]])
  })
  it('knows what shows in a place', () => {
    const a = item('a', '2026-05-01', { folderId: 'f' })
    expect([query(), query({ folder: 'f' }), query({ folder: 'f', type: 'pdf' }), query({ view: 'recent' }), query({ view: 'pinned' }), query({ q: 'a' })].map((q) => belongs(a, q))).toEqual([false, true, false, true, false, false])
  })
})

describe('the grid', () => {
  // 3 folders, then 1 pinned, 2 and 40 and 50 files.
  const layout = layoutGrid({ width: 800, view: 'grid', tileMin: 150, folders: 3, sections: sectionsOf(partly(), Q) })
  it('gives every cell a place, and finds it again', () => {
    expect([layout.columns, layout.folderColumns]).toEqual([5, 3])
    for (let i = 0; i < 96; i += 1) {
      const box = boxOf(layout, i)!
      expect(cellsIn(layout, { left: box.left + 5, right: box.left + 6, top: box.top + 5, bottom: box.top + 6 })).toEqual([i])
    }
    expect(boxOf(layout, 96)).toBeNull()
  })
  it('a box takes every cell it touches, files and folders, also far off screen', () => {
    expect(cellsIn(layout, { left: 0, top: 0, right: 800, bottom: layout.height })).toHaveLength(96)
    const [b, a] = [boxOf(layout, 0)!, boxOf(layout, 1)!]
    expect(cellsIn(layout, { left: b.right - 1, top: 0, right: a.left + 1, bottom: 5 })).toEqual([0, 1])
    // Between two cells there is nothing.
    expect(cellsIn(layout, { left: b.right + 1, top: 0, right: a.left - 1, bottom: 5 })).toEqual([])
  })
  it('draws only what is on screen in a folder of 5,000', () => {
    const big = layoutGrid({ width: 1100, view: 'grid', tileMin: 150, folders: 0, sections: [{ key: 'all', label: null, start: 0, count: 5000 }] })
    const { first, end } = rowsBetween(big, 20_000, 20_900)
    const cells = big.rows.slice(first, end).reduce((n, r) => n + r.to - r.from, 0)
    expect(cells).toBeLessThan(60)
    expect(big.rows[first].top).toBeLessThanOrEqual(20_000)
  })
  it('arrow keys keep to the column, from the folders into the files and over the headings', () => {
    expect(step(layout, 0, 'ArrowRight', 96)).toBe(1)
    expect(step(layout, 0, 'ArrowLeft', 96)).toBe(0)
    expect(step(layout, 0, 'ArrowUp', 96)).toBe(0)
    // Folders → the one pinned file → the day under it.
    expect(step(layout, 1, 'ArrowDown', 96)).toBe(3)
    expect(step(layout, 3, 'ArrowDown', 96)).toBe(4)
    expect(step(layout, 7, 'ArrowDown', 96)).toBe(12)
    expect(step(layout, 95, 'ArrowDown', 96)).toBe(95)
  })
  it('a list has one row each and no day headings', () => {
    const list = layoutGrid({ width: 800, view: 'list', tileMin: 150, folders: 3, sections: sectionsOf(partly(), Q) })
    expect(list.rows).toHaveLength(96)
    expect(new Set(list.rows.map((r) => r.height)).size).toBe(1)
  })
})
