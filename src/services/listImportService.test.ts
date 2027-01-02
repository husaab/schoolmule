// What the list import calls send, and that a server without the feature
// answers "off" instead of failing.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const reportClientEvent = vi.fn()
vi.mock('./clientErrors', () => ({ reportClientEvent }))

import { applyBatch, checkBatch, createBatch, deleteBatch, getBatch, listImports, sendBatchInvites, undoBatch, updateSheet } from './listImportService'

const answer = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue({ ok: status < 400, status, statusText: '', headers: new Headers(), json: async () => body })

const sent = (): [url: string, method: string | undefined, body: unknown] => {
  const [url, config] = vi.mocked(fetch).mock.calls[0]
  return [String(url).replace(/^undefined/, ''), config?.method, typeof config?.body === 'string' ? JSON.parse(config.body) : config?.body]
}

describe('list import', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: () => null })
  })

  it('is off where the server doesn’t have it, and that is no failure to report', async () => {
    vi.stubGlobal('fetch', answer(404, { status: 'failed', code: 'NOT_FOUND', message: 'x' }))
    expect(await listImports()).toEqual({ enabled: false, batches: [] })
    expect(reportClientEvent).not.toHaveBeenCalled()
  })

  it('is off where the server says so', async () => {
    vi.stubGlobal('fetch', answer(200, { status: 'success', data: { enabled: false } }))
    expect(await listImports()).toEqual({ enabled: false, batches: [] })
    vi.stubGlobal('fetch', answer(200, { status: 'success', data: { enabled: true, batches: [{ batchId: 'b1' }] } }))
    expect(await listImports()).toEqual({ enabled: true, batches: [{ batchId: 'b1' }] })
    expect(reportClientEvent).not.toHaveBeenCalled()
  })

  it('any other failure is one', async () => {
    vi.stubGlobal('fetch', answer(500, { message: 'x' }))
    await expect(listImports()).rejects.toMatchObject({ status: 500 })
    expect(reportClientEvent).toHaveBeenCalledTimes(1)
  })

  it('sends the files together', async () => {
    vi.stubGlobal('fetch', answer(200, { status: 'success', data: { batchId: 'b1' } }))
    const files = [new File(['Name'], 'Students.csv'), new File(['Email'], 'Staff.csv')]
    expect(await createBatch(files)).toEqual({ batchId: 'b1' })
    const [url, method, body] = sent()
    expect([url, method]).toEqual(['/list-import/batches', 'POST'])
    expect((body as FormData).getAll('files').map((f) => (f as File).name)).toEqual(['Students.csv', 'Staff.csv'])
  })

  it('stops waiting for a check after a minute, and says so', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit) => new Promise((_answer, fail) => {
        signal?.addEventListener('abort', () => fail(new DOMException('Aborted', 'AbortError')))
      })))
      const said = expect(checkBatch('b1')).rejects.toMatchObject({ code: 'TIMEOUT', message: 'The check took longer than a minute, so we stopped waiting. Nothing was brought in. Check again.' })
      await vi.advanceTimersByTimeAsync(59_000)
      expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1_000)
      await said
    } finally {
      vi.useRealTimers()
    }
  })

  it('a check that fails in time fails as it is', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(checkBatch('b1')).rejects.toBeInstanceOf(TypeError)
  })

  it('keeps which file a refusal was about', async () => {
    vi.stubGlobal('fetch', answer(400, { status: 'failed', code: 'EMPTY_FILE', message: 'This file is empty.', file: 1 }))
    await expect(createBatch([new File(['Name'], 'Students.csv'), new File([''], 'Staff.csv')])).rejects.toMatchObject({ code: 'EMPTY_FILE', data: { file: 1 } })
  })

  it.each([
    ['getBatch', () => getBatch('b 1'), ['/list-import/batches/b%201', 'GET', undefined]],
    ['updateSheet', () => updateSheet('b1', 's1', { mapping: { 0: 'name', 1: null } }), ['/list-import/batches/b1/sheets/s1', 'PATCH', { mapping: { 0: 'name', 1: null } }]],
    ['checkBatch', () => checkBatch('b1'), ['/list-import/batches/b1/check', 'POST', undefined]],
    ['applyBatch', () => applyBatch('b1', 't1'), ['/list-import/batches/b1/apply', 'POST', { checkToken: 't1' }]],
    ['sendBatchInvites', () => sendBatchInvites('b1', 20), ['/list-import/batches/b1/invites', 'POST', { most: 20 }]],
    ['undoBatch', () => undoBatch('b1'), ['/list-import/batches/b1/undo', 'POST', undefined]],
    ['deleteBatch', () => deleteBatch('b1'), ['/list-import/batches/b1', 'DELETE', undefined]],
  ] as const)('%s', async (_name, call, expected) => {
    vi.stubGlobal('fetch', answer(200, { status: 'success', data: { ok: true } }))
    await call()
    expect(sent()).toEqual(expected)
  })
})
