'use client'

// Where a school's own lists are dropped (Get started, Admin Panel → Bring in
// your lists). The files are read at once, and the page that says what was
// understood opens. Nothing is saved to the school here. The line about OpenAI
// is here because this is the last moment before anything is sent.
// With `only` (ImportDialog) it takes one file of that kind and hands on what
// was read.

import { useEffect, useRef, useState, type DragEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpTrayIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { AI_PRIVACY_PATH, IMPORT_ACCEPT, YOUR_IMPORTS_PATH, checkFiles, dropFailure, importPath } from '@/lib/listImport'
import { ONE_KIND, oneFile, readList } from '@/lib/oneKindImport'
import { createBatch, deleteBatch, updateSheet } from '@/services/listImportService'
import type { ImportBatch, ImportKind } from '@/services/types/listImport'

interface Trouble {
  says: string[]
  /** What can go on: the files that were fine, or all of them for another try. */
  files: File[]
  next: 'others' | 'again' | null
  /** Too many unfinished imports: the way to them. */
  tooMany?: boolean
}

const LISTS = {
  drop: 'Drop your files here',
  needs: 'Student lists, staff lists and class lists. Excel or CSV, in whatever layout you keep them.',
  picker: 'Your lists',
  after: 'We show you what we understood before anything is added to your school, and you can undo an import afterwards. Up to 6 files at a time, 2 MB each.',
}
interface Props {
  /** Only one file of this kind is wanted. `sure`: it reads like one. */
  only?: { kind: ImportKind; onRead: (batch: ImportBatch, sure: boolean) => void }
}

export default function ListDropZone({ only }: Props) {
  const says = only ? ONE_KIND[only.kind] : LISTS
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const here = useRef(true)
  const [reading, setReading] = useState<File[] | null>(null)
  const [trouble, setTrouble] = useState<Trouble | null>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    here.current = true
    // A file dropped just beside the box would otherwise open in place of the page.
    const stay = (e: globalThis.DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', stay)
    window.addEventListener('drop', stay)
    return () => {
      here.current = false
      window.removeEventListener('dragover', stay)
      window.removeEventListener('drop', stay)
    }
  }, [])

  const read = async (files: File[]) => {
    setTrouble(null)
    setReading(files)
    try {
      if (only) {
        const { batch, sure } = await readList(files[0], only.kind, { createBatch, updateSheet, deleteBatch })
        if (here.current) only.onRead(batch, sure)
        // The dialog was closed meanwhile, so nobody is waiting for it.
        else void deleteBatch(batch.batchId).catch(() => {})
        return
      }
      const batch = await createBatch(files)
      // Gone somewhere else meanwhile: it waits under Your imports.
      if (here.current) router.push(importPath(batch.batchId))
    } catch (err) {
      if (!here.current) return
      const { text, others, retry, tooMany } = dropFailure(err, files)
      setReading(null)
      setTrouble({ says: [text], files: retry ? files : others, next: retry ? 'again' : others.length ? 'others' : null, tooMany })
    }
  }

  const take = (picked: File[]) => {
    if (reading || !picked.length) return
    const tooMany = only && oneFile(picked)
    if (tooMany) return setTrouble({ says: [tooMany], files: [], next: null })
    const { files, problems } = checkFiles(picked)
    if (problems.length) setTrouble({ says: problems, files, next: files.length ? 'others' : null })
    else void read(files)
  }

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      if (!reading) setOver(true)
    },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(false)
      take(Array.from(e.dataTransfer.files))
    },
  }

  return (
    <div>
      <div
        {...drop}
        className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          over ? 'border-accent bg-accent-soft' : 'border-accent/45 bg-accent-soft/50'
        }`}
      >
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white text-accent">
          {reading ? <Spinner /> : <ArrowUpTrayIcon className="h-7 w-7" aria-hidden="true" />}
        </span>

        {reading ? (
          <div role="status">
            <p className="font-display text-xl font-semibold text-slate-900">{only ? 'Matching your columns…' : reading.length === 1 ? 'Reading your file…' : `Reading your ${reading.length} files…`}</p>
            <p className="mx-auto mt-1 max-w-[46ch] break-words text-[15px] text-slate-600">
              {reading.map((f) => f.name).join(', ')}. This can take up to a minute.
            </p>
          </div>
        ) : (
          <>
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">{says.drop}</h2>
              <p className="mx-auto mt-1 max-w-[46ch] text-pretty text-[15px] text-slate-600">
                {says.needs}
              </p>
            </div>
            {trouble && (
              <div role="alert" className="flex max-w-full gap-2 rounded-lg bg-white px-4 py-3 text-left text-sm text-rose-700">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 space-y-1 break-words">
                  {trouble.says.map((s) => <p key={s}>{s}</p>)}
                </div>
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {trouble?.tooMany && <Link href={YOUR_IMPORTS_PATH} className={headerPrimary}>See your imports</Link>}
              {trouble?.next && (
                <button type="button" onClick={() => void read(trouble.files)} className={trouble.tooMany ? headerButton : headerPrimary}>
                  {trouble.next === 'again' ? 'Try again' : trouble.files.length === 1 ? 'Continue with the other file' : `Continue with the other ${trouble.files.length} files`}
                </button>
              )}
              {/* In the dialog it takes the keyboard, which would stay on the page behind. */}
              <button type="button" autoFocus={Boolean(only)} onClick={() => input.current?.click()} className={trouble?.next ? headerButton : headerPrimary}>
                {only ? (trouble ? 'Choose another file' : 'Choose a file') : trouble ? 'Choose other files' : 'Choose files'}
              </button>
            </div>
            {/* What it says is in the privacy policy too: change both together. */}
            <p className="max-w-[52ch] text-pretty text-[13px] text-slate-600">
              We use AI from OpenAI to read your lists. The first rows of each list are sent to OpenAI for this.{' '}
              <Link href={AI_PRIVACY_PATH} target="_blank" rel="noopener" className="rounded underline underline-offset-2 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">How we use AI</Link>
            </p>
          </>
        )}
        <input
          ref={input}
          type="file"
          multiple={!only}
          hidden
          accept={IMPORT_ACCEPT}
          aria-label={says.picker}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? [])
            e.target.value = ''
            take(picked)
          }}
        />
      </div>
      <p className="mt-3 max-w-[68ch] text-sm text-slate-600">
        {says.after}
      </p>
    </div>
  )
}
