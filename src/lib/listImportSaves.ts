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

/**
 * One more change to a sheet, in the same request where it can be. The server
 * puts a request on the sheet as kind and headings, then columns, then values:
 * a change that has to come after a later one of those goes in its own request.
 */
function addPatch(steps: SheetPatch[], patch: SheetPatch): SheetPatch[] {
  const last = steps[steps.length - 1]
  if (!last || (startsOver(patch) && (last.mapping || last.valueMaps)) || (patch.mapping && last.valueMaps)) return [...steps, patch]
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
  /** The import was removed. */
  gone: boolean
}

const NOT_SAVED = "Your change didn't save."

export const isGone = (err: unknown): boolean => isApiError(err) && err.status === 404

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
  const result: SaveResult = { unsaved: null, why: null, refused: null, gone: false }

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
        let now: ImportBatch
        try {
          now = await tools.getBatch()
        } catch (lookErr) {
          if (isGone(lookErr)) return { unsaved: null, why: null, refused: null, gone: true }
          keep(lookErr)
          break
        }
        if (now.status !== 'draft') {
          tools.showBatch(now)
          return { unsaved: null, why: null, refused: null, gone: false }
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
    s.columns.map((c) => [c.index, c.mappedTo]),
    READ_FIELDS.map((f) => Object.entries(s.valueMaps[f] ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))),
  ]))

export type CheckOutcome =
  /** `of` is what was checked (setupOf): the answer is good only while the sheets are still that. */
  | { outcome: 'checked'; check: ImportCheck; of: string }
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
  const of = setupOf(tools.sheets())
  const check = await tools.check()
  return setupOf(tools.sheets()) === of ? { outcome: 'checked', check, of } : { outcome: 'changed' }
}
