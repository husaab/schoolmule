import { describe, expect, it } from 'vitest'
import type { MediaDone } from '@/services/types/mediaLibrary'
import { foldersFor, readFolderInput } from './pickedFiles'
import { addSample, countOf, doneLine, leftLine, secondsLeft, timeLeft, undoneLine, uploadTitle, type Sample } from './words'

const done = (over: Partial<MediaDone> = {}): MediaDone => ({ changeId: 'c', files: 12, folders: 0, left: { files: 0, folders: 0 }, why: null, gone: 0, ...over })
const up = (over: object) => ({ total: 0, done: 0, failed: 0, active: 0, asking: 0, ...over })

describe('what it says', () => {
  it('after an action', () => {
    expect(doneLine('move', done(), { photos: true, to: 'Eid 2026' })).toBe('12 photos moved to Eid 2026')
    expect(doneLine('trash', done({ files: 1, folders: 2 }))).toBe('2 folders and 1 file moved to Trash')
    expect(doneLine('erase', done({ files: 1, folders: 1, inside: 40 }))).toBe('1 folder and 41 files erased for good')
    expect(countOf({ files: 5000, folders: 0 })).toBe('5,000 files')
  })
  it('about what was left', () => {
    expect(leftLine(done())).toBeNull()
    expect(leftLine(done({ left: { files: 3, folders: 0 }, why: 'someone else added them' }))).toBe('3 were left: someone else added them.')
    expect(leftLine(done({ left: { files: 1, folders: 0 }, why: 'someone else added them', gone: 2 }))).toBe('1 was left: someone else added it. 2 had already been moved or deleted by someone else.')
    expect([undoneLine({ files: 1, folders: 0, left: 0 }), undoneLine({ files: 1, folders: 0, left: 1 })]).toEqual(['Undone', 'Undone, except 1 that has changed since'])
  })
  it('about uploads', () => {
    expect(uploadTitle(up({ done: 41, active: 259 }))).toBe('Uploading 42 of 300')
    expect(uploadTitle(up({ done: 300 }))).toBe('300 uploads complete')
    expect(uploadTitle(up({ done: 297, failed: 3 }))).toBe('297 complete, 3 failed')
    expect(uploadTitle(up({ done: 1 }))).toBe('1 upload complete')
  })
  it('how long it takes, once there is something to go by', () => {
    let s: Sample[] = []
    for (let t = 0; t <= 30; t += 1) s = addSample(s, { at: t * 1000, sent: t * 100 })
    expect(s).toHaveLength(21)
    expect(secondsLeft(s, 18_000)).toBe(180)
    expect(secondsLeft(s.slice(0, 2), 18_000)).toBeNull()
    // Files taken off the list: start over rather than count backwards.
    expect(addSample(s, { at: 31_000, sent: 5 })).toHaveLength(1)
    expect([timeLeft(null), timeLeft(20), timeLeft(180), timeLeft(4000)]).toEqual(['', 'Less than a minute left', 'About 3 minutes left', 'About 1 hour left'])
  })
})

describe('a chosen folder', () => {
  it('keeps its folders and leaves out what the computer put there', () => {
    const file = (webkitRelativePath: string) => ({ name: webkitRelativePath.split('/').pop(), webkitRelativePath }) as unknown as File
    const groups = readFolderInput(['Trip/a.jpg', 'Trip/.DS_Store', 'Trip/Day 1/Bus/b.jpg', 'Trip/.git/config'].map(file))
    expect(groups.map((g) => [g.path.join('/'), g.files.map((f) => f.name)])).toEqual([['Trip', ['a.jpg']], ['Trip/Day 1/Bus', ['b.jpg']]])
    expect(foldersFor(groups)).toEqual([['Trip'], ['Trip', 'Day 1'], ['Trip', 'Day 1', 'Bus']])
  })
})
