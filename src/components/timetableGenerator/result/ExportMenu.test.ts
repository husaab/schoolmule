import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ExportMenu from './ExportMenu'

const menu = () =>
  renderToStaticMarkup(createElement(ExportMenu, {
    scheduleId: 's1', view: 'class', by: 'class', title: 'Term 2', template: 'school',
    exportFile: async () => ({ ok: false as const, message: 'No.' }),
  }))

describe('Download Excel or PDF', () => {
  it('is a button that shows two plain buttons, not a menu without arrow keys', () => {
    const html = menu()
    expect(html).not.toContain('aria-haspopup')
    expect(html).not.toContain('role="menu')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toMatch(/aria-controls="[^"]+"/)
  })
})
