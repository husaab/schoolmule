import { describe, expect, it } from 'vitest'
import { acceptFiles } from './uploads'

const file = (name: string, mb: number, type: string) => ({ name, size: mb * 1024 * 1024, type })
const limits = { maxFiles: 3, maxBytes: 10 * 1024 * 1024 }

describe('acceptFiles', () => {
  it('takes PDFs and photos up to the limits', () => {
    const a = file('timetable.pdf', 2, 'application/pdf')
    const b = file('bells.jpg', 3, 'image/jpeg')
    expect(acceptFiles([], [a, b], limits)).toEqual({ files: [a, b], problem: null })
  })

  it('stops at 3 files and says so', () => {
    const have = [file('a.pdf', 1, 'application/pdf'), file('b.pdf', 1, 'application/pdf')]
    const more = [file('c.png', 1, 'image/png'), file('d.png', 1, 'image/png')]
    expect(acceptFiles(have, more, limits)).toEqual({ files: [...have, more[0]], problem: { kind: 'tooMany' } })
  })

  it('leaves out a file over 10 MB or of another type, and names it', () => {
    const big = file('scan.pdf', 11, 'application/pdf')
    const doc = file('notes.docx', 1, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    const ok = file('photo.heic', 2, '')
    expect(acceptFiles([], [big, ok], limits)).toEqual({ files: [ok], problem: { kind: 'tooBig', name: 'scan.pdf' } })
    expect(acceptFiles([], [doc], limits)).toEqual({ files: [], problem: { kind: 'type', name: 'notes.docx' } })
  })

  it('does not add the same file twice', () => {
    const a = file('timetable.pdf', 2, 'application/pdf')
    expect(acceptFiles([a], [{ ...a }], limits)).toEqual({ files: [a], problem: null })
  })
})
