// src/lib/media/sendObject.ts (browser only)
// Sends one object straight to storage in resumable pieces. The upload's
// address is kept until it is done, so after a dropped connection the next try
// goes on from the last piece that arrived.

import type { MediaTicket } from '@/services/types/mediaLibrary'
import { SendError } from './uploadQueue'

const addresses = new Map<string, string>()

export async function sendObject({ id, body, ticket, onProgress, signal }: {
  id: string
  body: Blob
  ticket: Extract<MediaTicket, { stored: false }>
  onProgress: (part: number) => void
  signal: AbortSignal
}): Promise<void> {
  const { Upload } = await import('tus-js-client')
  const { endpoint, headers, metadata, pieceBytes } = ticket.resumable
  // The address belongs to one stored object: a new place starts a new upload.
  const key = `${id}:${metadata.objectName}`
  const resumed = addresses.has(key)
  let arrived = false
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(body, {
      endpoint,
      headers,
      metadata,
      chunkSize: pieceBytes,
      uploadUrl: addresses.get(key) ?? null,
      uploadDataDuringCreation: true,
      retryDelays: [0, 1000, 3000],
      // Would keep the file's name and address in this browser.
      storeFingerprintForResuming: false,
      onProgress: (sent, total) => onProgress(total ? sent / total : 0),
      onChunkComplete: () => { arrived = true },
      onUploadUrlAvailable: () => { if (upload.url) addresses.set(key, upload.url) },
      onSuccess: () => {
        addresses.delete(key)
        resolve()
      },
      onError: (err) => {
        const status = 'originalResponse' in err ? err.originalResponse?.getStatus() ?? 0 : 0
        // It is there already: an earlier try got through and only its answer was lost. The server looks at what arrived.
        if (status === 409 || status === 410) {
          addresses.delete(key)
          reject(new SendError('The connection dropped.', true))
          return
        }
        // A long upload outlives its two-hour ticket: a new one goes on from the last piece that arrived.
        if ([400, 401, 403].includes(status) && (arrived || resumed)) {
          if (!arrived) addresses.delete(key)
          reject(new SendError('The connection dropped.', true))
          return
        }
        if (status >= 400 && status < 500) addresses.delete(key)
        reject(new SendError(
          status === 413 ? 'This file is too large to store.' : status >= 400 && status < 500 ? 'The file couldn’t be sent. Try again.' : 'The connection dropped.',
          status === 0 || status >= 500 || status === 423 || status === 429,
        ))
      },
    })
    signal.addEventListener('abort', () => {
      addresses.delete(key)
      void upload.abort()
      reject(new SendError('Stopped', false))
    }, { once: true })
    upload.start()
  })
}
