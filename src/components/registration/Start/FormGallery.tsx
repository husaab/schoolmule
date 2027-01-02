'use client'

// The ways to start a form: a ready-made one, a few words that Muley turns
// into a draft, or a blank one. Stands on the Forms page itself while the
// school has no form, and in the New form window after that.

import { useEffect, useState } from 'react'
import {
  CameraIcon, DocumentPlusIcon, HeartIcon, MapIcon, SparklesIcon, UserGroupIcon, UserPlusIcon, ArrowPathIcon,
} from '@heroicons/react/24/outline'
import { Button, inputClass } from '@/components/shared/modalKit'
import { aiFailure, type AiFailure } from '@/lib/aiFailure'
import { DESCRIBE_IDEAS, DESCRIBE_PRIVACY, MAX_DESCRIPTION, MIN_DESCRIPTION, questionCount } from '@/lib/formStart'
import { describeForm, getFormTemplates } from '@/services/registrationService'
import type { FormStarter } from '@/services/types/registration'

const LOOK: Record<string, { icon: typeof MapIcon; tile: string }> = {
  'family-details': { icon: UserGroupIcon, tile: 'bg-cyan-100 text-cyan-700' },
  'new-student': { icon: UserPlusIcon, tile: 'bg-emerald-100 text-emerald-700' },
  'returning-student': { icon: ArrowPathIcon, tile: 'bg-indigo-100 text-indigo-700' },
  'trip-permission': { icon: MapIcon, tile: 'bg-amber-100 text-amber-700' },
  medical: { icon: HeartIcon, tile: 'bg-rose-100 text-rose-700' },
  'photo-video': { icon: CameraIcon, tile: 'bg-violet-100 text-violet-700' },
}
const PLAIN = { icon: DocumentPlusIcon, tile: 'bg-slate-100 text-slate-600' }

const card = 'flex h-full w-full cursor-pointer items-start gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-accent hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60'

interface Props {
  /** A starter was chosen, to look at before it is used. */
  onPick: (starter: FormStarter) => void
  onBlank: () => void
  /** The blank form is being made. */
  busy?: boolean
}

export default function FormGallery({ onPick, onBlank, busy = false }: Props) {
  const [templates, setTemplates] = useState<FormStarter[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let current = true
    getFormTemplates().then((list) => { if (current) setTemplates(list) }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [tries])

  const [words, setWords] = useState('')
  const [drafting, setDrafting] = useState(false)
  const [failure, setFailure] = useState<AiFailure | null>(null)
  const canDraft = words.trim().length >= MIN_DESCRIPTION && !drafting
  const draft = async () => {
    if (!canDraft) return
    setDrafting(true)
    setFailure(null)
    try {
      onPick(await describeForm(words.trim()))
    } catch (err) {
      setFailure(aiFailure(err, err instanceof Error ? err.message : 'The form couldn’t be drafted. Try again in a moment.'))
    } finally {
      setDrafting(false)
    }
  }

  return (
    <div className="space-y-7">
      <section aria-labelledby="ready-made-title">
        <h2 id="ready-made-title" className="text-base font-semibold text-slate-900">Start with a ready-made form</h2>
        <p className="mt-0.5 text-sm text-slate-500">Look it over first. It becomes your own draft, yours to change.</p>
        {failed ? (
          <p role="alert" className="mt-4 text-sm text-slate-600">
            The ready-made forms didn’t load.{' '}
            <button type="button" onClick={() => { setFailed(false); setTries((n) => n + 1) }} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2" aria-busy={!templates}>
            {templates === null
              ? Array.from({ length: 6 }, (_, i) => <li key={i} className="h-24 rounded-2xl bg-slate-100 motion-safe:animate-pulse" />)
              : templates.map((t) => {
                const { icon: Icon, tile } = LOOK[t.key] ?? PLAIN
                return (
                  <li key={t.key}>
                    <button type="button" className={card} onClick={() => onPick(t)}>
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tile}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900">{t.name}</span>
                        <span className="mt-0.5 block text-sm text-slate-600">{t.line}</span>
                        <span className="mt-1 block text-xs text-slate-500">{questionCount(t.fields.length)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
          </ul>
        )}
      </section>

      <section aria-labelledby="describe-title" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <SparklesIcon className="h-5 w-5 text-cyan-600" aria-hidden="true" />
          <h2 id="describe-title" className="text-base font-semibold text-slate-900">Or say what you need and Muley drafts it</h2>
        </div>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void draft() }}>
          <input
            aria-label="Describe the form"
            className={`${inputClass} min-w-0 flex-1 basis-60`}
            value={words}
            maxLength={MAX_DESCRIPTION}
            placeholder="What is the form for, and what do you want to ask?"
            onChange={(e) => setWords(e.target.value)}
          />
          <Button type="submit" loading={drafting} disabled={!canDraft}>{drafting ? 'Drafting' : 'Draft it'}</Button>
        </form>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {DESCRIBE_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={drafting}
              onClick={() => setWords(idea)}
              className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs text-slate-700 transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
            >
              {idea}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-slate-500">{DESCRIBE_PRIVACY}</p>
        {failure && (
          <p role="alert" className={`mt-3 rounded-lg px-3 py-2 text-sm ${failure.paused ? 'bg-fill text-slate-700' : 'bg-rose-50 text-rose-700'}`}>{failure.text}</p>
        )}
      </section>

      <button type="button" disabled={busy} onClick={onBlank} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60">
        <DocumentPlusIcon className="h-5 w-5" aria-hidden="true" />Start with a blank form
      </button>
    </div>
  )
}
