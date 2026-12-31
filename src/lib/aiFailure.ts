// src/lib/aiFailure.ts
// What to say when an AI feature refuses. The server's AI_LIMIT_ codes come
// with a sentence that says why and until when (schoolmule-backend/services/
// aiUsage.js), so it is shown as it is; any other failure keeps the page's own
// words. A read-only school's AI is off: that is a plain notice, not an error,
// and pressing again won't help. Pure (aiFailure.test.ts).

import { saysSchoolIsPaused } from '@/lib/readOnly'

/** One of the app's AI routes (src/app/api/ai) said no: its message, and the backend's code when it was a limit. */
export class AiRefused extends Error {
  constructor(message: string, readonly code: string | null) {
    super(message)
    this.name = 'AiRefused'
  }
}

/** The error to throw for an answer that isn't ok. `fallback` is for one that says nothing. */
export async function refusedBy(res: Response, fallback = 'The AI could not answer.'): Promise<AiRefused> {
  const body: { error?: unknown; code?: unknown } | null = await res.json().catch(() => null)
  return new AiRefused(typeof body?.error === 'string' && body.error ? body.error : fallback, typeof body?.code === 'string' ? body.code : null)
}

export interface AiFailure {
  text: string
  /** The school's AI is off: draw it as a plain notice. */
  paused: boolean
  /** Whether trying again could help. */
  retry: boolean
}

const codeOf = (err: unknown): string => {
  const code = err instanceof Error ? (err as { code?: unknown }).code : null
  return typeof code === 'string' ? code : ''
}

/** `err` is what refusedBy or the API client threw; `fallback` the page's own words for everything but a limit. */
export function aiFailure(err: unknown, fallback: string): AiFailure {
  const code = codeOf(err)
  const paused = saysSchoolIsPaused(code)
  if (!paused && !code.startsWith('AI_LIMIT_')) return { text: fallback, paused: false, retry: true }
  // The one limit that is over in minutes: the server couldn't count just now.
  return { text: (err as Error).message || fallback, paused, retry: code === 'AI_LIMIT_UNREADABLE' }
}
