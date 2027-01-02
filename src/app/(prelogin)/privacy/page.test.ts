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

  it('says what a described form sends', () => {
    expect(aiSection).toContain("their words, the school's name and the grades it teaches are sent to OpenAI")
    expect(aiSection).toContain('No student information is added.')
  })

  it('claims contact details are never sent only for the features it names', () => {
    expect(aiSection).toContain('For these, only what the feature needs is sent, never passwords or contact details.')
  })
})

// The free timetable generator (/timetable-generator) keeps a workspace for anyone, with no school
// account: the policy has to say what it keeps, what goes to OpenAI, and what a delete leaves.
const section = (id: string) => (html.split(`<h2 id="${id}"`)[1] ?? '').split('<h2')[0].replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

describe('the privacy policy’s timetable generator section', () => {
  const tt = section('timetable-generator')

  it('is there, under its own heading', () => {
    expect(tt).toContain('Free timetable generator')
  })

  it('says what is kept: the email, the organization and contact names, the setup and the timetables', () => {
    expect(tt).toContain('your email address, the name of your school or organization, your name and role, your setup')
    expect(tt).toContain('the timetables you make')
  })

  it('says the words and files go to OpenAI, and that files are deleted from SchoolMule once read', () => {
    expect(tt).toContain('sent to OpenAI')
    expect(tt).toContain("Files are deleted from SchoolMule once they're read.")
    expect(tt).toContain('OpenAI may keep requests for up to 30 days to monitor for abuse.')
  })

  it('says what a deleted workspace leaves, and why', () => {
    expect(tt).toContain('deletes your setup, your timetables and every name in them')
    expect(tt).toContain('a scrambled form of your email address')
    expect(tt).toContain("so the 3 free timetables can't be claimed twice")
  })

  it('is dated with the change', () => {
    expect(html).toContain('Last updated 2 January 2027')
  })
})
