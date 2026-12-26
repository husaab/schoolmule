import { describe, expect, it } from 'vitest'
import type { MediaFolder, MediaItem } from '@/services/types/mediaLibrary'
import { mediaLinkPath, openedPath, readMediaLink } from './links'
import { audienceOf, checkUpload, comesFromSharing, dateLine, folderPath, formatSize, freeName, isInside, mayAddTo, moveTargets, placeOf, pickProblem, readMediaQuery, sharedFolders, storageState, topFolders, zipParts } from './library'

const folder = (folderId: string, parentId: string | null, over: Partial<MediaFolder> = {}): MediaFolder => ({
  folderId, parentId, name: folderId.toUpperCase(), createdBy: { userId: 'u', name: 'U' }, mine: true, canAdd: true, canEdit: true, canShare: true, shared: null, audience: '', sharedAt: null, sharedBy: null, ...over,
})
const item = (itemId: string, over: Partial<MediaItem> = {}) => ({ itemId, pinned: false, takenDay: '2026-05-01', addedDay: '2026-06-01', takenAt: null, ...over }) as MediaItem
const FOLDERS = [folder('a', null), folder('b', 'a'), folder('c', 'b'), folder('d', null)]

describe('folders', () => {
  it('finds the way down to one, and stops on a broken loop', () => {
    expect(folderPath(FOLDERS, 'c').map((f) => f.name)).toEqual(['A', 'B', 'C'])
    expect(folderPath(FOLDERS, null)).toEqual([])
    expect(folderPath([folder('x', 'y'), folder('y', 'x')], 'x')).toHaveLength(2)
  })
  it('never offers a folder itself or what is inside it', () => {
    expect(moveTargets(FOLDERS, new Set(['b'])).map((r) => r.folder.folderId)).toEqual(['a', 'd'])
    expect([null, 'a', 'b', 'c', 'd'].map((to) => isInside(FOLDERS, to, new Set(['b'])))).toEqual([false, false, true, true, false])
    expect(moveTargets(FOLDERS).map((r) => r.depth)).toEqual([0, 1, 2, 0])
  })
})

describe('what is theirs and what is shared with them', () => {
  const [teacher, admin] = [{ canManage: false, canOwn: true }, { canManage: true, canOwn: true }]
  const shared = { mine: false, canAdd: false, canEdit: false, canShare: false }
  const some = [folder('own', null), folder('old', null, { ...shared, sharedAt: '2026-01-01T00:00:00Z' }), folder('new', null, { ...shared, canAdd: true, audience: 'k', sharedAt: '2026-02-01T00:00:00Z' }), folder('in', 'old', shared)]
  it('keeps the two apart', () => {
    expect(topFolders(some, teacher).map((f) => f.folderId)).toEqual(['own'])
    expect(topFolders(some, admin).map((f) => f.folderId)).toEqual(['own', 'old', 'new'])
    expect(sharedFolders(some).map((f) => f.folderId)).toEqual(['new', 'old'])
    expect(comesFromSharing(folderPath(some, 'in'), teacher)).toBe(true)
    expect(comesFromSharing(folderPath(some, 'own'), teacher)).toBe(false)
    expect([placeOf(some, { folderId: 'in', mine: false }, teacher), placeOf(some, { folderId: null, mine: false }, teacher), placeOf(some, { folderId: null, mine: true }, teacher)]).toEqual(['OLD / IN', 'Shared with me', 'My files'])
  })
  it('knows where they may add, and who a place lets in', () => {
    expect([null, 'own', 'old', 'new', 'gone'].map((id) => mayAddTo(some, id, teacher))).toEqual([true, true, false, true, false])
    expect(mayAddTo(some, null, { canOwn: false })).toBe(false)
    expect([audienceOf(some, null), audienceOf(some, 'new')]).toEqual(['', 'k'])
  })
  it('puts Shared with me where the top level would be for someone with nothing of their own', () => {
    const q = (s: string) => { const p = new URLSearchParams(s); return readMediaQuery((k) => p.get(k) ?? '', false) }
    expect(q('')).toMatchObject({ view: 'shared', sort: 'shared', dir: 'desc' })
    expect(q('folder=top')).toMatchObject({ view: 'shared' })
    expect(q('folder=x')).toMatchObject({ view: '', folder: 'x' })
    expect(q('q=a')).toMatchObject({ view: '', q: 'a' })
  })
  it('makes links that hold an id and nothing else, and goes where they lead', () => {
    expect(mediaLinkPath({ folder: 'f1' })).toBe('/media-library/open?folder=f1')
    expect(readMediaLink((k) => new URLSearchParams('file=i1').get(k))).toEqual({ file: 'i1' })
    expect(readMediaLink(() => null)).toBeNull()
    expect(openedPath({ folderId: 'f1', itemId: null, atTop: false })).toBe('/media-library?folder=f1')
    expect(openedPath({ folderId: null, itemId: 'i1', atTop: false })).toBe('/media-library?view=shared&show=i1&open=1')
    expect(openedPath({ folderId: null, itemId: 'i1', atTop: true })).toBe('/media-library?folder=top&show=i1&open=1')
  })
})

