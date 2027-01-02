'use client'
// Finds a course in the Ministry's list by code or name.

import { useEffect, useState } from 'react'
import SearchField from '@/components/shared/SearchField'
import Spinner from '@/components/Spinner'
import { creditWords } from '@/lib/courses'
import { searchMinistryCourses } from '@/services/highSchoolService'
import type { MinistryCourse } from '@/services/types/highSchool'

export default function MinistryCourseSearch({ onPick }: { onPick: (course: MinistryCourse) => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; courses: MinistryCourse[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const typed = q.trim()

  useEffect(() => {
    if (typed.length < 2) return
    const stop = new AbortController()
    const wait = setTimeout(() => {
      searchMinistryCourses(typed, '', stop.signal).then(
        (r) => { setFailed(false); setFound({ q: typed, courses: r.courses }) },
        () => { if (!stop.signal.aborted) setFailed(true) },
      )
    }, 250)
    return () => { clearTimeout(wait); stop.abort() }
  }, [typed])

  const shown = typed.length < 2 ? null : found
  return (
    <div>
      <SearchField label="Course code or name" placeholder="ENG2D, biology, drama…" value={q} onChange={setQ} autoFocus />
      <div className="mt-3 min-h-40" aria-live="polite">
        {typed.length < 2 ? (
          <p className="text-sm text-slate-500">Type a code or a few letters of the name. The code fills in the grade, credit and how the mark is made up.</p>
        ) : failed ? (
          <p className="text-sm text-slate-600">The Ministry’s list couldn’t be loaded. Keep typing to try again.</p>
        ) : !shown ? (
          <div className="flex justify-center py-8"><Spinner size="md" /></div>
        ) : shown.courses.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing in the Ministry’s list matches “{shown.q}”.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-slate-200">
            {shown.courses.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  disabled={c.added}
                  onClick={() => onPick(c)}
                  className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
                >
                  <span className="w-16 shrink-0 font-semibold tabular-nums text-slate-900">{c.code}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-900">{c.title}</span>
                    <span className="block text-xs text-slate-500">{[c.grade && `Grade ${c.grade}`, c.typeLabel, creditWords(c.creditValue)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-slate-500">{c.added ? 'In your list' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
