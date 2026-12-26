import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ startMediaUpload: vi.fn(), finishMediaUpload: vi.fn(), cancelMediaUpload: vi.fn(), findMediaDuplicates: vi.fn() }))
vi.mock('@/services/mediaLibraryService', () => api)

import { ApiError } from '@/services/apiClient'
import { createUploadQueue, SendError, summarize, type QueueDevice } from './uploadQueue'

type Fake = { name: string; size: number; type?: string }
const RULES = { accept: ['.jpg', '.pdf'], maxFileBytes: 1000, maxVideoBytes: 5000 }
const HERE = { folderId: null, label: 'Media Library' }
const jpg = (name: string): Fake => ({ name, size: 100, type: 'image/jpeg' })
const ticket = { stored: false, resumable: {}, put: {} }
const settled = (use: { getState: () => { rows: { status: string }[] } }) => vi.waitFor(() => {
  expect(use.getState().rows.every((r) => ['done', 'failed', 'duplicate'].includes(r.status))).toBe(true)
})

let n = 0
let device: { [K in keyof QueueDevice<Fake, string>]: ReturnType<typeof vi.fn> }
const make = () => createUploadQueue<Fake, string>(device as unknown as QueueDevice<Fake, string>)
beforeEach(() => {
  n = 0
  device = {
    newKey: vi.fn(() => `k${(n += 1)}`),
    readDate: vi.fn(async () => ({ takenAt: null, takenOffset: null })),
    prepare: vi.fn(async () => ({ width: 1, height: 1, copies: { view: { body: 'v', bytes: 10 }, thumb: { body: 't', bytes: 5 } } })),
    original: vi.fn((f: Fake) => f.name),
    send: vi.fn(async () => {}),
    untilOnline: vi.fn(async () => {}),
    wait: vi.fn(async () => {}),
    release: vi.fn(),
    save: vi.fn(),
  }
  api.startMediaUpload.mockReset().mockImplementation(async (b: { clientKey: string }) => ({ itemId: `item-${b.clientKey}`, status: 'pending', uploads: { original: ticket, view: ticket, thumb: ticket } }))
  api.finishMediaUpload.mockReset().mockImplementation(async (itemId: string) => ({ itemId, hasPreview: true }))
  api.cancelMediaUpload.mockReset().mockResolvedValue(null)
  api.findMediaDuplicates.mockReset().mockResolvedValue([])
})

