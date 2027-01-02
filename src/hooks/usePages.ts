// src/hooks/usePages.ts
// A list that comes a page at a time, newest first: useLoad for the first
// page of `scope`, then Show older adds the page after the last. A page that
// arrives after the scope moved on is dropped; one that fails leaves the list
// as it is and says so beside the button.
'use client'

import { useEffect, useRef, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'

export interface Page<T> {
  rows: T[]
  /** Asks for the page after this one; null at the end. */
  next: string | null
}

export function usePages<T>(scope: string | null, load: (before: string | null) => Promise<Page<T>>) {
  const { data, previous, error, loading, reload, patch } = useLoad(scope, () => load(null))
  const [asking, setAsking] = useState<string | null>(null)
  const [failed, setFailed] = useState<{ scope: string | null; message: string } | null>(null)
  const now = useRef(scope)
  useEffect(() => {
    now.current = scope
  })

  const older = async () => {
    if (!data?.next || asking === scope) return
    setAsking(scope)
    setFailed(null)
    try {
      const page = await load(data.next)
      if (now.current === scope) patch((have) => (have.next === data.next ? { rows: [...have.rows, ...page.rows], next: page.next } : have))
    } catch (err) {
      setFailed({ scope, message: err instanceof Error && err.message ? err.message : 'Older entries couldn’t be loaded.' })
    } finally {
      setAsking(null)
    }
  }

  return {
    /** Null until the first page is here. */
    rows: data?.rows ?? null,
    /** While a new scope loads: the rows of the one before it. */
    previous: previous?.rows ?? null,
    next: data?.next ?? null,
    error,
    loading,
    reload,
    older,
    olderBusy: asking !== null && asking === scope,
    olderError: failed?.scope === scope ? failed.message : null,
  }
}
