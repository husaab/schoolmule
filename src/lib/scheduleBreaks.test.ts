import { describe, expect, it } from 'vitest'
import { breaksForColumn, groupIdsOf } from './scheduleBreaks'

// A school that staggers its breaks, like the ones that set this up: the same
// slots are named differently for kindergarten (k), grades 1-3 (p) and 4-8 (j).
const block = (label: string, startMin: number, endMin: number, classGroupIds: string[], dayOfWeek = 2) => ({
  label,
  startMin,
  endMin,
  classGroupIds,
  dayOfWeek,
})
const blocks = [
  block('Arrival', 510, 520, []),
  block('Nutrition Break', 640, 660, ['k']),
  block('Recess', 640, 660, ['p']),
  block('Recess', 640, 660, ['j']),
  block('Lunch Break', 760, 780, ['k']),
  block('Recess', 760, 780, ['p']),
  block('Lunch Break', 760, 780, ['j']),
  block('Recess', 640, 660, ['p'], 3),
]
const names: Record<string, string> = { k: 'JK', p: 'Grade 2', j: 'Grade 4/5' }
const groupName = (id: string) => names[id]

const at = (breaks: ReturnType<typeof breaksForColumn>, startMin: number) => breaks.find((b) => b.startMin === startMin)

describe('breaksForColumn', () => {
  it("shows a class only its own breaks and the whole school's", () => {
    const breaks = breaksForColumn(blocks, 2, ['k'], groupName)
    expect(breaks.map((b) => b.label).sort()).toEqual(['Arrival', 'Lunch Break', 'Nutrition Break'])
    expect(breaks.every((b) => !b.subtle)).toBe(true)
  })

  it('never stacks two breaks in one slot: same-time breaks become one strip', () => {
    const breaks = breaksForColumn(blocks, 2, ['p', 'j'], groupName)
    expect(breaks).toHaveLength(3)
    expect(at(breaks, 640)).toMatchObject({ label: 'Recess', subtle: false })
    expect(at(breaks, 760)).toMatchObject({
      label: 'Lunch Break / Recess',
      subtle: false,
      detail: 'Lunch Break: Grade 4/5 · Recess: Grade 2',
    })
  })

  it("is faint when some of the column's classes keep going through it", () => {
    const breaks = breaksForColumn(blocks, 3, ['p', 'j'], groupName)
    expect(at(breaks, 640)).toMatchObject({ label: 'Recess', subtle: true, detail: 'Recess: Grade 2' })
  })

  it('shows only whole-school breaks for a column with no class', () => {
    expect(breaksForColumn(blocks, 2, []).map((b) => b.label)).toEqual(['Arrival'])
  })

  it('names nothing when it has no names, and nothing for a whole-school break', () => {
    expect(at(breaksForColumn(blocks, 2, ['p', 'j']), 760)?.detail).toBeNull()
    expect(at(breaksForColumn(blocks, 2, ['p'], groupName), 510)?.detail).toBeNull()
  })

  it('draws a short break that sits inside a longer one on top of it', () => {
    const nested = [block('Not in session', 600, 900, ['k']), block('Snack', 640, 650, ['k'])]
    expect(breaksForColumn(nested, 2, ['k']).map((b) => b.label)).toEqual(['Not in session', 'Snack'])
  })
})

describe('groupIdsOf', () => {
  it('lists each class group once and skips periods without one', () => {
    expect(groupIdsOf([{ classGroupId: 'a' }, { classGroupId: null }, { classGroupId: 'a' }, { classGroupId: 'b' }])).toEqual([
      'a',
      'b',
    ])
  })
})
