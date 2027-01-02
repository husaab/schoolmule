// Corrections on "What we found": what is sent, in which order, and what an
// answer may and may not do to newer changes. And that a check is only ever
// about what is saved.
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { ImportBatch, ImportCheck, ImportSheet, SheetPatch } from '@/services/types/listImport'
import { checkSaved, isStartingOver, mergePatches, saveSheets, setupOf, type SaveTools } from './listImportSaves'

const sheet = (sheetId: string, mappedTo: string | null = null, over: Partial<ImportSheet> = {}): ImportSheet => ({
  sheetId, fileName: `${sheetId}.csv`, sheetName: null, kind: 'students', kindSource: 'ai', rowCount: 3, headerRow: 1,
  columns: [{ index: 0, heading: 'A', type: 'text', filled: 3, distinct: 3, mappedTo, confidence: 1 }], valueMaps: {}, sampleRows: [], fields: [], ...over,
})
const batch = (sheets: ImportSheet[], over: Partial<ImportBatch> = {}): ImportBatch =>
  ({ batchId: 'b1', status: 'draft', createdAt: '2026-12-29T15:00:00Z', appliedAt: null, summary: null, sheets, ...over })

const refusal = new ApiError("Two columns can't both go to Grade.", { status: 400, code: 'FIELD_TWICE' })
const notFound = new ApiError("We can't find that import.", { status: 404, code: 'NOT_FOUND' })
const offline = new TypeError('Failed to fetch')
const to = (field: string | null): SheetPatch => ({ mapping: { 0: field } })

/** A page with sheets on it: `edit` is the admin changing one. */
function page(answers: Partial<SaveTools> = {}) {
  const shown: Record<string, string | null> = {}
  const changes: Record<string, number> = {}
  const tools: SaveTools = {
    updateSheet: vi.fn(async (id: string, patch: SheetPatch) => batch([sheet('a'), sheet('b')].map((s) => (s.sheetId === id ? sheet(id, patch.mapping?.[0] ?? null) : s)))),
    getBatch: vi.fn(async () => batch([sheet('a', 'server'), sheet('b', 'server')])),
    changesOf: (id) => changes[id] ?? 0,
    showSheet: vi.fn((s: ImportSheet) => { shown[s.sheetId] = s.columns[0].mappedTo }),
    showBatch: vi.fn(),
    ...answers,
  }
  const edit = (id: string, field: string) => { changes[id] = (changes[id] ?? 0) + 1; shown[id] = field }
  return { shown, tools, edit }
}

describe('changes waiting to be saved', () => {
  it('are put together, sheet by sheet', () => {
    expect(mergePatches({ a: [{ mapping: { 0: 'name', 1: 'grade' } }] }, { a: [{ mapping: { 0: null } }], b: [{ kind: 'skip' }] }))
      .toEqual({ a: [{ mapping: { 0: null, 1: 'grade' } }], b: [{ kind: 'skip' }] })
    expect(mergePatches({ a: [{ valueMaps: { grade: { K: 'SK' } } }] }, { a: [{ valueMaps: { grade: { 'Gr. 4': '4' }, gender: { F: 'female' } } }] }))
      .toEqual({ a: [{ valueMaps: { grade: { K: 'SK', 'Gr. 4': '4' }, gender: { F: 'female' } } }] })
    expect(mergePatches({ a: [{ kind: 'staff' }] }, { a: [{ mapping: { 0: 'email' } }] })).toEqual({ a: [{ kind: 'staff', mapping: { 0: 'email' } }] })
    expect(mergePatches({ a: [{ kind: 'staff' }] }, { a: [{ headerRow: 2 }] })).toEqual({ a: [{ kind: 'staff', headerRow: 2 }] })
  })

  it('keep a column choice made before another kind or heading row: it goes first', () => {
    expect(mergePatches({ a: [to('motherEmail')] }, { a: [{ headerRow: 2 }] })).toEqual({ a: [to('motherEmail'), { headerRow: 2 }] })
    expect(mergePatches({ a: [to('motherEmail')] }, { a: [{ kind: 'staff' }] })).toEqual({ a: [to('motherEmail'), { kind: 'staff' }] })
    // A value was read another way, then its column was let go: the server takes the value only while the column is there.
    expect(mergePatches({ a: [{ valueMaps: { grade: { K: 'SK' } } }] }, { a: [to(null)] })).toEqual({ a: [{ valueMaps: { grade: { K: 'SK' } } }, to(null)] })
  })

  it('and the order of the names, which the server looks at last', () => {
    expect(mergePatches({ a: [to('name')] }, { a: [{ nameOrder: 'last_first' }] })).toEqual({ a: [{ ...to('name'), nameOrder: 'last_first' }] })
    // The column with the names was let go afterwards: together, the server would refuse both.
    expect(mergePatches({ a: [{ nameOrder: 'last_first' }] }, { a: [to(null)] })).toEqual({ a: [{ nameOrder: 'last_first' }, to(null)] })
    expect(mergePatches({ a: [{ nameOrder: 'last_first' }] }, { a: [{ kind: 'staff' }] })).toEqual({ a: [{ nameOrder: 'last_first' }, { kind: 'staff' }] })
  })

  it('know when a sheet’s columns are being worked out again', () => {
    expect(isStartingOver([to('name'), { kind: 'staff' }])).toBe(true)
    expect(isStartingOver([{ headerRow: 0 }])).toBe(true)
    expect(isStartingOver([to('name')])).toBe(false)
    expect(isStartingOver(undefined)).toBe(false)
  })
})

