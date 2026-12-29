// src/lib/messageInvites.ts
// What to tell staff when their message went out but a guardian's invitation
// didn't. A new school on its trial has a daily limit for invites; the
// guardian stays uninvited, and the next message on a day with room invites
// them. Pure (messageInvites.test.ts); the app copies it.

import { joinNames } from '@/lib/classroomText'
import type { InviteResult } from '@/services/types/messaging'

/** "Test Parent wasn't invited: today's invite limit is reached. …", or null when nobody was held back by it. */
export function inviteLimitNote(invites: InviteResult[] | undefined): string | null {
  const names = (invites ?? []).filter((i) => i.status === 'failed' && i.code === 'INVITES_FULL').map((i) => i.name)
  if (names.length === 0) return null
  return `${joinNames(names)} ${names.length === 1 ? "wasn't" : "weren't"} invited: today's invite limit is reached. They'll be invited with your next message tomorrow.`
}

/** Long enough to read the note. */
export const INVITE_NOTE_MS = 10_000
