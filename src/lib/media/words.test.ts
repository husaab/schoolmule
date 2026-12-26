import { describe, expect, it } from 'vitest'
import type { MediaDone } from '@/services/types/mediaLibrary'
import { addSample, audienceLines, countOf, doneLine, leftLine, secondsLeft, sharedLine, timeLeft, undoneLine, uploadQuestion, uploadTitle, videoLength, videoLine, type Sample } from './words'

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
  it('about who can see what', () => {
    expect(leftLine(done({ left: { files: 1, folders: 0 }, why: 'you can view them but not change them' }))).toBe('1 was left: you can view it but not change it.')
    expect(audienceLines({ more: 8, fewer: 0, files: 12, folders: 0 }, true)).toEqual(['8 more people will be able to see these 12 photos.'])
    expect(audienceLines({ more: 0, fewer: 1, files: 4, folders: 1 })).toEqual(['1 person will no longer be able to see this folder and 4 files.'])
    expect(audienceLines({ more: 1, fewer: 2, files: 1, folders: 0 })).toEqual(['1 more person will be able to see this file.', '2 people will no longer be able to see it.'])
    expect(sharedLine(null)).toBeNull()
    expect(sharedLine({ everyone: true, names: [], more: 0 })).toBe('Shared with all staff')
    expect(sharedLine({ everyone: false, names: ['A', 'B', 'C'], more: 4 })).toBe('Shared with A, B, C and 4 more')
    expect(sharedLine({ everyone: false, names: ['A', 'B'], more: 0 })).toBe('Shared with A and B')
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

describe('videos', () => {
  it('says how long one is and what it is waiting for', () => {
    expect([400, 7000, 750_000, 3_723_000].map(videoLength)).toEqual(['0:00', '0:07', '12:30', '1:02:03'])
    expect(videoLine({ video: null })).toBeNull()
    expect(videoLine({ video: { state: 'ready', durationMs: 5 } })).toBeNull()
    expect(videoLine({ video: { state: 'preparing', durationMs: null } })).toBe('Getting this video ready')
  })
  it('asks about a large upload and refuses one with no room', () => {
    const check = { files: 1, videos: 1, bytes: 1024 ** 3, left: 5 * 1024 ** 3, fits: true, big: true }
    expect(uploadQuestion(check)).toEqual({ title: 'Upload 1 GB?', text: '1 video, 1 GB in all. The library has 5 GB left.' })
    expect(uploadQuestion({ ...check, files: 3, left: 100, fits: false }).text).toMatch(/^3 files need 1 GB, and the library has 100 B left/)
  })
})
