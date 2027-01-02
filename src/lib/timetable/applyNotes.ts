// Plain-words notes for what the backend tells us after a planner setup is applied or a free
// timetable workspace is imported. Pure: no browser APIs, so the app copies this file as is.

export interface KeptAccount {
  id: string
  /** The teacher's new name. */
  name: string
  /** The name they had before, which is their staff account's name. */
  was: string
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const inner = (raw: unknown): unknown => {
  if (raw && typeof raw === 'object' && 'data' in raw) {
    const data = (raw as { data: unknown }).data
    if (data && typeof data === 'object') return data
  }
  return raw
}

/** `keptByAccount` from an answer, plain or inside `{ data }`. Missing or odd values give an empty list. */
export function keptAccountsFrom(raw: unknown): KeptAccount[] {
  const body = inner(raw) as { keptByAccount?: unknown } | null
  const list = body && typeof body === 'object' ? body.keptByAccount : null
  if (!Array.isArray(list)) return []
  const out: KeptAccount[] = []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const name = text(r.name)
    const was = text(r.was)
    if (name && was) out.push({ id: text(r.id), name, was })
  }
  return out
}

/** "Kept the staff account of Amina Test for Sr. Amina." Null when there is nothing to say. */
export function keptAccountsNote(kept: readonly KeptAccount[] | null | undefined): string | null {
  if (!kept || kept.length === 0) return null
  const parts = kept.map((k) => `${k.was} for ${k.name}`)
  const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `Kept the staff ${kept.length === 1 ? 'account' : 'accounts'} of ${joined}.`
}

/** "2 lessons couldn't be brought in, so check the drafts." Null for none. */
export function droppedLessonsNote(count: unknown): string | null {
  const n = typeof count === 'string' ? Number(count) : count
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const whole = Math.floor(n)
  if (whole <= 0) return null
  return `${whole} ${whole === 1 ? 'lesson' : 'lessons'} couldn't be brought in, so check the drafts.`
}

/** Every note for an import's done step, in the order to show them. */
export function importNotes(result: { droppedLessons?: unknown; keptByAccount?: readonly KeptAccount[] | null }): string[] {
  return [droppedLessonsNote(result.droppedLessons), keptAccountsNote(result.keptByAccount)].filter((s): s is string => s !== null)
}
