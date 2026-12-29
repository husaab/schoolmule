import type { SetupPatch, TimetableSetup } from './types'

export class PatchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PatchError'
  }
}

const unescape = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~')

// Patches come from the AI and from people, so a key that walks into Object.prototype is refused.
// The backend's services/timetable/patch.js has the same guard: keep the two in step.
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const parse = (path: string): string[] => {
  if (path === '') return []
  if (typeof path !== 'string' || !path.startsWith('/')) throw new PatchError(`Bad path "${path}"`)
  const keys = path.slice(1).split('/').map(unescape)
  if (keys.some((k) => FORBIDDEN_KEYS.has(k))) throw new PatchError(`Bad path "${path}"`)
  return keys
}

const isContainer = (v: unknown): v is Record<string, unknown> | unknown[] => typeof v === 'object' && v !== null

const index = (key: string, length: number, allowEnd: boolean, path: string): number => {
  if (allowEnd && key === '-') return length
  if (!/^(0|[1-9]\d*)$/.test(key)) throw new PatchError(`Bad index in "${path}"`)
  const i = Number(key)
  if (i > length || (i === length && !allowEnd)) throw new PatchError(`Nothing at "${path}"`)
  return i
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))

/** Applies the patch to a copy. Never mutates its input; throws PatchError on a bad path. */
export function applyPatch(setup: TimetableSetup, patch: SetupPatch): TimetableSetup {
  const doc = clone(setup) as unknown as Record<string, unknown>
  for (const step of patch) {
    const keys = parse(step.path)
    if (keys.length === 0) throw new PatchError('Cannot change the whole setup')
    let parent: unknown = doc
    for (const key of keys.slice(0, -1)) {
      if (!isContainer(parent)) throw new PatchError(`Nothing at "${step.path}"`)
      const next: unknown = Array.isArray(parent) ? parent[index(key, parent.length, false, step.path)] : parent[key]
      if (next === undefined) throw new PatchError(`Nothing at "${step.path}"`)
      parent = next
    }
    const last = keys[keys.length - 1]
    if (!isContainer(parent)) throw new PatchError(`Nothing at "${step.path}"`)
    const value = clone(step.value)

    if (Array.isArray(parent)) {
      if (step.op === 'add') {
        if (value === undefined) throw new PatchError(`Missing value for "${step.path}"`)
        parent.splice(index(last, parent.length, true, step.path), 0, value)
      } else if (step.op === 'replace') {
        if (value === undefined) throw new PatchError(`Missing value for "${step.path}"`)
        parent[index(last, parent.length, false, step.path)] = value
      } else if (step.op === 'remove') {
        parent.splice(index(last, parent.length, false, step.path), 1)
      } else throw new PatchError(`Unknown op "${String(step.op)}"`)
    } else {
      if (step.op === 'add') {
        if (value === undefined) throw new PatchError(`Missing value for "${step.path}"`)
        parent[last] = value
      } else if (step.op === 'replace') {
        if (value === undefined) throw new PatchError(`Missing value for "${step.path}"`)
        if (!(last in parent)) throw new PatchError(`Nothing at "${step.path}"`)
        parent[last] = value
      } else if (step.op === 'remove') {
        if (!(last in parent)) throw new PatchError(`Nothing at "${step.path}"`)
        delete parent[last]
      } else throw new PatchError(`Unknown op "${String(step.op)}"`)
    }
  }
  return doc as unknown as TimetableSetup
}
