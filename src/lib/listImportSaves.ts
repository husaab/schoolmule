// src/lib/listImportSaves.ts
// Saving what an admin corrects on "What we found" (components/listImport),
// and checking only what is saved. The calls are passed in, so the order of
// things is tested without a page (listImportSaves.test.ts).

import { READ_FIELDS, failureText, withValues } from '@/lib/listImport'
import { isApiError } from '@/services/apiClient'
import type { ImportBatch, ImportCheck, ImportSheet, SheetPatch } from '@/services/types/listImport'

// ── What is waiting ────────────────────────────────────────────────────────

/** Changes waiting to be saved: for each sheet, in the order they have to be sent. */
export type SheetPatches = Record<string, SheetPatch[]>

/** Another kind, or headings in another row: the server works the columns out again. */
export const startsOver = (patch: SheetPatch): boolean => patch.kind !== undefined || patch.headerRow !== undefined

export const isStartingOver = (steps: readonly SheetPatch[] | undefined): boolean => Boolean(steps?.some(startsOver))

/** The order in which the server puts one request on a sheet. */
const STAGES: readonly (readonly (keyof SheetPatch)[])[] = [['kind', 'headerRow'], ['mapping'], ['valueMaps'], ['nameOrder']]
const stagesOf = (patch: SheetPatch): number[] => STAGES.flatMap((keys, i) => (keys.some((k) => patch[k] !== undefined) ? [i] : []))

/**
 * One more change to a sheet, in the same request where it can be: one that
 * the server would put on before something changed earlier goes in its own.
 */
function addPatch(steps: SheetPatch[], patch: SheetPatch): SheetPatch[] {
  const last = steps[steps.length - 1]
  if (!last || Math.min(...stagesOf(patch)) < Math.max(...stagesOf(last))) return [...steps, patch]
  const together: SheetPatch = { ...last, ...patch }
  if (last.mapping && patch.mapping) together.mapping = { ...last.mapping, ...patch.mapping }
  if (last.valueMaps && patch.valueMaps) together.valueMaps = withValues(last.valueMaps, patch.valueMaps)
  return [...steps.slice(0, -1), together]
}

/** An older set of changes with a newer one after it. */
export function mergePatches(older: SheetPatches, newer: SheetPatches): SheetPatches {
  const merged = { ...older }
  for (const [sheetId, steps] of Object.entries(newer)) merged[sheetId] = steps.reduce(addPatch, older[sheetId] ?? [])
  return merged
}

// ── Saving it ──────────────────────────────────────────────────────────────

export interface SaveTools {
  updateSheet: (sheetId: string, patch: SheetPatch) => Promise<ImportBatch>
  getBatch: () => Promise<ImportBatch>
  /** How many times the admin has changed this sheet, read now. */
  changesOf: (sheetId: string) => number
  showSheet: (sheet: ImportSheet) => void
  showBatch: (batch: ImportBatch) => void
}

export interface SaveResult {
  /** What didn't reach the server, to send again, and why. */
  unsaved: SheetPatches | null
  why: string | null
  /** The server won't have a change: its words. The sheet is back to what the server has. */
  refused: string | null
  /** There is nothing left to save to. */
  ended: Ended | null
}

/** The import was removed, or its lists are no longer kept. */
export type Ended = 'removed' | 'expired'

const NOT_SAVED = "Your change didn't save."

export function endedBy(err: unknown): Ended | null {
  if (!isApiError(err)) return null
  return err.status === 404 ? 'removed' : err.code === 'EXPIRED' ? 'expired' : null
}

/** The server won't have this change, however often it is sent. */
const isRefusal = (err: unknown): boolean => isApiError(err) && err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status)

export async function saveSheets(patches: SheetPatches, tools: SaveTools): Promise<SaveResult> {
  const sheetIds = Object.keys(patches)
  // All of them now: while one sheet is being saved, another can be changed again.
  const sentAt = new Map(sheetIds.map((id) => [id, tools.changesOf(id)]))
  const show = (id: string, { sheets }: ImportBatch) => {
    const sheet = sheets.find((s) => s.sheetId === id)
    if (sheet && tools.changesOf(id) === sentAt.get(id)) tools.showSheet(sheet)
  }
  const over = (ended: Ended | null): SaveResult => ({ unsaved: null, why: null, refused: null, ended })
  const result = over(null)

  for (const id of sheetIds) {
    const steps = patches[id]
    for (const [i, step] of steps.entries()) {
      const isLast = i === steps.length - 1
      const keep = (err: unknown) => {
        result.unsaved = { ...result.unsaved, [id]: steps.slice(i) }
        result.why = failureText(err, NOT_SAVED)
      }
      try {
        const saved = await tools.updateSheet(id, step)
        if (isLast) show(id, saved)
      } catch (err) {
        if (!isRefusal(err)) {
          keep(err)
          break
        }
        if (endedBy(err) === 'expired') return over('expired')
        let now: ImportBatch
        try {
          now = await tools.getBatch()
        } catch (lookErr) {
          if (endedBy(lookErr)) return over(endedBy(lookErr))
          keep(lookErr)
          break
        }
        if (now.status !== 'draft') {
          tools.showBatch(now)
          return over(null)
        }
        result.refused = failureText(err, NOT_SAVED)
        if (isLast) show(id, now)
      }
    }
  }
  return result
}

// ── Checking what is saved ─────────────────────────────────────────────────

/** Everything on the sheets that decides what comes in, as one comparable text. */
export const setupOf = (sheets: readonly ImportSheet[]): string =>
  JSON.stringify(sheets.map((s) => [
    s.sheetId,
    s.kind,
    s.headerRow ?? null,
    s.nameOrder ?? null,
    s.columns.map((c) => [c.index, c.mappedTo]),
    READ_FIELDS.map((f) => Object.entries(s.valueMaps[f] ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))),
  ]))

export type CheckOutcome =
  | { outcome: 'checked'; check: ImportCheck }
  | { outcome: 'unsaved' | 'refused' | 'changed' }

/** Saves what is waiting, then checks, and answers only about what is saved. */
export async function checkSaved(tools: {
  flush: () => Promise<void>
  hasFailures: () => boolean
  /** How many changes the server has refused so far. */
  refusals: () => number
  /** The sheets on the page, read now. */
  sheets: () => readonly ImportSheet[]
  check: () => Promise<ImportCheck>
}): Promise<CheckOutcome> {
  const refusedBefore = tools.refusals()
  await tools.flush()
  if (tools.hasFailures()) return { outcome: 'unsaved' }
  if (tools.refusals() !== refusedBefore) return { outcome: 'refused' }
  const before = setupOf(tools.sheets())
  const check = await tools.check()
  return setupOf(tools.sheets()) === before ? { outcome: 'checked', check } : { outcome: 'changed' }
}
