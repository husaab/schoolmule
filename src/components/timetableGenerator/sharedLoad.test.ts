import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { mapleSessions } from '@/test/timetableFixtures'
import { loadShared } from './sharedLoad'

const reply = { title: 'Term 2', setupNames: { groups: [{ id: 'g4', name: 'Grade 4' }] }, sessions: mapleSessions() }

describe('opening a shared timetable', () => {
  it('shows it when the backend answers with one', async () => {
    const out = await loadShared('tok', vi.fn(async () => reply))
    expect(out.state).toBe('ready')
  })

  it('says not found only when the backend says the link is gone', async () => {
    const gone = vi.fn(async () => {
      throw new ApiError('This link no longer works.', { status: 404 })
    })
    expect(await loadShared('tok', gone)).toEqual({ state: 'missing' })
    // An answer that isn't a timetable at all.
    expect(await loadShared('tok', vi.fn(async () => ({ nope: true })))).toEqual({ state: 'missing' })
  })

  it('a 429 is busy, in the backend’s words: the link still works', async () => {
    const out = await loadShared('tok', vi.fn(async () => ({ rateLimited: true, message: 'Too many tries. Wait a minute.' })))
    expect(out).toEqual({ state: 'busy', message: 'Too many tries. Wait a minute.' })
  })

  it('a dropped connection or a server error is "couldn\'t load", never "not found"', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await loadShared('tok', offline)).toEqual({ state: 'offline' })
    const broken = vi.fn(async () => {
      throw new ApiError('Bad Gateway', { status: 502 })
    })
    expect(await loadShared('tok', broken)).toEqual({ state: 'offline' })
  })
})
