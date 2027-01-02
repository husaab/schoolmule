import { describe, expect, it } from 'vitest'
import { blanksLeft, isUnnamed, questionCount, slugFromTitle, starterFields } from './formStart'

describe('a starter', () => {
  it('becomes the builder’s questions, in order, each with its own id', () => {
    let n = 0
    const fields = starterFields({ fields: [
      { fieldType: 'text', label: 'Name', placeholder: null, helpText: null, isRequired: true, options: null, perChild: true },
      { fieldType: 'guardians', label: 'Parents and guardians', placeholder: null, helpText: 'Everyone', isRequired: true, options: null, perChild: false },
    ] }, () => `id-${(n += 1)}`)
    expect(fields.map((f) => [f.fieldId, f.sortOrder, f.label, f.perChild])).toEqual([['id-1', 0, 'Name', true], ['id-2', 1, 'Parents and guardians', false]])
  })
  it('says how many questions it has', () => {
    expect([questionCount(1), questionCount(9)]).toEqual(['1 question', '9 questions'])
  })
})

describe('blanks', () => {
  const form = (description: string | null, label = 'Name') => ({ title: 'Trip', description, fields: [{ label, helpText: null }] })
  it('are found in the description and the questions, each once', () => {
    expect(blanksLeft(form('<p>[Add the place]</p><p>[Add the place]</p>', '[Add a question]'))).toEqual(['Add the place', 'Add a question'])
  })
  it('are found as the editor saves them, and when part of one is bold', () => {
    expect(blanksLeft(form('<p><strong>Where:</strong>&nbsp;[Add&nbsp;the&nbsp;place]</p><p>[Add the <strong>real</strong> risks]</p>'))).toEqual(['Add the place', 'Add the real risks'])
  })
  it('are not the brackets a school types itself', () => {
    expect(blanksLeft(form('Lunch [optional] [Additional notes]'))).toEqual([])
    expect(blanksLeft(form(null))).toEqual([])
  })
})

describe('the link name', () => {
  it('follows the title only while the form was never named', () => {
    expect(['untitled-form', 'untitled-form-3', 'untitled-form-1767380000000', 'family-details'].map(isUnnamed)).toEqual([true, true, true, false])
    expect(slugFromTitle('  Family Details: 2026–2027! ')).toBe('family-details-20262027')
  })
})
