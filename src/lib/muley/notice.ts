// src/lib/muley/notice.ts
// What Muley tells people before their first question: what it sends to
// OpenAI, and that it can be wrong (Apple 5.1.2(i)). Teachers and admins read
// the staff text, parents their own. The server keeps who pressed Continue on
// which version (schoolmule-backend services/assistant/notice.js holds the
// same numbers) and answers nothing until then. Change a text here, bump its
// number here and there, and everyone reads it once more.
// Every claim here is also in the privacy policy's Muley section.

export const NOTICE_VERSIONS = { STAFF: 1, PARENT: 1 } as const

export type MuleyNotice = {
  version: number
  title: string
  intro: string
  points: string[]
  privacyHref: string
}

const NEVER_SENT = 'Never sent: education numbers, contact details, health information or passwords.'
const NOT_TRAINED = "OpenAI doesn't use them to train its models, and may keep them for up to 30 days to check for abuse."

const STAFF: MuleyNotice = {
  version: NOTICE_VERSIONS.STAFF,
  title: 'Before you start',
  intro: 'Muley uses OpenAI to answer. Your question, and the school records Muley reads to answer it (like class lists, marks and attendance, by student name), are sent to OpenAI.',
  points: [NEVER_SENT, NOT_TRAINED, 'Muley can be wrong: check what matters. Nothing changes until you press Save.'],
  privacyHref: '/privacy',
}

const PARENT: MuleyNotice = {
  version: NOTICE_VERSIONS.PARENT,
  title: 'Before you start',
  intro: "Muley uses OpenAI to answer. Your question, and what Muley reads to answer it (your children's grades, attendance and classwork that the school shares with you), are sent to OpenAI.",
  points: [NEVER_SENT, NOT_TRAINED, 'Muley can be wrong: check what matters.'],
  privacyHref: '/privacy',
}

/** The notice for a view: parents read their own, every staff view the staff one. */
export const noticeFor = (view: string | null | undefined): MuleyNotice => (view === 'PARENT' ? PARENT : STAFF)
