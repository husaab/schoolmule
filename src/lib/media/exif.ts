// src/lib/media/exif.ts
// When a photo was taken, read from the photo itself: JPEG, PNG, WebP and
// HEIC. Reads a few small pieces through `read`, never the whole file, so it
// costs nothing on a 20 MB photo. Only the date is looked at; the place a
// photo was taken is never read. Never throws: a photo it can't follow has no date.
//
// `takenAt` is the clock where the photo was taken ("2026-12-05T09:30:00") and
// `takenOffset` that clock's minutes from UTC, when the camera wrote it down.

export interface PhotoDate {
  takenAt: string | null
  takenOffset: number | null
}
export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>

const NONE: PhotoDate = { takenAt: null, takenOffset: null }
const MAX_EXIF = 256 * 1024
const MAX_META = 4 * 1024 * 1024
const MAX_STEPS = 400

const ascii = (b: Uint8Array, from: number, length: number) => String.fromCharCode(...b.subarray(from, from + length))
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

/** "2026:12:05 09:30:00" → "2026-12-05T09:30:00", or null when it isn't a real time. */
export function readExifDate(raw: string): string | null {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw)
  if (!m) return null
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`
  const date = new Date(`${iso}Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === iso ? iso : null
}

/** "-05:00" → -300. */
export function readExifOffset(raw: string): number | null {
  const m = /^([+-])(\d{2}):(\d{2})/.exec(raw)
  if (!m) return null
  const minutes = Number(m[2]) * 60 + Number(m[3])
  return minutes <= 840 ? (m[1] === '-' ? -minutes : minutes) : null
}

const EXIF_IFD = 0x8769
const TAKEN = 0x9003
const DIGITIZED = 0x9004
const TAKEN_OFFSET = 0x9011
const DIGITIZED_OFFSET = 0x9012

function readTiff(b: Uint8Array): PhotoDate {
  const order = ascii(b, 0, 2)
  if (order !== 'II' && order !== 'MM') return NONE
  const little = order === 'II'
  const v = view(b)
  const u16 = (at: number) => v.getUint16(at, little)
  const u32 = (at: number) => v.getUint32(at, little)
  const entries = (at: number) => {
    const found = new Map<number, number>()
    if (at <= 0 || at + 2 > b.length) return found
    const count = Math.min(u16(at), 500)
    for (let i = 0; i < count && at + 14 + i * 12 <= b.length; i += 1) found.set(u16(at + 2 + i * 12), at + 2 + i * 12)
    return found
  }
  const text = (entry: number | undefined) => {
    if (entry === undefined || u16(entry + 2) !== 2) return ''
    const length = Math.min(u32(entry + 4), 64)
    const at = length <= 4 ? entry + 8 : u32(entry + 8)
    return at + length <= b.length ? ascii(b, at, length) : ''
  }
  const pointer = entries(u32(4)).get(EXIF_IFD)
  if (pointer === undefined) return NONE
  const exif = entries(u32(pointer + 8))
  const taken = readExifDate(text(exif.get(TAKEN)))
  if (taken) return { takenAt: taken, takenOffset: readExifOffset(text(exif.get(TAKEN_OFFSET))) }
  const digitized = readExifDate(text(exif.get(DIGITIZED)))
  return digitized ? { takenAt: digitized, takenOffset: readExifOffset(text(exif.get(DIGITIZED_OFFSET))) } : NONE
}

/** The block after an optional "Exif\0\0". */
const readBlock = (b: Uint8Array) => readTiff(ascii(b, 0, 4) === 'Exif' ? b.subarray(6) : b)

async function fromJpeg(read: ReadBytes, size: number): Promise<PhotoDate> {
  let at = 2
  for (let step = 0; step < MAX_STEPS && at + 4 <= size; step += 1) {
    const head = await read(at, 10)
    if (head[0] !== 0xff) return NONE
    if (head[1] === 0xff) { at += 1; continue }
    // The picture itself starts: everything about it came before.
    if (head[1] === 0xda || head[1] === 0xd9) return NONE
    const length = view(head).getUint16(2)
    if (head[1] === 0xe1 && ascii(head, 4, 4) === 'Exif') return readBlock(await read(at + 4, length - 2))
    at += 2 + length
  }
  return NONE
}

