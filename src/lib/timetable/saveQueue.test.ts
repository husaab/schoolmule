import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveQueue, type SaveResult } from './saveQueue'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function deferred() {
  let resolve!: (v: SaveResult) => void
  const promise = new Promise<SaveResult>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const ok = async (): Promise<SaveResult> => ({ ok: true })

describe('createSaveQueue', () => {
  it('waits for a pause, then saves only the last change', async () => {
    const save = vi.fn(ok)
    const queue = createSaveQueue<string[]>(save, { delayMs: 800 })
    queue.push('s1', ['a'])
    queue.push('s1', ['b'])
    await vi.advanceTimersByTimeAsync(799)
    expect(save).not.toHaveBeenCalled()
    queue.push('s1', ['c'])
    await vi.advanceTimersByTimeAsync(799)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('s1', ['c'])
  })

  it('never sends two saves for a timetable at once: a change made while saving goes next (last write wins)', async () => {
    const first = deferred()
    const save = vi.fn<(id: string, value: number) => Promise<SaveResult>>().mockReturnValueOnce(first.promise).mockImplementation(ok)
    const queue = createSaveQueue<number>(save, { delayMs: 100 })
    queue.push('s1', 1)
    await vi.advanceTimersByTimeAsync(100)
    expect(save).toHaveBeenCalledTimes(1)
    queue.push('s1', 2)
    queue.push('s1', 3)
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    first.resolve({ ok: true })
    await vi.advanceTimersByTimeAsync(100)
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('s1', 3)
  })

  it('keeps each timetable apart', async () => {
    const save = vi.fn(ok)
    const queue = createSaveQueue<number>(save, { delayMs: 50 })
    queue.push('s1', 1)
    queue.push('s2', 2)
    queue.push('s1', 3)
    await vi.advanceTimersByTimeAsync(50)
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenCalledWith('s1', 3)
    expect(save).toHaveBeenCalledWith('s2', 2)
  })

  it('says when it is saving, when it is saved, and what went wrong', async () => {
    const states: string[] = []
    const save = vi.fn<(id: string, value: number) => Promise<SaveResult>>()
      .mockResolvedValueOnce({ ok: false, message: 'That change was not saved.' })
      .mockImplementation(ok)
    const queue = createSaveQueue<number>(save, { delayMs: 10, onState: (state, message) => states.push(message ? `${state}: ${message}` : state) })
    queue.push('s1', 1)
    await vi.advanceTimersByTimeAsync(10)
    expect(states).toEqual(['saving', 'error: That change was not saved.'])
    queue.push('s1', 2)
    await vi.advanceTimersByTimeAsync(10)
    expect(states).toEqual(['saving', 'error: That change was not saved.', 'saving', 'saved'])
  })

  it('treats a save that throws as an error and keeps working', async () => {
    const states: string[] = []
    const save = vi.fn<(id: string, value: number) => Promise<SaveResult>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(ok)
    const queue = createSaveQueue<number>(save, { delayMs: 10, onState: (state) => states.push(state), errorMessage: 'Not saved yet.' })
    queue.push('s1', 1)
    await vi.advanceTimersByTimeAsync(10)
    queue.push('s1', 2)
    await vi.advanceTimersByTimeAsync(10)
    expect(states).toEqual(['saving', 'error', 'saving', 'saved'])
    expect(save).toHaveBeenLastCalledWith('s1', 2)
  })

  it('flush saves what is waiting straight away; cancel drops it', async () => {
    const save = vi.fn(ok)
    const queue = createSaveQueue<number>(save, { delayMs: 10_000 })
    queue.push('s1', 1)
    expect(queue.pending()).toBe(true)
    await queue.flush()
    expect(save).toHaveBeenCalledWith('s1', 1)
    expect(queue.pending()).toBe(false)

    queue.push('s1', 2)
    queue.cancel()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(queue.pending()).toBe(false)
  })
})
