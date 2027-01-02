import { describe, expect, it } from 'vitest'
import { canOpen, fileProblem, filterChoices, filterValueLabel, fromRemovedFields, GIVEN, uploadedFiles, uploadsProblem, type UploadItem } from './formFiles'
import { beginStroke, EMPTY_SIGNATURE, extendStroke, SHEET, signatureAnswer, signatureProblem, strokePath } from './formSignature'
import { deriveCustomField } from './importMapping'

const rules = { maxBytes: 50 * 1024 * 1024, accept: ['.pdf', '.heic', '.docx'] }
const item = (over: Partial<UploadItem>): UploadItem => ({
  id: '1', fieldId: 'f', slot: 'f', name: 'a.pdf', size: 1, status: 'done', progress: 1, error: null, canRetry: true, fileId: 'x', secret: 's', ...over,
})

describe('files on a form', () => {
  it('takes documents and photos up to the limit', () => {
    expect(fileProblem({ name: 'IMG.HEIC', size: 5 }, rules)).toBeNull()
    expect(fileProblem({ name: 'photo', size: 5, type: 'image/jpeg' }, rules)).toBeNull()
    expect(fileProblem({ name: 'a.exe', size: 5 }, rules)).toMatch(/can’t be sent/)
    expect(fileProblem({ name: 'a.pdf', size: 0 }, rules)).toMatch(/empty/)
    expect(fileProblem({ name: 'a.pdf', size: 60 * 1024 * 1024 }, rules)).toBe('This file is 60 MB. The largest is 50 MB.')
  })

  it('one failed or unfinished file holds the form back, and nothing else', () => {
    expect(uploadsProblem({ isRequired: true }, [])).toMatch(/at least one/)
    expect(uploadsProblem({ isRequired: false }, [])).toBeNull()
    expect(uploadsProblem({ isRequired: false }, [item({}), item({ status: 'failed' })])).toMatch(/didn’t upload/)
    expect(uploadsProblem({ isRequired: false }, [item({ status: 'uploading' })])).toMatch(/Wait/)
    expect(uploadedFiles([item({}), item({ status: 'failed', fileId: null })])).toEqual([{ fileId: 'x', secret: 's' }])
  })

  it('opens pictures and PDFs, not a scan browsers can’t draw', () => {
    expect(['a.PDF', 'a.heic', 'a.png'].every((fileName) => canOpen({ fileName }))).toBe(true)
    expect(['a.docx', 'a.tiff'].some((fileName) => canOpen({ fileName }))).toBe(false)
  })

  it('keeps files of a question since removed', () => {
    const rows = [{ fieldId: 'a', fieldLabel: 'A' }, { fieldId: 'b', fieldLabel: 'B' }]
    expect(fromRemovedFields(rows, [{ fieldId: 'a' }])).toEqual([{ fieldId: 'b', label: 'B', rows: [rows[1]] }])
  })

  it('names filters in words', () => {
    expect(filterValueLabel({ fieldType: 'signature', options: null }, GIVEN)).toBe('Signed')
    expect(filterValueLabel({ fieldType: 'file', options: null }, 'card')).toBe('card')
    expect(filterChoices({ fieldType: 'text', options: null })).toBeNull()
  })

  it('one tick box can feed a yes/no student field, a list becomes text', () => {
    expect(deriveCustomField({ label: 'Photo consent', fieldType: 'checkbox', options: null }).type).toBe('boolean')
    expect(deriveCustomField({ label: 'Terms', fieldType: 'checkbox', options: ['Fall'] }).type).toBe('textarea')
  })
})

describe('signing', () => {
  const drawn = extendStroke(beginStroke([], 10, 10), 200, 5000)
  it('keeps the pen on the sheet', () => {
    expect(drawn).toEqual([[10, 10, 200, SHEET.height]])
    expect(strokePath(drawn[0])).toBe('M10 10L200 220')
  })
  it('needs the drawing and the name, or a typed name alone', () => {
    expect(signatureProblem(EMPTY_SIGNATURE, true)).toMatch(/required/)
    expect(signatureProblem(EMPTY_SIGNATURE, false)).toBeNull()
    expect(signatureProblem({ method: 'drawn', name: 'Sam', strokes: [[1, 1]] }, true)).toMatch(/Sign in the box/)
    expect(signatureProblem({ method: 'drawn', name: ' ', strokes: drawn }, false)).toMatch(/full name/)
    expect(signatureProblem({ method: 'typed', name: 'Sam', strokes: [] }, true)).toBeNull()
    expect(signatureAnswer({ method: 'typed', name: ' Sam ', strokes: drawn })).toEqual({ name: 'Sam', method: 'typed' })
  })
})
