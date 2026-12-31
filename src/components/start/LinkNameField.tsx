'use client'

import { useState } from 'react'
import { CheckIcon } from '@heroicons/react/24/outline'
import { LINK_NAME_REFUSED, linkNameError, type LinkNameStatus } from '@/lib/schoolStart'
import { linkClass } from './parts'

interface Props {
  /** The link name as it stands: typed, or following the school's name. */
  linkName: string
  status: LinkNameStatus
  suggestion: string | null
  /** Say what is wrong now, and open the field for a school name that makes no link by itself. */
  showProblem: boolean
  onChange: (linkName: string) => void
}

const STATUS_TEXT: Record<LinkNameStatus, string> = {
  available: 'Available',
  taken: 'Taken',
  reserved: 'Not available',
  checking: 'Checking…',
  invalid: '',
  unknown: '',
}

/** "Your school's sign-up page: schoolmule.ca/signup/maplegrove", with Available or Taken, and Change. */
export default function LinkNameField({ linkName, status, suggestion, showProblem, onChange }: Props) {
  const [changing, setChanging] = useState(false)
  const problem = status === 'invalid' ? linkNameError(linkName) : status === 'taken' || status === 'reserved' ? LINK_NAME_REFUSED[status] : null
  const shown = problem !== null && (status !== 'invalid' || showProblem || (changing && linkName !== ''))
  const editing = changing || (status === 'invalid' && showProblem)
  const title = 'Your school’s sign-up page'
  const titleClass = 'block text-[13px] font-semibold text-slate-500'

  return (
    <div className={`rounded-xl border-2 bg-white px-4 py-3.5 ${shown ? 'border-rose-600' : 'border-slate-200'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-[1_1_260px]">
          {editing ? (
            <>
              <label htmlFor="start-link" className={titleClass}>{title}</label>
              <div className="mt-1 flex items-center text-base">
                <span id="start-link-site" className="text-slate-500">schoolmule.ca/signup/</span>
                <input
                  id="start-link"
                  type="text"
                  autoFocus={changing}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={linkName}
                  onChange={(e) => {
                    // Typing makes it theirs: the field stays open once what they type is fine.
                    setChanging(true)
                    onChange(e.target.value.toLowerCase())
                  }}
                  aria-invalid={shown || undefined}
                  aria-describedby={shown ? 'start-link-site start-link-problem start-link-hint' : 'start-link-site start-link-hint'}
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1.5 py-1 font-semibold text-accent focus:border-accent focus:outline-none focus:ring-0"
                />
              </div>
            </>
          ) : (
            <>
              <span className={titleClass}>{title}</span>
              <span className="break-all text-base text-slate-800">
                schoolmule.ca/signup/
                {linkName ? <strong className="font-semibold text-accent">{linkName}</strong> : <span className="text-slate-400">yourschool</span>}
              </span>
            </>
          )}
        </div>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
            status === 'available' ? 'text-emerald-700' : status === 'checking' ? 'text-slate-500' : 'text-rose-600'
          }`}
        >
          {status === 'available' && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
          {STATUS_TEXT[status]}
        </span>
        {!editing && (
          <button id="start-link" type="button" onClick={() => setChanging(true)} aria-label="Change your sign-up page’s link" className={`${linkClass} cursor-pointer text-sm`}>
            Change
          </button>
        )}
      </div>

      {shown && (
        <p id="start-link-problem" className="mt-2 text-sm text-rose-600">
          {problem}{' '}
          {suggestion && status !== 'invalid' && (
            <button type="button" onClick={() => onChange(suggestion)} className={`${linkClass} cursor-pointer`}>
              Use {suggestion}
            </button>
          )}
        </p>
      )}
      <p id="start-link-hint" className="mt-2 text-[13px] text-slate-500">
        The link you give families and staff. It can’t be changed later.
      </p>
    </div>
  )
}
