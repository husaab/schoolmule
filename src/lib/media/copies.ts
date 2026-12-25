// src/lib/media/copies.ts (browser only; the app has its own in src/platform)
// The two JPEG copies the library shows instead of a photo's original: a
// screen copy (2048 px) and a thumbnail (400 px). Drawn on a canvas, so they
// are upright and carry nothing from the photo but its picture: no place, no
// date. The original is never touched.

import { decodeImage, fitWithin } from '@/lib/imageDownscale'
import type { Copies, Prepared } from './uploadQueue'

export const VIEW_EDGE = 2048
export const THUMB_EDGE = 400

const HEIC = /\.(heic|heif)$/i

/** The photo as pixels. An iPhone photo (HEIC) goes through a decoder where the browser has none. */
async function decode(file: Blob, name: string) {
  const plain = await decodeImage(file)
  if (plain || !(HEIC.test(name) || /hei[cf]/i.test(file.type))) return plain
  const { heicTo } = await import('heic-to/next')
  return decodeImage(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.95 }))
}

async function draw(source: CanvasImageSource, width: number, height: number, edge: number, quality: number): Promise<{ body: Blob; bytes: number }> {
  const fit = fitWithin(width, height, edge)
  const canvas = document.createElement('canvas')
  canvas.width = fit.width
  canvas.height = fit.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas')
  // See-through parts would turn black as a JPEG.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, fit.width, fit.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, fit.width, fit.height)
  const body = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  // Gives a phone its memory back at once.
  canvas.width = 0
  if (!body || body.type !== 'image/jpeg') throw new Error('No picture')
  return { body, bytes: body.size }
}

/** Never throws: a photo this browser can't draw is added without a preview. */
export async function makeCopies(file: Blob, name: string): Promise<Prepared<Blob>> {
  try {
    const picture = await decode(file, name)
    if (!picture) return { width: null, height: null, copies: null }
    try {
      const { source, width, height } = picture
      const copies: Copies<Blob> = {
        view: await draw(source, width, height, VIEW_EDGE, 0.85),
        thumb: await draw(source, width, height, THUMB_EDGE, 0.75),
      }
      return { width, height, copies }
    } finally {
      picture.release()
    }
  } catch {
    return { width: null, height: null, copies: null }
  }
}