async function fromChunks(read: ReadBytes, size: number, start: number, png: boolean): Promise<PhotoDate> {
  let at = start
  for (let step = 0; step < MAX_STEPS && at + 8 <= size; step += 1) {
    const head = await read(at, 8)
    const length = png ? view(head).getUint32(0) : view(head).getUint32(4, true)
    const type = ascii(head, png ? 4 : 0, 4)
    if (type === (png ? 'eXIf' : 'EXIF')) return readBlock(await read(at + 8, Math.min(length, MAX_EXIF)))
    at += 8 + length + (png ? 4 : length % 2)
  }
  return NONE
}

interface Box { type: string; start: number; end: number }
function* boxes(b: Uint8Array, from: number, to: number): Generator<Box> {
  const v = view(b)
  let at = from
  while (at + 8 <= to) {
    let length = v.getUint32(at)
    let head = 8
    if (length === 1 && at + 16 <= to) { length = Number(v.getBigUint64(at + 8)); head = 16 }
    if (length === 0) length = to - at
    if (length < head) return
    yield { type: ascii(b, at + 4, 4), start: at + head, end: Math.min(at + length, to) }
    at += length
  }
}

/** HEIC: a table of contents (`meta`) names an "Exif" item and says where it lies. */
async function fromHeif(read: ReadBytes, size: number): Promise<PhotoDate> {
  let at = 0
  for (let step = 0; step < 50 && at + 16 <= size; step += 1) {
    const head = await read(at, 16)
    let length = view(head).getUint32(0)
    if (length === 1) length = Number(view(head).getBigUint64(8))
    if (length === 0) length = size - at
    if (length < 8) return NONE
    if (ascii(head, 4, 4) === 'meta') {
      if (length > MAX_META) return NONE
      return fromMeta(await read(at, length), read)
    }
    at += length
  }
  return NONE
}

async function fromMeta(b: Uint8Array, read: ReadBytes): Promise<PhotoDate> {
  const v = view(b)
  let exifId: number | null = null
  let iloc: Box | null = null
  for (const box of boxes(b, 12, b.length)) {
    if (box.type === 'iloc') iloc = box
    if (box.type !== 'iinf') continue
    const wide = b[box.start] !== 0
    for (const infe of boxes(b, box.start + (wide ? 8 : 6), box.end)) {
      const version = b[infe.start]
      if (infe.type !== 'infe' || version < 2) continue
      const id = version === 2 ? v.getUint16(infe.start + 4) : v.getUint32(infe.start + 4)
      if (ascii(b, infe.start + (version === 2 ? 8 : 10), 4) === 'Exif') exifId = id
    }
  }
  if (exifId === null || !iloc) return NONE

  let at = iloc.start
  const version = b[at]
  at += 4
  const sizes = [b[at] >> 4, b[at] & 15, b[at + 1] >> 4, version > 0 ? b[at + 1] & 15 : 0]
  at += 2
  const number = (bytes: number) => {
    let n = 0
    for (let i = 0; i < bytes; i += 1) n = n * 256 + b[at + i]
    at += bytes
    return n
  }
  const count = number(version < 2 ? 2 : 4)
  for (let i = 0; i < count && at < iloc.end; i += 1) {
    const id = number(version < 2 ? 2 : 4)
    const method = version > 0 ? number(2) & 15 : 0
    at += 2
    const baseOffset = number(sizes[2])
    const extents = number(2)
    for (let e = 0; e < extents; e += 1) {
      if (version > 0) number(sizes[3])
      const offset = baseOffset + number(sizes[0])
      const length = number(sizes[1])
      if (id !== exifId || method !== 0) continue
      const block = await read(offset, Math.min(length, MAX_EXIF))
      return readBlock(block.subarray(4 + view(block).getUint32(0)))
    }
  }
  return NONE
}

export async function readPhotoDate(read: ReadBytes, size: number): Promise<PhotoDate> {
  try {
    // A read past the end comes back short, and a reader below then throws: no date.
    const head = await read(0, 16)
    if (head[0] === 0xff && head[1] === 0xd8) return await fromJpeg(read, size)
    if (head[0] === 0x89 && ascii(head, 1, 3) === 'PNG') return await fromChunks(read, size, 8, true)
    if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP') return await fromChunks(read, size, 12, false)
    if (ascii(head, 4, 4) === 'ftyp') return await fromHeif(read, size)
  } catch {
    // Not a photo this can follow.
  }
  return NONE
}
