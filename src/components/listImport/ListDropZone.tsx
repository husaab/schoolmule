'use client'

// Where a school's own lists are dropped (Get started, Admin Panel → Bring in
// your lists). The files are read at once, and the page that says what was
// understood opens. Nothing is saved to the school here.

import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpTrayIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { IMPORT_ACCEPT, checkFiles, failureText, importPath } from '@/lib/listImport'
import { createBatch } from '@/services/listImportService'

type State =
  | { at: 'waiting' }
  /** Some of what was picked can't be read. The rest waits for a yes. */
  | { at: 'refused'; problems: string[]; files: File[] }
  | { at: 'reading'; files: File[] }
  | { at: 'failed'; text: string; files: File[] }

export default function ListDropZone() {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const here = useRef(true)
  const [state, setState] = useState<State>({ at: 'waiting' })
  const [over, setOver] = useState(false)
  const reading = state.at === 'reading'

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
    setState({ at: 'reading', files })
    try {
      const batch = await createBatch(files)
      // Gone somewhere else meanwhile: it waits under Your imports.
      if (here.current) router.push(importPath(batch.batchId))
    } catch (err) {
      if (here.current) setState({ at: 'failed', files, text: failureText(err, "We couldn't read that. Try again in a minute.") })
    }
  }

  const take = (picked: File[]) => {
    if (reading || !picked.length) return
    const { files, problems } = checkFiles(picked)
    if (problems.length) setState({ at: 'refused', files, problems })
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

  const choose = (label: string, className: string) => (
    <button type="button" onClick={() => input.current?.click()} className={className}>{label}</button>
  )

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
            <p className="font-display text-xl font-semibold text-slate-900">{state.files.length === 1 ? 'Reading your file…' : `Reading your ${state.files.length} files…`}</p>
            <p className="mx-auto mt-1 max-w-[46ch] break-words text-[15px] text-slate-600">
              {state.files.map((f) => f.name).join(', ')}. This can take up to a minute.
            </p>
          </div>
        ) : (
          <>
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">Drop your files here</h2>
              <p className="mx-auto mt-1 max-w-[46ch] text-pretty text-[15px] text-slate-600">
                Student lists, staff lists and class lists. Excel or CSV, in whatever layout you keep them.
              </p>
            </div>
            {(state.at === 'failed' || state.at === 'refused') && (
              <div role="alert" className="flex max-w-full gap-2 rounded-lg bg-white px-4 py-3 text-left text-sm text-rose-700">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {state.at === 'failed' ? (
                  <p className="min-w-0 break-words">{state.text}</p>
                ) : (
                  <ul className="min-w-0 space-y-1 break-words">{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>
                )}
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {state.at === 'failed' && <button type="button" onClick={() => void read(state.files)} className={headerPrimary}>Try again</button>}
              {state.at === 'refused' && state.files.length > 0 && (
                <button type="button" onClick={() => void read(state.files)} className={headerPrimary}>
                  {state.files.length === 1 ? 'Continue with the other file' : `Continue with the other ${state.files.length} files`}
                </button>
              )}
              {state.at === 'waiting' ? choose('Choose files', headerPrimary) : choose('Choose other files', headerButton)}
            </div>
          </>
        )}
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={IMPORT_ACCEPT}
          aria-label="Your lists"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? [])
            e.target.value = ''
            take(picked)
          }}
        />
      </div>
      <p className="mt-3 max-w-[68ch] text-sm text-slate-600">
        We show you what we understood before anything is saved, and you can undo an import afterwards. Up to 6 files at a time, 2 MB each.
      </p>
    </div>
  )
}
