import { describe, expect, it } from 'vitest'
import { readExifDate, readExifOffset, readPhotoDate } from './exif'

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const be = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 256 ** (bytes - 1 - i)) % 256)
const le = (n: number, bytes: number) => be(n, bytes).reverse()

/** A TIFF block holding DateTimeOriginal and, if given, its offset. */
function tiff({ date = '2026:05:01 09:30:00', offset = '', little = false } = {}): number[] {
  const n = little ? le : be
  const entries = offset ? 2 : 1
  const exifAt = 8 + 2 + 12 + 4
  const dataAt = exifAt + 2 + entries * 12 + 4
  return [
    ...ascii(little ? 'II' : 'MM'), ...n(42, 2), ...n(8, 4),
    ...n(1, 2), ...n(0x8769, 2), ...n(4, 2), ...n(1, 4), ...n(exifAt, 4), ...n(0, 4),
    ...n(entries, 2), ...n(0x9003, 2), ...n(2, 2), ...n(20, 4), ...n(dataAt, 4),
    ...(offset ? [...n(0x9011, 2), ...n(2, 2), ...n(7, 4), ...n(dataAt + 20, 4)] : []), ...n(0, 4),
    ...ascii(date), 0, ...ascii(offset), 0,
  ]
}
const read = (bytes: number[]) => {
  const b = new Uint8Array(bytes)
  return readPhotoDate(async (at, length) => b.slice(at, at + length), b.length)
}
const box = (type: string, body: number[]) => [...be(body.length + 8, 4), ...ascii(type), ...body]

const jpeg = (block: number[]) => {
  const app0 = [0xff, 0xe0, ...be(16, 2), ...Array(14).fill(0)]
  const body = [...ascii('Exif'), 0, 0, ...block]
  return [0xff, 0xd8, ...app0, 0xff, 0xe1, ...be(body.length + 2, 2), ...body, 0xff, 0xda, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]
}
const heic = (block: number[]) => {
  const ftyp = box('ftyp', [...ascii('heic'), 0, 0, 0, 0])
  const payload = [...be(6, 4), ...ascii('Exif'), 0, 0, ...block]
  const meta = (at: number) => box('meta', [
    0, 0, 0, 0,
    ...box('hdlr', [0, 0, 0, 0]),
    ...box('iinf', [0, 0, 0, 0, ...be(2, 2), ...box('infe', [2, 0, 0, 0, ...be(1, 2), 0, 0, ...ascii('hvc1'), 0]), ...box('infe', [2, 0, 0, 0, ...be(7, 2), 0, 0, ...ascii('Exif'), 0])]),
    ...box('iloc', [1, 0, 0, 0, 0x44, 0x00, ...be(2, 2),
      ...be(1, 2), 0, 0, 0, 0, ...be(1, 2), ...be(9999, 4), ...be(5, 4),
      ...be(7, 2), 0, 0, 0, 0, ...be(1, 2), ...be(at, 4), ...be(payload.length, 4)]),
  ])
  const at = ftyp.length + meta(0).length + 8
  return [...ftyp, ...meta(at), ...box('mdat', payload)]
}
const png = (block: number[]) => [0x89, ...ascii('PNG'), 13, 10, 26, 10, ...be(13, 4), ...ascii('IHDR'), ...Array(17).fill(0), ...be(block.length, 4), ...ascii('eXIf'), ...block, 0, 0, 0, 0]
const webp = (block: number[]) => [...ascii('RIFF'), ...le(99, 4), ...ascii('WEBP'), ...ascii('VP8X'), ...le(9, 4), ...Array(10).fill(0), ...ascii('EXIF'), ...le(block.length, 4), ...block]

describe('when a photo was taken', () => {
  it.each([['JPEG', jpeg], ['HEIC', heic], ['PNG', png], ['WebP', webp]])('reads it from a %s, with the camera’s own clock', async (_, wrap) => {
    expect(await read(wrap(tiff({ offset: '-05:00' })))).toEqual({ takenAt: '2026-05-01T09:30:00', takenOffset: -300 })
    expect(await read(wrap(tiff({ little: true })))).toEqual({ takenAt: '2026-05-01T09:30:00', takenOffset: null })
  })
  it('has none for a blank clock, no EXIF, a cut-off file or something else', async () => {
    const none = { takenAt: null, takenOffset: null }
    expect(await read(jpeg(tiff({ date: '0000:00:00 00:00:00' })))).toEqual(none)
    expect(await read([0xff, 0xd8, 0xff, 0xda, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toEqual(none)
    expect(await read(jpeg(tiff()).slice(0, 60))).toEqual(none)
    expect(await read(heic(tiff()).slice(0, 80))).toEqual(none)
    expect(await read(ascii('%PDF-1.7 hello there'))).toEqual(none)
    expect(await read([])).toEqual(none)
  })
  it('reads dates and offsets strictly', () => {
    expect(readExifDate('2026:02:30 09:30:00')).toBeNull()
    expect(readExifOffset('+05:30')).toBe(330)
    expect(readExifOffset('Z')).toBeNull()
  })
})
