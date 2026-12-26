import { describe, expect, it } from 'vitest'
import type { MediaFolder } from '@/services/types/mediaLibrary'
import { albumChildren, albumCount, albumsAbove, albumsFor, audienceReady, cannotLine, familyLines, includedLines, itemFamilies, reviewLine, touchesFamilies } from './albums'

const folder = (folderId: string, parentId: string | null, own?: boolean): MediaFolder =>
  ({ folderId, parentId, name: folderId, families: own === undefined ? null : { title: 'T', who: 'Grade 4', own, waiting: 0 } }) as MediaFolder
const FOLDERS = [folder('top', null, true), folder('in', 'top', false), folder('deep', 'in', true), folder('other', null)]

describe('albums', () => {
  it('counts photos and videos', () => {
    expect(albumCount({ photos: 1, videos: 0 })).toBe('1 photo')
    expect(albumCount({ photos: 1200, videos: 2 })).toBe('1,200 photos and 2 videos')
    expect(albumCount({ photos: 0, videos: 1 })).toBe('1 video')
  })
  it('says what waits', () => {
    expect(reviewLine(0)).toBeNull()
    expect(reviewLine(1)).toBe('1 new item to review')
    expect(reviewLine(12)).toBe('12 new items to review')
  })
  it('says which families can’t open it', () => {
    expect(cannotLine({ students: 9, families: 8, cannot: 0 })).toBeNull()
    expect(cannotLine({ students: 9, families: 8, cannot: 1 })).toMatch(/^1 family has no parent account/)
    expect(cannotLine({ students: 9, families: 8, cannot: 8 })).toMatch(/^None of these families/)
  })
  it('counts the folders inside only when they are taken in', () => {
    const look = { here: 3, inside: 40, others: 1 }
    expect(includedLines(look, false)).toEqual(['3 photos and videos.', '1 other file won’t be shown: families see photos and videos only.'])
    expect(includedLines({ ...look, others: 0 }, true)).toEqual(['43 photos and videos.'])
    expect(includedLines({ here: 0, inside: 5, others: 0 }, false)).toEqual(['No photos or videos yet.'])
  })
  it('knows when an audience is chosen', () => {
    expect(audienceReady({ scope: 'school', grades: [], classIds: [] })).toBe(true)
    expect(audienceReady({ scope: 'grade', grades: [], classIds: ['c'] })).toBe(false)
    expect(audienceReady({ scope: 'class', grades: [], classIds: ['c'] })).toBe(true)
  })
  it('warns of what families lose', () => {
    expect(familyLines({})).toEqual([])
    expect(familyLines({ families: { files: 1, albums: 1 } })).toEqual(['Families will no longer see 1 photo or video.'])
    expect(familyLines({ families: { files: 30, albums: 2 } })).toEqual(['Families will no longer see 30 photos and videos, in 2 albums.'])
  })
  it('finds the albums a folder is in', () => {
    expect(albumsAbove(FOLDERS, 'deep').map((f) => f.folderId)).toEqual(['deep', 'top'])
    expect(albumsAbove(FOLDERS, 'other')).toEqual([])
    expect(albumsAbove(FOLDERS, null)).toEqual([])
  })
  it('asks first about anything families may see, however deep', () => {
    expect(touchesFamilies(FOLDERS, [], new Set(['other']))).toBe(false)
    expect(touchesFamilies(FOLDERS, [], new Set(['in']))).toBe(true)
    expect(touchesFamilies(FOLDERS, [{ families: 'waiting' }], new Set())).toBe(true)
    expect(touchesFamilies(FOLDERS, [{ families: null }], new Set())).toBe(false)
  })
  it('says a file’s state', () => {
    expect(itemFamilies(null)).toBeNull()
    expect(itemFamilies('hidden')).toBe('Hidden from families')
  })
  it('follows the child, and names them only when it matters', () => {
    const [a, b] = [{ studentIds: ['1'] }, { studentIds: ['1', '2'] }] as never[]
    expect(albumsFor([a, b], '2')).toEqual([b])
    expect(albumsFor([a, b], null)).toEqual([a, b])
    const children = [{ studentId: '1', name: 'Test One' }, { studentId: '2', name: 'Sample Two' }]
    expect(albumChildren(a, children)).toBe('Test')
    expect(albumChildren(b, children)).toBeNull()
    expect(albumChildren(a, children.slice(0, 1))).toBeNull()
  })
})
