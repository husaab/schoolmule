// The privacy policy has to say what a list import sends to OpenAI: the import
// page links to that section.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AI_PRIVACY_PATH } from '@/lib/listImport'
import PrivacyPolicyPage from './page'

const html = renderToStaticMarkup(createElement(PrivacyPolicyPage))
const [path, anchor] = AI_PRIVACY_PATH.split('#')
const aiSection = (html.split(`<h2 id="${anchor}"`)[1] ?? '').split('<h2')[0].replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

describe('the privacy policy’s AI section', () => {
  it('is where the import page’s link lands', () => {
    expect(path).toBe('/privacy')
    expect(aiSection).toContain('AI features')
  })

  it('says the first rows of a list are sent to OpenAI, contact details included', () => {
    expect(aiSection).toContain('the first rows of each list are sent to OpenAI')
    expect(aiSection).toContain('names, contact details and anything else the file has in it')
  })

  it('says what else is sent, and how long the lists are kept', () => {
    expect(aiSection).toContain("the file's name, each sheet's name and number of rows, the column headings and the first rows")
    expect(aiSection).toContain('We keep a copy of the lists in SchoolMule for 30 days, so an import can be finished or undone.')
  })

  it('claims contact details are never sent only for the features it names', () => {
    expect(aiSection).toContain('For these, only what the feature needs is sent, never passwords or contact details.')
  })
})
