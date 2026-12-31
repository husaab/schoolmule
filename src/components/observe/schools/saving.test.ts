// A dialog that is saving can't be left, and an answer that comes when another
// one is open closes nothing.
import { describe, expect, it, vi } from 'vitest'
import { makeChange } from './saving'

const all = (over: { here?: boolean } = {}) => {
  const said: string[] = []
  const say = (what: string) => vi.fn((of?: unknown) => { said.push(of === undefined || typeof of === 'object' ? what : `${what} ${String(of)}`) })
  return { said, on: { busy: say('busy'), done: say('done'), changed: say('changed'), close: say('close'), refused: say('refused'), missed: say('missed'), here: () => over.here ?? true } }
}

describe('makeChange', () => {
  it('worked: said, read again, and the dialog closes', async () => {
    const { said, on } = all()
    await makeChange(async () => {}, on)
    expect(said).toEqual(['busy true', 'busy false', 'done', 'changed', 'close'])
  })

  it('refused: the dialog stays, with why, and what is behind it is read again', async () => {
    const { said, on } = all()
    await makeChange(async () => { throw new Error('There is an invoice open.') }, on)
    expect(said).toEqual(['busy true', 'busy false', 'refused', 'changed'])
    expect(on.refused).toHaveBeenCalledWith(new Error('There is an invoice open.'))
  })

  it('answered when the dialog is gone: nothing else is closed, and a refusal isn’t lost', async () => {
    const late = all({ here: false })
    await makeChange(async () => {}, late.on)
    expect(late.said).toEqual(['busy true', 'busy false', 'done', 'changed'])
    const no = all({ here: false })
    await makeChange(async () => { throw new Error('No.') }, no.on)
    expect(no.said).toEqual(['busy true', 'busy false', 'missed', 'changed'])
  })
})
