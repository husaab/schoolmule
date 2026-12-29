import { describe, expect, it } from 'vitest'
import { PatchError, applyPatch, rebasePatch } from './patch'
import type { SetupPatch, TimetableSetup } from './types'
import { mapleSetup } from '@/test/timetableFixtures'

describe('applyPatch', () => {
  it('replaces a value', () => {
    const out = applyPatch(mapleSetup(), [{ op: 'replace', path: '/defaultMinutes', value: 45 }])
    expect(out.defaultMinutes).toBe(45)
  })

  it('adds to an object and appends to an array with "-"', () => {
    const out = applyPatch(mapleSetup(), [
      { op: 'add', path: '/people/-', value: { id: 't3', name: 'Another Teacher' } },
      { op: 'add', path: '/activities/0/maxPerDay', value: 1 },
    ])
    expect(out.people.map((p) => p.id)).toEqual(['t1', 't2', 't3'])
    expect(out.activities[0].maxPerDay).toBe(1)
  })

  it('adds at an index, shifting the rest', () => {
    const out = applyPatch(mapleSetup(), [{ op: 'add', path: '/people/0', value: { id: 'x', name: 'X' } }])
    expect(out.people.map((p) => p.id)).toEqual(['x', 't1', 't2'])
  })

  it('removes from arrays and objects', () => {
    const out = applyPatch(mapleSetup(), [
      { op: 'remove', path: '/people/1' },
      { op: 'remove', path: '/activities/1/placeId' },
    ])
    expect(out.people.map((p) => p.id)).toEqual(['t1'])
    expect('placeId' in out.activities[1]).toBe(false)
  })

  it('never mutates its input, and does not share values with the patch', () => {
    const setup = mapleSetup()
    const before = JSON.stringify(setup)
    const value = { id: 't3', name: 'Another Teacher' }
    const out = applyPatch(setup, [{ op: 'add', path: '/people/-', value }])
    expect(JSON.stringify(setup)).toBe(before)
    value.name = 'Changed'
    expect(out.people[2].name).toBe('Another Teacher')
  })

  it('applies steps in order', () => {
    const out = applyPatch(mapleSetup(), [
      { op: 'add', path: '/people/-', value: { id: 't3', name: 'Third' } },
      { op: 'replace', path: '/people/2/name', value: 'Renamed' },
    ])
    expect(out.people[2].name).toBe('Renamed')
  })

  it('throws PatchError on a bad path', () => {
    const bad = [
      { op: 'replace', path: '/nope', value: 1 },
      { op: 'remove', path: '/people/9' },
      { op: 'replace', path: '/people/9/name', value: 'x' },
      { op: 'add', path: '/people/-1', value: {} },
      { op: 'add', path: 'people', value: {} },
      { op: 'add', path: '/activities/0/perWeek/x', value: 1 },
      { op: 'replace', path: '', value: {} },
      { op: 'add', path: '/people/-' },
    ] as const
    for (const step of bad) expect(() => applyPatch(mapleSetup(), [{ ...step }]), step.path).toThrow(PatchError)
  })

  it('reads ~1 and ~0 in keys', () => {
    const setup = mapleSetup()
    const out = applyPatch(setup, [{ op: 'add', path: '/activities/0/a~1b~0c', value: 1 }])
    expect((out.activities[0] as unknown as Record<string, unknown>)['a/b~c']).toBe(1)
  })

  it('refuses paths into the object prototype, so a patch can never pollute it (as the backend does)', () => {
    for (const path of ['/__proto__/polluted', '/people/0/__proto__/polluted', '/constructor/prototype/polluted', '/activities/0/__proto__', '/prototype']) {
      expect(() => applyPatch(mapleSetup(), [{ op: 'add', path, value: true }])).toThrow(PatchError)
      expect(() => applyPatch(mapleSetup(), [{ op: 'replace', path, value: true }])).toThrow(PatchError)
      expect(() => applyPatch(mapleSetup(), [{ op: 'remove', path }])).toThrow(PatchError)
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('refuses a forbidden key as the last step too, and a path that is not text', () => {
    expect(() => applyPatch(mapleSetup(), [{ op: 'add', path: '/people/0/constructor', value: 1 }])).toThrow('Bad path')
    expect(() => applyPatch(mapleSetup(), [{ op: 'add', path: 123 as unknown as string, value: 1 }])).toThrow(PatchError)
    // A name that only contains the word is fine.
    const out = applyPatch(mapleSetup(), [{ op: 'add', path: '/people/0/role', value: 'constructor teacher' }])
    expect(out.people[0].role).toBe('constructor teacher')
  })
})

// A patch worked out against one setup, moved onto the setup as it is now. These vectors are shared
// with the backend's services/timetable/patch.js: both must pass them.
describe('rebasePatch', () => {
  const A = { id: 'a', name: 'A' }
  const B = { id: 'b', name: 'B' }
  const C = { id: 'c', name: 'C' }
  const X = { id: 'x', name: 'X' }
  const doc = (people: unknown[], more: Record<string, unknown> = {}) => ({ ...mapleSetup(), people, ...more }) as unknown as TimetableSetup
  const path = (p: SetupPatch | null) => p?.map((op) => `${op.op} ${op.path}`)

  it('1: follows an item that moved up when one before it was removed by hand', () => {
    const out = rebasePatch([{ op: 'replace', path: '/people/2/name', value: 'Cee' }], doc([A, B, C]), doc([B, C]))
    expect(path(out)).toEqual(['replace /people/1/name'])
    expect(out?.[0].value).toBe('Cee')
  })

  it('2: an add at the end stays at the end', () => {
    expect(path(rebasePatch([{ op: 'add', path: '/people/2', value: C }], doc([A, B]), doc([A, B, X])))).toEqual(['add /people/3'])
  })

  it('3: gives up when the item is gone', () => {
    expect(rebasePatch([{ op: 'remove', path: '/people/0' }], doc([A, B]), doc([B]))).toBeNull()
  })

  it('4: lines up each step with the ones before it', () => {
    const patch: SetupPatch = [{ op: 'remove', path: '/people/0' }, { op: 'replace', path: '/people/0/name', value: 'Bee' }]
    expect(path(rebasePatch(patch, doc([A, B]), doc([X, A, B])))).toEqual(['remove /people/1', 'replace /people/1/name'])
  })

  it('5: finds an item without an id by its value', () => {
    expect(path(rebasePatch([{ op: 'remove', path: '/x/0' }], doc([], { x: ['a', 'b'] }), doc([], { x: ['b', 'a'] })))).toEqual(['remove /x/1'])
  })

  it('6: a prototype path still throws PatchError through applyPatch', () => {
    expect(() => applyPatch(mapleSetup(), [{ op: 'add', path: '/__proto__/polluted', value: 1 }])).toThrow(PatchError)
    expect(() => rebasePatch([{ op: 'add', path: '/__proto__/polluted', value: 1 }], mapleSetup(), mapleSetup())).toThrow(PatchError)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('keeps "-", passes object keys through, and lets an add create a key', () => {
    expect(path(rebasePatch([{ op: 'add', path: '/people/-', value: C }], doc([A]), doc([B, A])))).toEqual(['add /people/-'])
    expect(path(rebasePatch([{ op: 'add', path: '/people/0/role', value: 'Head' }], doc([A, B]), doc([B, A])))).toEqual(['add /people/1/role'])
    expect(rebasePatch([{ op: 'replace', path: '/people/0/role', value: 'Head' }], doc([A]), doc([A]))).toBeNull()
    expect(rebasePatch([{ op: 'replace', path: '/nope/missing', value: 1 }], mapleSetup(), mapleSetup())).toBeNull()
  })

  it('gives up on an index past the end, and never changes what it was given', () => {
    const base = doc([A, B])
    const current = doc([B, A])
    const before = JSON.stringify([base, current])
    expect(rebasePatch([{ op: 'replace', path: '/people/5/name', value: 'Z' }], base, current)).toBeNull()
    rebasePatch([{ op: 'remove', path: '/people/0' }], base, current)
    expect(JSON.stringify([base, current])).toBe(before)
  })

  it('is the same patch when nothing moved', () => {
    const patch: SetupPatch = [{ op: 'replace', path: '/activities/1/perWeek', value: 3 }, { op: 'remove', path: '/days/0/breaks/0' }]
    expect(rebasePatch(patch, mapleSetup(), mapleSetup())).toEqual(patch)
  })
})
