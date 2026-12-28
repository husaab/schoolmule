import { describe, expect, it } from 'vitest'
import { CLASS_STICKY_BOTTOM_PX, CLASS_TABS_PX, classStickyTop } from './classStickyHeader'

describe('classStickyTop', () => {
  it('starts right under the title row and the tabs', () => {
    expect(classStickyTop()).toBe(`calc(var(--page-bar) + ${CLASS_TABS_PX}px)`)
  })

  it('leaves the room asked for', () => {
    expect(classStickyTop(32)).toBe(`calc(var(--page-bar) + ${CLASS_TABS_PX + 32}px)`)
  })
})

describe('CLASS_STICKY_BOTTOM_PX', () => {
  it('is the one-line title row (64px) and the tabs', () => {
    expect(CLASS_STICKY_BOTTOM_PX).toBe(64 + CLASS_TABS_PX)
  })
})
