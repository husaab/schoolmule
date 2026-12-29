import { describe, expect, it } from 'vitest'
import { PatchError, applyPatch } from './patch'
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