describe('the upload queue', () => {
  it('sends 300 files a few at a time, and draws one photo at a time', async () => {
    let [sending, most, drawing, mostDrawn] = [0, 0, 0, 0]
    device.send.mockImplementation(async ({ body }: { body: string }) => {
      if (body === 'v' || body === 't') return
      most = Math.max(most, (sending += 1)); await new Promise((r) => setTimeout(r)); sending -= 1
    })
    const drawn = await device.prepare()
    device.prepare.mockImplementation(async () => { mostDrawn = Math.max(mostDrawn, (drawing += 1)); await Promise.resolve(); drawing -= 1; return drawn })
    const use = make()
    const landed = vi.fn()
    use.getState().onAdded(landed)
    await use.getState().add(Array.from({ length: 300 }, (_, i) => jpg(`p${i}.jpg`)), HERE, RULES)
    await vi.waitFor(() => expect(summarize(use.getState().rows)).toMatchObject({ total: 300, done: 300, progress: 1 }), 10_000)
    expect(landed).toHaveBeenCalledTimes(300)
    expect(most).toBeLessThanOrEqual(3)
    expect(mostDrawn).toBe(1)
    expect(device.release).toHaveBeenCalledTimes(300)
  })

  it('goes on after a dropped connection with the same key, without sending again what arrived', async () => {
    const use = make()
    // The original drops while its copies are still on their way: they finish before the next try.
    const landed: string[] = []
    device.send.mockRejectedValueOnce(new SendError('The connection dropped.', true)).mockImplementation(async ({ body }: { body: string }) => { await new Promise((r) => setTimeout(r, 10)); landed.push(body) })
    let atRetry: string[] = []
    api.startMediaUpload.mockImplementationOnce(async () => ({ itemId: 'i', status: 'pending', uploads: { original: ticket, view: ticket, thumb: ticket } }))
      .mockImplementationOnce(async () => { atRetry = [...landed]; return { itemId: 'i', status: 'pending', uploads: { original: ticket, view: { stored: true }, thumb: { stored: true } } } })
    await use.getState().add([jpg('a.jpg')], HERE, RULES)
    await settled(use)
    expect(use.getState().rows[0].status).toBe('done')
    expect(api.startMediaUpload.mock.calls.map(([b]) => b.clientKey)).toEqual(['k1', 'k1'])
    expect(atRetry).toEqual(['v', 't'])
    expect(device.send.mock.calls.map(([a]) => a.body)).toEqual(['a.jpg', 'v', 't', 'a.jpg'])
    expect(device.untilOnline).toHaveBeenCalledTimes(1)
    expect(use.getState().offline).toBe(false)
  })

  it('a large video outlasts any number of drops as long as it gets further each time, and is never drawn', async () => {
    const use = make()
    let tries = 0
    device.send.mockImplementation(async ({ onProgress }: { onProgress: (p: number) => void }) => {
      tries += 1
      onProgress(tries / 20)
      if (tries < 20) throw new SendError('The connection dropped.', true)
    })
    await use.getState().add([{ name: 'film.mov', size: 4000 }], HERE, { ...RULES, accept: ['.mov'] })
    await vi.waitFor(() => expect(use.getState().rows[0].status).toBe('done'), 5000)
    expect(tries).toBe(20)
    expect(device.prepare).not.toHaveBeenCalled()
    // One that never gets anywhere is given up.
    tries = 0
    device.send.mockImplementation(async () => { tries += 1; throw new SendError('The connection dropped.', true) })
    await use.getState().add([{ name: 'other.mov', size: 4000 }], HERE, { ...RULES, accept: ['.mov'] })
    await vi.waitFor(() => expect(use.getState().rows[1].status).toBe('failed'), 5000)
    expect(tries).toBe(6)
  })

  it('stops after a refusal, says why, and tries again when asked', async () => {
    const use = make()
    api.startMediaUpload.mockRejectedValueOnce(new ApiError('No.', { status: 403 }))
    await use.getState().add([jpg('a.jpg'), { name: 'b.exe', size: 5 }], HERE, RULES)
    await settled(use)
    const [a, b] = use.getState().rows
    expect(a).toMatchObject({ status: 'failed', error: 'No.', canRetry: true })
    expect(b).toMatchObject({ status: 'failed', canRetry: false })
    use.getState().retryFailed()
    await vi.waitFor(() => expect(use.getState().rows[0].status).toBe('done'))
    expect(use.getState().rows[1].status).toBe('failed')
  })

  it('one full library stops the files still waiting too', async () => {
    api.startMediaUpload.mockRejectedValue(new ApiError('Full.', { status: 409, code: 'STORAGE_FULL' }))
    const use = make()
    await use.getState().add(Array.from({ length: 20 }, (_, i) => jpg(`${i}.jpg`)), HERE, RULES)
    await settled(use)
    expect(use.getState().rows.every((r) => r.error === 'Full.')).toBe(true)
    expect(api.startMediaUpload.mock.calls.length).toBeLessThanOrEqual(4)
  })

  it('asks once about files already there, or picked twice', async () => {
    api.findMediaDuplicates.mockResolvedValue(['k1'])
    const use = make()
    await use.getState().add([jpg('a.jpg'), jpg('b.jpg'), jpg('b.jpg')], HERE, RULES)
    await settled(use)
    expect(use.getState().rows.map((r) => r.status)).toEqual(['duplicate', 'done', 'duplicate'])
    use.getState().answerDuplicates('keep')
    await vi.waitFor(() => expect(summarize(use.getState().rows).done).toBe(3))
    await use.getState().add([jpg('b.jpg')], HERE, RULES)
    use.getState().answerDuplicates('skip')
    expect(use.getState().rows).toHaveLength(3)
  })

  it('cancelling stops the sending and gives the place back', async () => {
    let signal: AbortSignal | undefined
    device.send.mockImplementation((a: { signal: AbortSignal }) => { signal = a.signal; return new Promise((_, no) => a.signal.addEventListener('abort', () => no(new SendError('Stopped', false)))) })
    const use = make()
    await use.getState().add([jpg('a.jpg')], HERE, RULES)
    await vi.waitFor(() => expect(signal).toBeDefined())
    use.getState().remove('k1')
    expect(signal?.aborted).toBe(true)
    expect(api.cancelMediaUpload).toHaveBeenCalledWith('item-k1')
    expect(use.getState().rows).toEqual([])
  })

  it('a restarted app goes on with what it kept, under the same keys', async () => {
    device.send.mockImplementation(() => new Promise(() => {}))
    const first = make()
    await first.getState().add([jpg('a.jpg')], HERE, RULES)
    const kept = device.save!.mock.calls.at(-1)![0]
    device.send.mockReset().mockResolvedValue(undefined)
    const second = make()
    second.getState().restore(kept)
    second.getState().restore(kept)
    await settled(second)
    expect(second.getState().rows).toHaveLength(1)
    expect(second.getState().rows[0]).toMatchObject({ key: 'k1', status: 'done' })
  })

  it('sends a whole folder’s files each to its own folder, and shows their pictures', async () => {
    device.picture = vi.fn((key: string) => `blob:${key}`)
    api.finishMediaUpload.mockImplementation(async (itemId: string) => ({ itemId, hasPreview: true, thumbUrl: `https://t/${itemId}` }))
    const use = make()
    const pictures = new Set<string | null>()
    use.subscribe((s) => s.rows.forEach((r) => pictures.add(r.thumb)))
    await use.getState().addAll([{ files: [jpg('a.jpg')], to: { folderId: 'f1', label: 'Trip' } }, { files: [jpg('a.jpg'), jpg('b.jpg')], to: { folderId: 'f2', label: 'Trip / Day 1' } }], RULES)
    await settled(use)
    expect(use.getState().rows.map((r) => [r.name, r.folderId, r.status])).toEqual([['a.jpg', 'f1', 'done'], ['a.jpg', 'f2', 'done'], ['b.jpg', 'f2', 'done']])
    expect(api.findMediaDuplicates.mock.calls.map(([to]) => to)).toEqual(['f1', 'f2'])
    expect([...pictures]).toEqual(expect.arrayContaining(['blob:k1', 'https://t/item-k1']))
  })
})
