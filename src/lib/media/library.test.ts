import { describe, expect, it } from 'vitest'
import type { MediaFolder, MediaItem } from '@/services/types/mediaLibrary'
import { dateLine, folderPath, formatSize, freeName, groupItems, moveTargets, pickProblem, readMediaQuery, storageState, zipParts } from './library'

const folder = (folderId: string, parentId: string | null): MediaFolder => ({ folderId, parentId, name: folderId.toUpperCase(), createdBy: { userId: 'u', name: 'U' }, mine: true })
const item = (itemId: string, over: Partial<MediaItem> = {}) => ({ itemId, pinned: false, takenDay: '2026-05-01', addedDay: '2026-06-01', takenAt: null, ...over }) as MediaItem
const FOLDERS = [folder('a', null), folder('b', 'a'), folder('c', 'b'), folder('d', null)]

describe('folders', () => {
  it('finds the way down to one, and stops on a broken loop', () => {
    expect(folderPath(FOLDERS, 'c').map((f) => f.name)).toEqual(['A', 'B', 'C'])
    expect(folderPath(FOLDERS, null)).toEqual([])
    expect(folderPath([folder('x', 'y'), folder('y', 'x')], 'x')).toHaveLength(2)
  })
  it('never offers a folder itself or what is inside it', () => {
    expect(moveTargets(FOLDERS, 'b').map((r) => r.folder.folderId)).toEqual(['a', 'd'])
    expect(moveTargets(FOLDERS).map((r) => r.depth)).toEqual([0, 1, 2, 0])
  })
})

describe('the list', () => {
  it('puts pinned files first and a heading on each day', () => {
    const items = [item('p', { pinned: true }), item('1'), item('2'), item('3', { takenDay: '2026-04-30' })]
    expect(groupItems(items, 'taken').map((g) => [g.label, g.items.length])).toEqual([['Pinned', 1], ['Friday, May 1, 2026', 2], ['Thursday, April 30, 2026', 1]])
    expect(groupItems(items, 'name').map((g) => g.label)).toEqual(['Pinned', null])
    expect(groupItems(items, 'taken', true)).toHaveLength(2)
  })
  it('says taken or added', () => {
    expect(dateLine(item('1', { takenAt: '2026-05-01T15:05:00' }))).toBe('Taken May 1, 2026, 3:05 p.m.')
    expect(dateLine(item('1', { takenAt: '2026-05-01T00:00:00' }))).toBe('Taken May 1, 2026')
    expect(dateLine(item('1'))).toBe('Added June 1, 2026')
  })
  it('reads the address bar, and falls back on anything odd', () => {
    const q = (s: string) => { const p = new URLSearchParams(s); return readMediaQuery((k) => p.get(k) ?? '') }
    expect(q('')).toEqual({ folder: null, q: '', type: '', by: '', sort: 'taken', dir: 'desc' })
    expect(q('folder=top&sort=name')).toMatchObject({ folder: null, sort: 'name', dir: 'asc' })
    expect(q('sort=nope&dir=up&type=video')).toMatchObject({ sort: 'taken', dir: 'desc', type: '' })
  })
})

describe('files', () => {
  const rules = { accept: ['.jpg', '.heic', '.pdf'], maxFileBytes: 1000 }
  it('says why one can’t be added', () => {
    expect(pickProblem({ name: 'a.JPG', size: 5 }, rules)).toBeNull()
    expect(pickProblem({ name: 'image', size: 5, type: 'image/heic' }, rules)).toBeNull()
    expect(pickProblem({ name: 'a.mov', size: 5 }, rules)).toMatch(/Videos/)
    expect(pickProblem({ name: 'a.svg', size: 5 }, rules)).toMatch(/kind/)
    expect(pickProblem({ name: 'a.jpg', size: 0 }, rules)).toMatch(/empty/)
    expect(pickProblem({ name: 'a.jpg', size: 2000 }, rules)).toMatch(/largest is/)
  })
  it('sizes, zips and names', () => {
    expect([formatSize(10), formatSize(1536), formatSize(53687091200), formatSize(1.25 * 1024 ** 3)]).toEqual(['10 B', '2 KB', '50 GB', '1.3 GB'])
    expect(zipParts([5, 5, 5, 20, 1].map((sizeBytes) => ({ sizeBytes })), 10).map((p) => p.length)).toEqual([2, 1, 1, 1])
    const used = new Set<string>()
    expect(['a.jpg', 'A.jpg', 'a.jpg'].map((n) => freeName(n, used))).toEqual(['a.jpg', 'A (2).jpg', 'a (3).jpg'])
  })
  it('warns at 80% and is full at 100%', () => {
    expect([79, 80, 100, 130].map((usedBytes) => storageState({ usedBytes, limitBytes: 100 }).level)).toEqual(['ok', 'warn', 'full', 'full'])
    expect(storageState({ usedBytes: 130, limitBytes: 100 }).percent).toBe(100)
  })
})
