// src/lib/media/pickedFiles.ts (browser only)
// Files as they come into the library's page: dropped, chosen as a whole
// folder, or pasted. A folder keeps the folders inside it.

export interface PickedGroup { path: string[]; files: File[] }

const HIDDEN = /^(\.|Thumbs\.db$|desktop\.ini$)/i

function grouped(list: { path: string[]; file: File | null }[]): PickedGroup[] {
  const groups = new Map<string, PickedGroup>()
  for (const { path, file } of list) {
    if (path.some((name) => HIDDEN.test(name))) continue
    const key = JSON.stringify(path)
    if (!groups.has(key)) groups.set(key, { path, files: [] })
    // What computers put into every folder by themselves isn't anyone's file.
    if (file && !HIDDEN.test(file.name)) groups.get(key)!.files.push(file)
  }
  return [...groups.values()]
}

const fileOf = (entry: FileSystemFileEntry) => new Promise<File | null>((resolve) => entry.file(resolve, () => resolve(null)))
/** A folder's entries come a hundred at a time, until an empty answer. */
async function entriesOf(folder: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = folder.createReader()
  const all: FileSystemEntry[] = []
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])))
    if (some.length === 0) return all
    all.push(...some)
  }
}

/**
 * What was dropped: loose files under the path [], and every folder with its
 * own, empty ones too. The entries are taken before the first wait, because the
 * browser empties the drop as soon as its event is over.
 */
export async function readDropped(data: DataTransfer): Promise<PickedGroup[]> {
  const items = [...data.items].filter((i) => i.kind === 'file')
  const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null)
  const plain = items.map((i, n) => (entries[n]?.isDirectory ? null : i.getAsFile()))
  const found: { path: string[]; file: File | null }[] = plain.filter((f) => f !== null).map((file) => ({ path: [], file }))
  const walk = async (entry: FileSystemEntry, path: string[]): Promise<void> => {
    if (entry.isFile) {
      found.push({ path, file: await fileOf(entry as FileSystemFileEntry) })
      return
    }
    const inside = [...path, entry.name]
    found.push({ path: inside, file: null })
    for (const child of await entriesOf(entry as FileSystemDirectoryEntry)) await walk(child, inside)
  }
  for (const entry of entries) if (entry?.isDirectory) await walk(entry, [])
  return grouped(found)
}

/** From an <input webkitdirectory>, whose files say where they were. */
export const readFolderInput = (files: File[]): PickedGroup[] =>
  grouped(files.map((file) => ({ path: file.webkitRelativePath.split('/').slice(0, -1), file })))

/** The folders to make for these groups: every one on the way down, parents first. */
export function foldersFor(groups: Pick<PickedGroup, 'path'>[]): string[][] {
  const paths = new Map<string, string[]>()
  for (const { path } of groups) for (let n = 1; n <= path.length; n += 1) paths.set(JSON.stringify(path.slice(0, n)), path.slice(0, n))
  return [...paths.values()].sort((a, b) => a.length - b.length)
}

/** Pictures on the clipboard are all called "image.png": they get the time they were pasted. */
export function readPasted(data: DataTransfer | null, now = new Date()): File[] {
  const stamp = `${now.toLocaleDateString('en-CA')} ${now.toTimeString().slice(0, 8).replace(/:/g, '.')}`
  return [...(data?.files ?? [])].map((file) =>
    (/^image\.\w+$/i.test(file.name) || !file.name ? new File([file], `Pasted picture ${stamp}.${file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'}`, { type: file.type }) : file))
}