describe('saveSheets', () => {
  it('sends each sheet’s changes in order and shows its last answer', async () => {
    const { shown, tools } = page()
    expect(await saveSheets({ a: [to('motherEmail'), { headerRow: 2 }], b: [to('name')] }, tools)).toEqual({ unsaved: null, why: null, refused: null, ended: null })
    expect(vi.mocked(tools.updateSheet).mock.calls).toEqual([['a', to('motherEmail')], ['a', { headerRow: 2 }], ['b', to('name')]])
    expect(tools.showSheet).toHaveBeenCalledTimes(2)
    expect(shown).toEqual({ a: null, b: 'name' })
  })

  it('an answer never undoes a change made since it was sent', async () => {
    const { shown, tools, edit } = page()
    edit('a', 'name')
    vi.mocked(tools.updateSheet).mockImplementationOnce(async () => { edit('a', 'grade'); return batch([sheet('a', 'name')]) })
    await saveSheets({ a: [to('name')] }, tools)
    expect(shown.a).toBe('grade')
  })

  it('nor one made to a second sheet while the first was still being saved', async () => {
    const { shown, tools, edit } = page()
    edit('a', 'name')
    edit('b', 'name')
    vi.mocked(tools.updateSheet).mockImplementationOnce(async () => { edit('b', 'grade'); return batch([sheet('a', 'name'), sheet('b')]) })
    await saveSheets({ a: [to('name')], b: [to('name')] }, tools)
    expect(shown).toEqual({ a: 'name', b: 'grade' })
  })

  it('a refused change goes back to what the server has, and the other sheet still saves', async () => {
    const { shown, tools } = page()
    vi.mocked(tools.updateSheet).mockRejectedValueOnce(refusal)
    expect(await saveSheets({ a: [to('grade')], b: [to('name')] }, tools)).toEqual({ unsaved: null, why: null, refused: "Two columns can't both go to Grade.", ended: null })
    expect(shown).toEqual({ a: 'server', b: 'name' })
    expect(tools.showBatch).not.toHaveBeenCalled()
  })

  it('a refusal doesn’t undo a newer change to that sheet either', async () => {
    const { shown, tools, edit } = page()
    vi.mocked(tools.updateSheet).mockImplementationOnce(async () => { edit('a', 'oen'); throw refusal })
    expect((await saveSheets({ a: [to('grade')] }, tools)).refused).toBeTruthy()
    expect(shown.a).toBe('oen')
  })

  it('keeps for Retry only what didn’t reach the server', async () => {
    const { shown, tools } = page()
    vi.mocked(tools.updateSheet).mockImplementationOnce(async () => batch([sheet('a', 'name')])).mockRejectedValueOnce(offline)
    expect(await saveSheets({ a: [to('name')], b: [to('grade'), { kind: 'staff' }] }, tools)).toMatchObject({
      unsaved: { b: [to('grade'), { kind: 'staff' }] }, why: expect.stringMatching(/couldn't reach SchoolMule/), refused: null, ended: null,
    })
    expect(shown).toEqual({ a: 'name' })
    // The first of a sheet's two changes got there: only the second waits.
    vi.mocked(tools.updateSheet).mockImplementationOnce(async () => batch([sheet('b', 'grade')])).mockRejectedValueOnce(new ApiError('x', { status: 503 }))
    expect((await saveSheets({ b: [to('grade'), { kind: 'staff' }] }, tools)).unsaved).toEqual({ b: [{ kind: 'staff' }] })
  })

  it('a refusal it can’t look into yet is kept too', async () => {
    const { tools } = page({ getBatch: vi.fn().mockRejectedValue(offline) })
    vi.mocked(tools.updateSheet).mockRejectedValueOnce(refusal)
    expect(await saveSheets({ a: [to('grade')] }, tools)).toMatchObject({ unsaved: { a: [to('grade')] }, refused: null, ended: null })
  })

  it('stops when the import was removed', async () => {
    const { tools } = page({ getBatch: vi.fn().mockRejectedValue(notFound), updateSheet: vi.fn().mockRejectedValue(notFound) })
    expect(await saveSheets({ a: [to('grade')], b: [to('name')] }, tools)).toEqual({ unsaved: null, why: null, refused: null, ended: 'removed' })
    expect(tools.updateSheet).toHaveBeenCalledTimes(1)
  })

  it('and when its lists are no longer kept', async () => {
    const { tools } = page({ updateSheet: vi.fn().mockRejectedValue(new ApiError('Lists are kept for 30 days.', { status: 409, code: 'EXPIRED' })) })
    expect(await saveSheets({ a: [to('grade')], b: [to('name')] }, tools)).toMatchObject({ unsaved: null, ended: 'expired' })
    expect(tools.updateSheet).toHaveBeenCalledTimes(1)
  })

  it('and when it was finished somewhere else, which it shows', async () => {
    const done = batch([sheet('a')], { status: 'applied' })
    const { tools } = page({ getBatch: vi.fn().mockResolvedValue(done) })
    vi.mocked(tools.updateSheet).mockRejectedValueOnce(new ApiError('Already done.', { status: 409, code: 'NOT_A_DRAFT' }))
    expect(await saveSheets({ a: [to('grade')], b: [to('name')] }, tools)).toEqual({ unsaved: null, why: null, refused: null, ended: null })
    expect(tools.showBatch).toHaveBeenCalledWith(done)
    expect(tools.updateSheet).toHaveBeenCalledTimes(1)
  })
})

describe('setupOf', () => {
  it('is the same for the same choices, however they are ordered', () => {
    const one = sheet('a', 'grade', { valueMaps: { grade: { 'Gr. 4': '4', K: null } } })
    const two = sheet('a', 'grade', { valueMaps: { grade: { K: null, 'Gr. 4': '4' } }, sampleRows: [['x']], kindSource: 'admin' })
    expect(setupOf([one])).toBe(setupOf([two]))
  })

  it('differs with anything that changes what comes in', () => {
    const base = sheet('a', 'grade', { valueMaps: { grade: { K: null } } })
    const others = [
      sheet('a', 'gender', { valueMaps: { grade: { K: null } } }),
      sheet('a', 'grade', { valueMaps: { grade: { K: 'SK' } } }),
      { ...base, kind: 'staff' as const },
      { ...base, headerRow: 2 },
      { ...base, nameOrder: 'last_first' as const },
    ]
    for (const other of others) expect(setupOf([other])).not.toBe(setupOf([base]))
  })
})

describe('checkSaved', () => {
  const none = { create: 0, already: 0, problems: 0 }
  const answer: ImportCheck = {
    counts: { students: { create: 3, already: 0, problems: 0 }, staff: none, parents: none, classes: none }, problems: [], problemCounts: {}, ready: true,
    newStudents: [], newStudentsTotal: 0, newStaff: [], newStaffTotal: 0, newParents: [], newParentsTotal: 0, admins: [], adminsTotal: 0, classPlan: [], classPlanTotal: 0, changedColumns: [], enrolSummary: null, checkToken: 't1',
  }
  const flow = (over: Partial<Parameters<typeof checkSaved>[0]> = {}) => {
    const now = { sheets: [sheet('a', 'name')] }
    return { now, args: { flush: vi.fn(async () => {}), hasFailures: () => false, refusals: () => 0, sheets: () => now.sheets, check: vi.fn(async () => answer), ...over } }
  }

  it('saves first, then checks', async () => {
    const { now, args } = flow()
    args.flush = vi.fn(async () => { now.sheets = [sheet('a', 'grade')] })
    expect(await checkSaved(args)).toEqual({ outcome: 'checked', check: answer })
  })

  it('never checks past a change that didn’t save, or that the server refused', async () => {
    const unsaved = flow({ hasFailures: () => true })
    expect(await checkSaved(unsaved.args)).toEqual({ outcome: 'unsaved' })
    let refusals = 2
    const refused = flow({ refusals: () => refusals, flush: vi.fn(async () => { refusals = 3 }) })
    expect(await checkSaved(refused.args)).toEqual({ outcome: 'refused' })
    for (const { args } of [unsaved, refused]) expect(args.check).not.toHaveBeenCalled()
  })

  it('drops an answer about lists that changed while it was asked', async () => {
    const { now, args } = flow()
    args.check = vi.fn(async () => { now.sheets = [sheet('a', 'grade')]; return answer })
    expect(await checkSaved(args)).toEqual({ outcome: 'changed' })
  })
})
