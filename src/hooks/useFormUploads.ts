// src/hooks/useFormUploads.ts
// The files a family adds to a public form. Each goes straight from the
// browser to private storage in resumable pieces, a few at a time; one that
// fails keeps its row, with Try again, and never touches the rest of the form.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { completeUpload, PublicFormError, removeUpload, reserveUpload } from '@/services/registrationPublicService'
import { fileProblem, type UploadItem } from '@/lib/formFiles'
import type { UploadRules, UploadTicket } from '@/services/types/registration'

const AT_ONCE = 3
/** The size Supabase asks for in every piece but the last. */
const PIECE = 6 * 1024 * 1024
const BUSY_WAITS = [5_000, 15_000, 30_000, 60_000]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Asks again when the server is busy (many families on one network) or can't be reached for a moment. */
async function patiently<T>(ask: () => Promise<T>, stillWanted: () => boolean): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await ask()
    } catch (err) {
      const passing = !(err instanceof PublicFormError) || err.status === 429 || err.status >= 500
      if (!passing || attempt >= BUSY_WAITS.length || !stillWanted()) throw err
      await wait(err instanceof PublicFormError && err.status === 429 ? BUSY_WAITS[attempt] : 1500 * (attempt + 1))
    }
  }
}

/** Sends one file. `onAbort` is handed the way to stop it. */
async function send(file: File, ticket: UploadTicket, onProgress: (part: number) => void, onAbort: (abort: () => void) => void): Promise<void> {
  // Loaded with the first file: most forms never need it.
  const { Upload } = await import('tus-js-client')
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: ticket.upload.endpoint,
      headers: { 'x-signature': ticket.upload.token },
      metadata: { bucketName: ticket.upload.bucket, objectName: ticket.upload.path, contentType: ticket.upload.contentType, cacheControl: '0' },
      chunkSize: PIECE,
      uploadDataDuringCreation: true,
      retryDelays: [0, 2000, 5000, 10_000, 20_000, 30_000],
      // Would keep the file's name and address in this browser.
      storeFingerprintForResuming: false,
      onProgress: (sent, total) => onProgress(total ? sent / total : 0),
      onSuccess: () => resolve(),
      onError: () => reject(new Error('The connection dropped. Try again.')),
    })
    onAbort(() => {
      void upload.abort()
      reject(new Error('Stopped'))
    })
    upload.start()
  })
}

export function useFormUploads(schoolSlug: string, formSlug: string, rules: UploadRules | null | undefined) {
  const [items, setItems] = useState<UploadItem[]>([])
  const files = useRef(new Map<string, File>())
  const aborts = useRef(new Map<string, () => void>())
  const queue = useRef<string[]>([])
  const running = useRef(0)
  /** The rows still on the page: an answer for any other is dropped. */
  const wanted = useRef(new Set<string>())

  useEffect(() => {
    const stops = aborts.current
    const rows = wanted.current
    return () => {
      rows.clear()
      stops.forEach((stop) => stop())
    }
  }, [])

  const patch = useCallback((id: string, change: Partial<UploadItem>) => {
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)))
  }, [])

  const drop = useCallback((fileId: string, secret: string) => {
    // The server clears unsent files by itself, so a failure here is fine.
    removeUpload(schoolSlug, formSlug, fileId, secret).catch(() => {})
  }, [schoolSlug, formSlug])

  const run = useCallback(async (id: string, fieldId: string) => {
    const file = files.current.get(id)
    const isWanted = () => wanted.current.has(id)
    if (!file || !isWanted()) return
    let ticket: UploadTicket | null = null
    try {
      patch(id, { status: 'uploading', progress: 0, error: null })
      ticket = await patiently(() => reserveUpload(schoolSlug, formSlug, { fieldId, fileName: file.name, sizeBytes: file.size, mimeType: file.type }), isWanted)
      if (!isWanted()) throw new Error('Stopped')
      await send(file, ticket, (progress) => patch(id, { progress }), (abort) => aborts.current.set(id, abort))
      const { fileId, secret } = ticket
      await patiently(() => completeUpload(schoolSlug, formSlug, fileId, secret), isWanted)
      if (!isWanted()) throw new Error('Stopped')
      patch(id, { status: 'done', progress: 1, fileId, secret })
    } catch (err) {
      if (ticket) drop(ticket.fileId, ticket.secret)
      const refused = err instanceof PublicFormError ? err : null
      patch(id, {
        status: 'failed',
        error: refused || (err instanceof Error && err.name === 'Error') ? (err as Error).message : 'The upload didn’t work. Check your connection and try again.',
        canRetry: !refused || !['FILE_TYPE', 'FILE_EMPTY', 'FILE_TOO_LARGE', 'FILE_CONTENTS'].includes(refused.code ?? ''),
      })
    } finally {
      aborts.current.delete(id)
    }
  }, [schoolSlug, formSlug, patch, drop])

  const fieldOf = useRef(new Map<string, string>())
  const pump = useCallback(() => {
    while (running.current < AT_ONCE && queue.current.length > 0) {
      const id = queue.current.shift()!
      running.current += 1
      void run(id, fieldOf.current.get(id) ?? '').finally(() => {
        running.current -= 1
        pump()
      })
    }
  }, [run])

  const add = useCallback((fieldId: string, picked: File[], slot: string = fieldId) => {
    if (!rules) return
    const rows = picked.map((file): UploadItem => {
      const id = crypto.randomUUID()
      const problem = fileProblem(file, rules)
      wanted.current.add(id)
      fieldOf.current.set(id, fieldId)
      if (!problem) {
        files.current.set(id, file)
        queue.current.push(id)
      }
      return {
        id, fieldId, slot, name: file.name, size: file.size, status: problem ? 'failed' : 'waiting', progress: 0, error: problem, canRetry: false, fileId: null, secret: null,
      }
    })
    setItems((all) => [...all, ...rows])
    pump()
  }, [rules, pump])

  const retry = useCallback((id: string) => {
    patch(id, { status: 'waiting', progress: 0, error: null, fileId: null, secret: null })
    queue.current.push(id)
    pump()
  }, [patch, pump])

  const remove = useCallback((item: UploadItem) => {
    wanted.current.delete(item.id)
    queue.current = queue.current.filter((id) => id !== item.id)
    aborts.current.get(item.id)?.()
    files.current.delete(item.id)
    if (item.fileId && item.secret) drop(item.fileId, item.secret)
    setItems((all) => all.filter((i) => i.id !== item.id))
  }, [drop])

  /** The server says these never came through: they go again with Try again. */
  const markGone = useCallback((fileIds: string[]) => {
    setItems((all) => all.map((i) => (i.fileId && fileIds.includes(i.fileId)
      ? { ...i, status: 'failed', error: 'This file didn’t come through.', canRetry: true, fileId: null, secret: null }
      : i)))
  }, [])

  return { items, add, retry, remove, markGone }
}
