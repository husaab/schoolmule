// The open folder's name above the files, as a box to change it. In a row that
// scrolls sideways, so it grows with the name instead of opening over things.
'use client'

import { useRef, useState, type KeyboardEvent } from 'react'

export default function CrumbBox({ name, onRename }: { name: string; onRename: (name: string | null) => void }) {
  const [value, setValue] = useState(name)
  const over = useRef(false)
  const done = (save: boolean) => {
    if (over.current) return
    over.current = true
    onRename(save && value.trim() && value.trim() !== name ? value.trim() : null)
  }
  const key = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') { e.preventDefault(); done(true) }
    if (e.key === 'Escape') { e.preventDefault(); done(false) }
  }
  return (
    <span className="inline-grid min-w-40 rounded-lg border border-cyan-500 bg-white font-semibold text-slate-900 ring-2 ring-inset ring-cyan-200">
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-pre px-2 py-1.5">{value}</span>
      <input
        autoFocus size={1} value={value} maxLength={120} aria-label={`New name for ${name}`}
        onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value)} onKeyDown={key} onBlur={() => done(true)}
        className="col-start-1 row-start-1 w-full min-w-0 bg-transparent px-2 py-1.5 outline-none"
      />
    </span>
  )
}
