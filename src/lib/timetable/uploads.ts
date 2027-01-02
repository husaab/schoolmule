// Which picked files Describe keeps: PDFs and photos, up to the limits (shared context: uploads).
// The server checks again, pages included. Pure: works on { name, size, type }, so the app copies it.

export interface FileLike {
  name: string
  size: number
  type: string
}

export type UploadProblem = { kind: 'tooMany' } | { kind: 'tooBig'; name: string } | { kind: 'type'; name: string }

const PHOTO_OR_PDF = /\.(pdf|png|jpe?g|heic|heif|webp|gif)$/i

const allowed = (f: FileLike) => f.type === 'application/pdf' || f.type.startsWith('image/') || (!f.type && PHOTO_OR_PDF.test(f.name))
const sameFile = (a: FileLike, b: FileLike) => a.name === b.name && a.size === b.size

/** The files to keep, and the first reason one was left out. */
export function acceptFiles<T extends FileLike>(
  current: T[],
  incoming: T[],
  limits: { maxFiles: number; maxBytes: number },
): { files: T[]; problem: UploadProblem | null } {
  const files = [...current]
  let problem: UploadProblem | null = null
  for (const f of incoming) {
    if (files.some((x) => sameFile(x, f))) continue
    if (!allowed(f)) problem ??= { kind: 'type', name: f.name }
    else if (f.size > limits.maxBytes) problem ??= { kind: 'tooBig', name: f.name }
    else if (files.length >= limits.maxFiles) problem ??= { kind: 'tooMany' }
    else files.push(f)
  }
  return { files, problem }
}
