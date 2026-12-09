'use client'

// New order → who it's for: a student found by name (this year's, the same
// feel as the office's other student search), whose guardians are offered as
// the person paying (the first is filled in; one tap changes it); or someone
// who isn't a student, typed in. A name is needed either way; an email and a
// phone are optional, and without an email nothing is emailed to them.

import React, { useEffect, useState } from 'react'
import { CheckIcon, MagnifyingGlassIcon, UserIcon } from '@heroicons/react/24/outline'
import { Field, FieldRow, inputClass } from '@/components/shared/modalKit'
import { gradeName } from '@/lib/shopOrders'
import { BUYER_NAME_MAX, EMAIL_MAX, PHONE_MAX } from '@/lib/shopCart'
import { chooseGuardian, guardianChoices, isChosenGuardian, pickStudent, setWho, type CounterDraft, type CounterField } from '@/lib/shopCounter'
import { searchCounterPeople } from '@/services/shopOrdersService'
import type { CounterStudent } from '@/services/types/shop'
import { FieldError, invalidClass } from '../shopUi'

const segment = (on: boolean) =>
  `min-h-11 flex-1 cursor-pointer rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
    on ? 'bg-white text-cyan-800 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-900'
  }`

export default function CounterWho({
  draft,
  onChange,
  errorFor,
  disabled,
}: {
  draft: CounterDraft
  onChange: (next: CounterDraft) => void
  errorFor: (field: CounterField) => string | null
  disabled: boolean
}) {
  const [query, setQuery] = useState('')
  // The last search's answer, with the words it was for.
  const [found, setFound] = useState<{ q: string; list: CounterStudent[]; failed: boolean }>({ q: '', list: [], failed: false })

  const q = query.trim()
  const searching = draft.who === 'student' && !draft.student
  useEffect(() => {
    if (!searching || q.length < 2) return
    let live = true
    const t = setTimeout(() => {
      searchCounterPeople(q)
        .then((res) => { if (live) setFound({ q, list: res.data.students, failed: false }) })
        .catch(() => { if (live) setFound({ q, list: [], failed: true }) })
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [q, searching])
  const answered = q.length >= 2 && found.q === q
  const matches = answered ? found.list : []

  const choose = (s: CounterStudent) => {
    onChange(pickStudent(draft, s))
    setQuery('')
  }

  const guardians = guardianChoices(draft.student)
  const whoError = errorFor('who')

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Who it’s for">
        <button type="button" role="radio" aria-checked={draft.who === 'student'} disabled={disabled} onClick={() => onChange(setWho(draft, 'student'))} className={segment(draft.who === 'student')}>
          A student
        </button>
        <button type="button" role="radio" aria-checked={draft.who === 'other'} disabled={disabled} onClick={() => onChange(setWho(draft, 'other'))} className={segment(draft.who === 'other')}>
          Someone else
        </button>
      </div>

      {draft.who === 'student' ? (
        draft.student ? (
          <div className="flex items-center gap-3 rounded-xl border border-cyan-200 bg-cyan-50/50 px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-cyan-600 ring-1 ring-cyan-100"><UserIcon className="h-5 w-5" aria-hidden="true" /></span>
            <p className="min-w-0 flex-1 text-sm font-semibold text-slate-900">
              {draft.student.name} {draft.student.grade && <span className="font-normal text-slate-500">{gradeName(draft.student.grade)}</span>}
            </p>
            <button type="button" onClick={() => onChange({ ...draft, student: null })} disabled={disabled} className="min-h-11 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-medium text-cyan-700 hover:bg-cyan-100/60 sm:min-h-9">
              Change
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type the student’s name"
                aria-label="Student’s name"
                aria-invalid={Boolean(whoError)}
                disabled={disabled}
                className={`${inputClass} h-12 pl-11 text-base sm:text-sm ${invalidClass(Boolean(whoError))}`}
              />
            </div>
            <FieldError message={whoError} />
            {matches.length > 0 && (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {matches.map((m) => {
                  const g = guardianChoices(m)
                  return (
                    <li key={m.studentId}>
                      <button type="button" onClick={() => choose(m)} className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left hover:bg-cyan-50 focus:bg-cyan-50 focus:outline-none">
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-slate-900">{m.name}</span>
                          {g.length > 0 && <span className="block truncate text-xs text-slate-500">{g.map((x) => x.name).join(' · ')}</span>}
                        </span>
                        <span className="shrink-0 text-xs text-slate-500">{gradeName(m.grade)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {answered && matches.length === 0 && (
              <p className="text-sm text-slate-500">
                {found.failed ? 'The search didn’t answer. Try again.' : 'No student by that name this year.'}{' '}
                <button type="button" onClick={() => onChange({ ...setWho(draft, 'other'), name: draft.name.trim() ? draft.name : q })} className="cursor-pointer font-medium text-cyan-700 hover:underline">
                  Type their name instead
                </button>
              </p>
            )}
          </div>
        )
      ) : null}

      {draft.who === 'student' && guardians.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Who’s paying</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Their guardians">
            {guardians.map((g) => {
              const on = isChosenGuardian(draft, g)
              return (
                <button
                  key={`${g.name}|${g.email ?? ''}`}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => onChange(chooseGuardian(draft, g))}
                  className={`inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-sm transition-colors duration-150 motion-reduce:transition-none sm:min-h-10 ${
                    on ? 'border-cyan-400 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-300' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-300'
                  }`}
                >
                  {on && <CheckIcon className="h-4 w-4 shrink-0 text-cyan-600" aria-hidden="true" />}
                  <span className="min-w-0">
                    <span className="block font-medium">{g.name}</span>
                    {g.email && <span className="block truncate text-xs text-slate-500">{g.email}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {(draft.who === 'other' || draft.student) && (
        <div className="space-y-3">
          <Field label={draft.who === 'other' ? 'Their name' : 'Name of the person paying'} htmlFor="counter-name">
            <input
              id="counter-name"
              value={draft.name}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
              maxLength={BUYER_NAME_MAX}
              autoComplete="off"
              disabled={disabled}
              aria-invalid={Boolean(draft.who === 'other' ? whoError : errorFor('name'))}
              className={`${inputClass} h-11 ${invalidClass(Boolean(draft.who === 'other' ? whoError : errorFor('name')))}`}
            />
            <FieldError message={draft.who === 'other' ? whoError : errorFor('name')} />
          </Field>
          <FieldRow>
            <Field label="Email · optional" htmlFor="counter-email">
              <input
                id="counter-email"
                type="email"
                inputMode="email"
                value={draft.email}
                onChange={(e) => onChange({ ...draft, email: e.target.value })}
                maxLength={EMAIL_MAX}
                autoComplete="off"
                disabled={disabled}
                aria-invalid={Boolean(errorFor('email'))}
                className={`${inputClass} h-11 ${invalidClass(Boolean(errorFor('email')))}`}
              />
              <FieldError message={errorFor('email')} />
            </Field>
            <Field label="Phone · optional" htmlFor="counter-phone">
              <input
                id="counter-phone"
                type="tel"
                inputMode="tel"
                value={draft.phone}
                onChange={(e) => onChange({ ...draft, phone: e.target.value })}
                maxLength={PHONE_MAX}
                autoComplete="off"
                disabled={disabled}
                aria-invalid={Boolean(errorFor('phone'))}
                className={`${inputClass} h-11 ${invalidClass(Boolean(errorFor('phone')))}`}
              />
              <FieldError message={errorFor('phone')} />
            </Field>
          </FieldRow>
          <p className="text-xs text-slate-500">{draft.email.trim() ? 'Their order and receipt are emailed there.' : 'Without an email, nothing is emailed to them.'}</p>
        </div>
      )}
    </div>
  )
}
