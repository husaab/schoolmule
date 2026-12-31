// src/lib/emailRefusals.ts
// An email whose addresses someone types (a student view's certificates, an
// announcement's preview) can be refused before anything is sent: a new school
// on its trial has a daily limit, and a limit on addresses at a time.
// Unit-tested (emailRefusals.test.ts).

import { isApiError } from '@/services/apiClient'

/** Refusals whose own words say what to do. The limits are the server's, so the numbers are too. */
const SAID_WELL = ['EMAILS_FULL', 'TOO_MANY_RECIPIENTS', 'BAD_INPUT']

/** The server's sentence for a refused email, else `fallback`. */
export const emailRefusalText = (err: unknown, fallback: string): string =>
  (isApiError(err) && err.code && SAID_WELL.includes(err.code) && err.message) || fallback
