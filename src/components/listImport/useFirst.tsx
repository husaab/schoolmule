'use client'

// A long list on Check: its first few, a button for the rest, and a line where
// the server sent only the first ones of more.

import { useState, type ReactNode } from 'react'

const number = (n: number) => n.toLocaleString('en-CA')

/** `total` is how many there are in all, also past the ones in `items`. */
export function useFirst<T>(items: readonly T[], total: number, few: number): { shown: readonly T[]; more: ReactNode } {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, few)
  const cut = total > items.length
  const more = shown.length < items.length ? (
    <button type="button" onClick={() => setAll(true)} className="mt-2 cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      {cut ? `Show the first ${number(items.length)}` : `Show all ${number(total)}`}
    </button>
  ) : cut ? <p className="mt-2 text-sm">Showing the first {number(items.length)} of {number(total)}.</p> : null
  return { shown, more }
}
