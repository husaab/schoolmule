import { describe, expect, it } from 'vitest'
import type { MediaQuery, MediaSummary } from '@/services/types/mediaLibrary'
import { folderKey, isSelected, itemKey, NOTHING, selectAll, selectedCount, selectOnly, selectRange, selectTouched, setMany, targetOf, toggle, without, type Selection } from './selection'

const ORDER = [folderKey('x'), ...['1', '2', '3', '4', '5'].map(itemKey)]
const [X, A, B, C, D, E] = ORDER
const keys = (s: Selection) => ORDER.filter((k) => isSelected(s, k))
const query = (over: Partial<MediaQuery> = {}): MediaQuery => ({ view: '', folder: 'here', q: '', type: '', by: '', sort: 'taken', dir: 'desc', ...over })
const summary = (over: Partial<MediaSummary> = {}): MediaSummary => ({ files: 1240, folders: 1, allFiles: 1300, bytes: 9, lockedFiles: 0, lockedFolders: 0, allPinned: false, asOf: 'now', ...over })

describe('selecting', () => {
  it('a click takes one, Ctrl+click adds and removes, Shift+click takes the run from the last one', () => {
    let s = selectOnly(B)
    s = toggle(s, D)
    expect(keys(s)).toEqual([B, D])
    expect(keys(selectRange(s, ORDER, E))).toEqual([D, E])
    expect(keys(selectRange(s, ORDER, A, true))).toEqual([A, B, C, D])
    // A second Shift+click counts from the same one.
    expect(keys(selectRange(selectRange(selectOnly(C), ORDER, E), ORDER, A))).toEqual([A, B, C])
    expect(toggle(selectOnly(A), A)).toBe(NOTHING)
    expect(keys(selectRange(NOTHING, ORDER, C))).toEqual([C])
  })
  it('a box takes what it touches now, folders too, and gives back what it no longer touches', () => {
    expect(keys(selectTouched(NOTHING, [X, A, B]))).toEqual([X, A, B])
    expect(keys(selectTouched(NOTHING, [X]))).toEqual([X])
    const before = selectOnly(E)
    expect(keys(selectTouched(before, [A, B]))).toEqual([A, B, E])
    expect(keys(selectTouched(before, []))).toEqual([E])
  })
  it('a day’s box turns its photos on and off', () => {
    const s = setMany(selectOnly(E), [A, B], true)
    expect(keys(s)).toEqual([A, B, E])
    expect(keys(setMany(s, [A, B], false))).toEqual([E])
  })
  it('Select all covers what isn’t loaded, with the server’s count, less what is taken out', () => {
    let s = selectAll(ORDER, summary())
    expect(selectedCount(s)).toBe(1241)
    expect(isSelected(s, itemKey('not loaded'))).toBe(true)
    s = toggle(s, A)
    expect([selectedCount(s), isSelected(s, A)]).toEqual([1240, false])
    expect(targetOf(s, query({ type: 'pdf' }))).toEqual({
      all: { view: '', folder: 'here', q: '', type: 'pdf', by: '' }, asOf: 'now', exceptItemIds: ['1'], exceptFolderIds: [],
    })
    expect(selectedCount(toggle(s, A))).toBe(1241)
    // A plain Shift+click after it starts over with that run.
    expect(keys(selectRange(s, ORDER, C))).toEqual([A, B, C])
    expect(selectAll([], summary({ files: 0, folders: 0 }))).toBe(NOTHING)
  })
  it('with everything loaded, Select all is a list like any other', () => {
    const s = selectAll(ORDER, null)
    expect(targetOf(s, query())).toEqual({ itemIds: ['1', '2', '3', '4', '5'], folderIds: ['x'], from: 'here' })
    // In a search there is no one folder the files were seen in.
    expect(targetOf(selectOnly(A), query({ q: 'fair' }))).toEqual({ itemIds: ['1'], folderIds: [] })
    expect(keys(without(s, new Set([A, X])))).toEqual([B, C, D, E])
  })
})
