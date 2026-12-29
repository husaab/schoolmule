// src/lib/emailRefusals.ts
// An email whose addresses someone types (a student view's certificates, an
// announcement's preview) can be refused before anything is sent: a new school
// on its trial has a daily limit, and a limit on addresses at a time.
// Unit-tested (emailRefusals.test.ts).

import { isApiError } from '@/services/apiClient'

const REFUSALS: Record<string, string> = {
  EMAILS_FULL: "Your school has reached today's email limit. Try again tomorrow.",
  TOO_MANY_RECIPIENTS: 'Send to at most 10 addresses at a time.',
}

/** The sentence for a refused email, else `fallback`. BAD_INPUT has several reasons, so the server's words say which. */
export function emailRefusalText(err: unknown, fallback: string): string {
  if (!isApiError(err) || !err.code) return fallback
  return REFUSALS[err.code] ?? (err.code === 'BAD_INPUT' ? err.message : fallback)
}