describe('the list', () => {
  it('says taken or added', () => {
    expect(dateLine(item('1', { takenAt: '2026-05-01T15:05:00' }))).toBe('Taken May 1, 2026, 3:05 p.m.')
    expect(dateLine(item('1', { takenAt: '2026-05-01T00:00:00' }))).toBe('Taken May 1, 2026')
    expect(dateLine(item('1'))).toBe('Added June 1, 2026')
  })
  it('reads the address bar, and falls back on anything odd', () => {
    const q = (s: string) => { const p = new URLSearchParams(s); return readMediaQuery((k) => p.get(k) ?? '') }
    expect(q('')).toEqual({ view: '', folder: null, q: '', type: '', by: '', sort: 'taken', dir: 'desc' })
    expect(q('folder=top&sort=name')).toMatchObject({ folder: null, sort: 'name', dir: 'asc' })
    // Recent is by date added whatever is asked, and a view has no folder of its own.
    expect(q('view=recent&folder=x&sort=name&dir=asc&q=z')).toEqual({ view: 'recent', folder: null, q: '', type: '', by: '', sort: 'added', dir: 'desc' })
    expect(q('view=trash&type=pdf')).toMatchObject({ view: 'trash', type: '' })
    expect(q('sort=nope&dir=up&type=film')).toMatchObject({ sort: 'taken', dir: 'desc', type: '' })
    expect(q('type=video').type).toBe('video')
  })
})

describe('files', () => {
  const rules = { accept: ['.jpg', '.heic', '.pdf', '.mov'], maxFileBytes: 1000, maxVideoBytes: 5000 }
  it('says why one can’t be added', () => {
    expect(pickProblem({ name: 'a.JPG', size: 5 }, rules)).toBeNull()
    expect(pickProblem({ name: 'image', size: 5, type: 'image/heic' }, rules)).toBeNull()
    expect(pickProblem({ name: 'a.MOV', size: 4000 }, rules)).toBeNull()
    expect(pickProblem({ name: 'IMG_1', size: 4000, type: 'video/quicktime' }, rules)).toBeNull()
    expect(pickProblem({ name: 'a.mov', size: 6000 }, rules)).toMatch(/This video is 6 KB. The largest is 5 KB/)
    expect(pickProblem({ name: 'a.avi', size: 5 }, rules)).toMatch(/Use MP4/)
    expect(pickProblem({ name: 'a.svg', size: 5 }, rules)).toMatch(/kind/)
    expect(pickProblem({ name: 'a.jpg', size: 0 }, rules)).toMatch(/empty/)
    expect(pickProblem({ name: 'a.jpg', size: 2000 }, rules)).toMatch(/largest is/)
  })
  it('says what a batch comes to, and whether it fits', () => {
    const status = { ...rules, maxVideoBytes: 2 * 1024 ** 3, limitBytes: 3 * 1024 ** 3, usedBytes: 1024 ** 3 }
    const film = { name: 'a.mov', size: 1024 ** 3 }
    expect(checkUpload([{ name: 'a.jpg', size: 5 }, { name: 'b.exe', size: 5 }], status)).toMatchObject({ files: 1, videos: 0, bytes: 5, fits: true, big: false })
    expect(checkUpload([film], status)).toMatchObject({ videos: 1, fits: true, big: true, left: 2 * 1024 ** 3 })
    expect(checkUpload([film, film], status, 1)).toMatchObject({ fits: false })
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
