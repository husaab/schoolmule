// src/lib/readOnly.ts
// A school that may look but not change anything for now: the server answers
// every save with 402 SCHOOL_READ_ONLY. Its own message is written for an
// administrator, and most pages show a failure's message to whoever pressed the
// button, a parent or a student too. So these words take its place everywhere.
// Pure, and the app copies it: name no price, no plan and no way to pay.

export const READ_ONLY_MESSAGE = "SchoolMule is read-only for your school right now, so this wasn't saved."

// The same school, saving something (402) or asking an AI (429; before that had a code of its own, 402).
const PAUSED_CODES = ['SCHOOL_READ_ONLY', 'AI_LIMIT_SCHOOL_PAUSED']

/** Nothing broke and trying again won't help: a plain notice, not an error. */
export const saysSchoolIsPaused = (code: string | null | undefined): boolean => PAUSED_CODES.includes(code ?? '')

type Refusal = { code?: string | null; message?: string } | null | undefined

export const isReadOnlyRefusal = (status: number, body: Refusal): boolean => status === 402 && body?.code === 'SCHOOL_READ_ONLY'

/**
 * What a failed request says to the person: the server's own message, or the
 * words above. Every wrapper around fetch takes a failure's message from here.
 */
export const refusalText = (status: number, body: Refusal): string | undefined => (isReadOnlyRefusal(status, body) ? READ_ONLY_MESSAGE : body?.message)
