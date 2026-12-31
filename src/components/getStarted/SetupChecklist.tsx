'use client'

// Get started, the right column: what a new school has done and still has to
// do, ticked from the server's counts (lib/schoolSetup). A row leads to its
// page or opens under itself: the share card, the logo.

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import SchoolLogoForm from '@/components/branding/SchoolLogoForm'
import SignupShareCard from '@/components/signupShare/SignupShareCard'
import { setupRows, type SetupRow, type SetupRowId } from '@/lib/schoolSetup'
import type { SchoolSetup } from '@/services/types/schoolSetup'

interface Props {
  setup: SchoolSetup
  onStep: (steps: Partial<SchoolSetup['steps']>) => void
  onChoosePassword: () => void
  onHide: () => void
  hiding: boolean
}

const rowClass =
  'flex w-full items-start gap-3 px-5 py-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent'
const pressable = `${rowClass} cursor-pointer transition-colors hover:bg-side`
const mark = 'h-5 w-5 shrink-0 self-center text-slate-400'

function Face({ row, next, children }: { row: SetupRow; next: boolean; children?: ReactNode }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
          row.done ? 'bg-emerald-700 text-white' : `border-2 ${next ? 'border-accent bg-accent-soft' : 'border-slate-300'}`
        }`}
      >
        {row.done && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-medium leading-6 ${row.done ? 'text-slate-500' : 'text-slate-900'}`}>
          {row.label}
          {row.id !== 'school' && <span className="sr-only">{row.done ? ', done' : ', to do'}</span>}
        </span>
        <span className="block text-pretty text-sm text-slate-600">{row.detail}</span>
      </span>
      {children}
    </>
  )
}

export default function SetupChecklist({ setup, onStep, onChoosePassword, onHide, hiding }: Props) {
  const [open, setOpen] = useState<SetupRowId | null>(null)
  const rows = setupRows(setup)
  const next = rows.find((r) => !r.done)?.id
  const { school } = setup

  const inside: Partial<Record<SetupRowId, ReactNode>> = {
    share: <SignupShareCard compact slug={school.linkName} schoolName={school.name} onShared={() => onStep({ shared: true })} />,
    logo: (
      <SchoolLogoForm
        hint="Shown in the menu, on your sign-up page and in emails, and on report cards."
        onSaved={(logoUrl) => onStep({ logo: Boolean(logoUrl) })}
      />
    ),
  }

  return (
    <section aria-label="Set up your school" className="overflow-hidden rounded-2xl border border-line">
      <h2 className="px-5 pb-2 pt-4 font-display text-lg font-semibold text-slate-900">Set up your school</h2>
      <ul>
        {rows.map((row) => {
          const face = (after?: ReactNode) => <Face row={row} next={row.id === next}>{after}</Face>
          const panel = inside[row.id]
          const isOpen = open === row.id
          return (
            <li key={row.id} className="border-t border-line first:border-t-0">
              {panel ? (
                <>
                  <button
                    type="button"
                    className={pressable}
                    aria-expanded={isOpen}
                    aria-controls={`setup-${row.id}`}
                    onClick={() => setOpen(isOpen ? null : row.id)}
                  >
                    {face(<ChevronDownIcon className={`${mark} transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />)}
                  </button>
                  {isOpen && <div id={`setup-${row.id}`} className="px-5 pb-5 pt-3">{panel}</div>}
                </>
              ) : row.id === 'password' ? (
                <button type="button" className={pressable} onClick={onChoosePassword}>
                  {face(<ChevronRightIcon className={mark} aria-hidden="true" />)}
                </button>
              ) : row.href ? (
                <Link href={row.href} className={pressable}>
                  {face(<ChevronRightIcon className={mark} aria-hidden="true" />)}
                </Link>
              ) : (
                <div className={rowClass}>{face()}</div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-2 border-t border-line px-5 py-3 text-sm text-slate-600">
        <button
          type="button"
          onClick={onHide}
          disabled={hiding}
          className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          Hide this page
        </button>
        <span>You can bring it back from School Settings.</span>
      </div>
    </section>
  )
}
