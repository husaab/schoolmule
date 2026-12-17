'use client'

// The pieces the School Bells page and its dialogs share.

import React, { useState } from 'react'
import { ExclamationTriangleIcon, PlayIcon, StopIcon } from '@heroicons/react/24/solid'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, selectClass } from '@/components/shared/modalKit'
import { useNotificationStore } from '@/store/useNotificationStore'
import { DAY_LETTERS, DAY_NAMES, daysText } from '@/lib/bells/format'
import { BUILTIN_SOUNDS, RING_SECONDS, soundName } from '@/lib/bells/sounds'
import type { BellSound } from '@/services/types/bells'
import type { SoundPreview } from './useSoundPreview'

/** Tells the office what went wrong, in the server's words. */
export const useBellToast = () => {
  const show = useNotificationStore((s) => s.showNotification)
  return {
    saved: (message: string) => show(message, 'success'),
    failed: (err: unknown) => show(err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.', 'error'),
  }
}

export const CardShell = ({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {action}
    </div>
    {children}
  </section>
)

export const CardAction = ({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    {...rest}
    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-cyan-700 hover:bg-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
  >
    {children}
  </button>
)

export const Switch = ({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!on)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none ${on ? 'bg-teal-500' : 'bg-slate-300'}`}
  >
    <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${on ? 'translate-x-6' : 'translate-x-1'}`} />
  </button>
)

/** The seven days as letters, the bell's own days filled in. */
export const DayLetters = ({ days, dim }: { days: readonly number[]; dim?: boolean }) => (
  <span role="img" aria-label={daysText(days)} title={daysText(days)} className="inline-flex gap-0.5">
    {DAY_LETTERS.map((letter, i) => {
      const on = days.includes(i + 1)
      return (
        <span
          key={DAY_NAMES[i]}
          aria-hidden="true"
          className={`flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold ${
            on ? (dim ? 'bg-slate-100 text-slate-400' : 'bg-teal-50 text-teal-700') : 'text-slate-300'
          }`}
        >
          {letter}
        </span>
      )
    })}
  </span>
)

export const DayPicker = ({ days, onChange }: { days: readonly number[]; onChange: (days: number[]) => void }) => (
  <div role="group" aria-label="Days" className="flex gap-1.5">
    {DAY_LETTERS.map((letter, i) => {
      const day = i + 1
      const on = days.includes(day)
      return (
        <button
          key={DAY_NAMES[i]}
          type="button"
          aria-pressed={on}
          aria-label={DAY_NAMES[i]}
          onClick={() => onChange(on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))}
          className={`h-10 min-w-0 max-w-10 flex-1 cursor-pointer rounded-xl border text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-1 ${
            on ? 'border-teal-500 bg-teal-500 text-white' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
          }`}
        >
          {letter}
        </button>
      )
    })}
  </div>
)

export const PlayButton = ({ sound, name, preview }: { sound: string; name: string; preview: SoundPreview }) => {
  const on = preview.playing === sound
  const Icon = on ? StopIcon : PlayIcon
  return (
    <button
      type="button"
      onClick={() => preview.toggle(sound)}
      aria-label={on ? `Stop ${name}` : `Play ${name}`}
      title={on ? 'Stop' : 'Play on this computer'}
      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-teal-600 hover:bg-teal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
    >
      <Icon className="h-4 w-4" />
    </button>
  )
}

/** Which sound, and for how long. */
export const SoundFields = ({ idPrefix, sound, ringSeconds, sounds, preview, onChange }: {
  idPrefix: string
  sound: string
  ringSeconds: number | null
  sounds: readonly BellSound[]
  preview: SoundPreview
  onChange: (change: { sound?: string; ringSeconds?: number | null }) => void
}) => {
  const known = BUILTIN_SOUNDS.some((s) => s.id === sound) || sounds.some((s) => s.id === sound)
  return (
    <FieldRow>
      <Field label="Sound" htmlFor={`${idPrefix}-sound`}>
        <div className="flex gap-2">
          <select
            id={`${idPrefix}-sound`}
            className={selectClass}
            value={sound}
            onChange={(e) => {
              preview.stop()
              onChange({ sound: e.target.value })
            }}
          >
            {!known && <option value={sound}>Removed sound</option>}
            {BUILTIN_SOUNDS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            {sounds.length > 0 && (
              <optgroup label="Your sounds">
                {sounds.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            )}
          </select>
          <PlayButton sound={sound} name={soundName(sound, sounds)} preview={preview} />
        </div>
      </Field>
      <Field label="Ring for" htmlFor={`${idPrefix}-length`}>
        <select
          id={`${idPrefix}-length`}
          className={selectClass}
          value={ringSeconds ?? ''}
          onChange={(e) => onChange({ ringSeconds: e.target.value === '' ? null : Number(e.target.value) })}
        >
          <option value="">Whole sound</option>
          {RING_SECONDS.map((s) => <option key={s} value={s}>{s} seconds</option>)}
        </select>
      </Field>
    </FieldRow>
  )
}

/** A refusal inside a dialog, beside the fields it's about. */
export const FormError = ({ children }: { children: React.ReactNode }) =>
  children ? (
    <p role="alert" className="flex gap-2 rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
      <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  ) : null

export const messageOf = (err: unknown): string => (err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.')

/** "Delete the 10:15 a.m. bell?" */
export const ConfirmModal = ({ title, body, action, onConfirm, onClose }: {
  title: string
  body: string
  action: string
  /** Rejects with the reason it couldn't. */
  onConfirm: () => Promise<void>
  onClose: () => void
}) => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal isOpen onClose={onClose} size="sm" closeOnEscape ariaLabel={title}>
      <ModalHeader title={title} tone="danger" icon={ExclamationTriangleIcon} />
      <ModalBody>
        <ConfirmBody>{body}</ConfirmBody>
        <FormError>{error}</FormError>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button
          variant="danger"
          loading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onConfirm()
              onClose()
            } catch (err) {
              setError(messageOf(err))
              setBusy(false)
            }
          }}
        >
          {action}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** One short name: a device's, or a sound's. */
export const NameModal = ({ title, label, initial, maxLength, action, onSave, onClose }: {
  title: string
  label: string
  initial: string
  maxLength: number
  action: string
  onSave: (name: string) => Promise<void>
  onClose: () => void
}) => {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal isOpen onClose={onClose} size="sm" closeOnEscape ariaLabel={title}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await onSave(name.trim())
            onClose()
          } catch (err) {
            setError(messageOf(err))
            setBusy(false)
          }
        }}
      >
        <ModalHeader title={title} />
        <ModalBody>
          <Field label={label} htmlFor="bell-name">
            <input id="bell-name" autoFocus className={selectClass} value={name} maxLength={maxLength} onChange={(e) => setName(e.target.value)} />
          </Field>
          <FormError>{error}</FormError>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>{action}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
