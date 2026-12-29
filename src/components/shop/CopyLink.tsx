'use client'

// Copying a link the office hands out: the shop's, and the school's sign-up
// page (components/signupShare). A Copy button says
// "Copied" where it is; when the browser refuses the clipboard, the link is
// shown selected so it can be copied by hand. "View" links open the shop in
// a new tab (staff see their closed shop as a preview). Slice 8: a discount
// code as a chip that copies itself (CopyChip).

import React, { useEffect, useRef, useState } from 'react'
import { ArrowTopRightOnSquareIcon, CheckIcon, ClipboardDocumentIcon, LinkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { linkLabel } from '@/lib/shop'
import { headerButton } from '@/components/shell/PageHeader'

/** The full address of a path on this site. */
export const absoluteUrl = (path: string): string => (typeof window === 'undefined' ? path : `${window.location.origin}${path}`)

/** Copies text to the clipboard; false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Refused (no permission, or not a secure page): try the old way.
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  } catch {
    return false
  }
}

/** The link (or a code), selected, for when the clipboard said no. */
export function CopyFallbackModal({ text, onClose, what = 'link' }: { text: string | null; onClose: () => void; what?: 'link' | 'code' }) {
  return (
    <Modal isOpen={Boolean(text)} onClose={onClose} size="sm" ariaLabel={`Copy the ${what}`}>
      <ModalHeader title={`Copy the ${what}`} icon={what === 'code' ? ClipboardDocumentIcon : LinkIcon} />
      <ModalBody>
        <p className="text-sm text-slate-600">Your browser didn’t let SchoolMule copy it. It’s selected below: press Ctrl+C (⌘C on a Mac) to copy it.</p>
        <input
          readOnly
          autoFocus
          value={text ?? ''}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={`The ${what}`}
          className="w-full rounded-xl border border-cyan-200 bg-cyan-50/50 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Done</Button>
      </ModalFooter>
    </Modal>
  )
}

/** "Copied" for two seconds after a copy, then back. */
function useCopied(): [boolean, () => void] {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const flash = () => {
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return [copied, flash]
}

/** The label and "Copied" share one width, so the button never jumps. */
function CopyLabel({ copied, label }: { copied: boolean; label: string }) {
  return (
    <>
      <span className="grid" aria-hidden="true">
        <span className={`col-start-1 row-start-1 inline-flex items-center gap-2 transition-opacity duration-150 motion-reduce:transition-none ${copied ? 'opacity-0' : ''}`}>
          <LinkIcon className="h-4 w-4" />{label}
        </span>
        <span className={`col-start-1 row-start-1 inline-flex items-center gap-2 text-emerald-700 transition-opacity duration-150 motion-reduce:transition-none ${copied ? '' : 'opacity-0'}`}>
          <CheckIcon className="h-4 w-4" />Copied
        </span>
      </span>
      <span className="sr-only">{label}</span>
      <span className="sr-only" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </>
  )
}

/** A Copy button for a link that isn't shown on the page (it opens the link, selected, if copying fails). */
export function CopyButton({ text, label = 'Copy link', className = '', header = false }: { text: string; label?: string; className?: string; /** Dressed for a page's title row. */ header?: boolean }) {
  const [copied, flash] = useCopied()
  const [fallback, setFallback] = useState<string | null>(null)
  const copy = async () => {
    if (await copyText(text)) flash()
    else setFallback(text)
  }
  return (
    <>
      {header ? (
        <button type="button" onClick={() => void copy()} className={`${headerButton} ${className}`}><CopyLabel copied={copied} label={label} /></button>
      ) : (
        <Button variant="secondary" onClick={() => void copy()} className={className}>
          <CopyLabel copied={copied} label={label} />
        </Button>
      )}
      <CopyFallbackModal text={fallback} onClose={() => setFallback(null)} />
    </>
  )
}

const viewClass =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

/** "View shop ↗": the shop (or a product in it) in a new tab. */
export function ViewLink({ path, label = 'View shop', className = '', header = false }: { path: string; label?: string; className?: string; header?: boolean }) {
  return (
    <a href={path} target="_blank" rel="noopener noreferrer" className={`${header ? headerButton : viewClass} ${className}`}>
      <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

interface LinkFieldProps {
  path: string
  viewLabel?: string
  ariaLabel?: string
  /** Runs on each press of Copy. */
  onCopy?: () => void
  /** The buttons under the link at every width, for a narrow column. */
  stacked?: boolean
}

/**
 * A link as people read it, with Copy and View. When copying is refused, the
 * full link is put in the box and selected.
 */
export function LinkField({ path, viewLabel = 'View shop', ariaLabel = 'Shop link', onCopy, stacked = false }: LinkFieldProps) {
  const url = absoluteUrl(path)
  const [copied, flash] = useCopied()
  const [full, setFull] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const button = stacked ? 'min-h-11 flex-1 lg:min-h-0' : 'min-h-11 flex-1 sm:min-h-0 sm:flex-none'
  const copy = async () => {
    onCopy?.()
    if (await copyText(url)) {
      flash()
      return
    }
    setFull(true)
    requestAnimationFrame(() => {
      box.current?.focus()
      box.current?.select()
    })
  }
  return (
    <div className="space-y-1.5">
      <div className={`flex flex-col gap-2 ${stacked ? '' : 'sm:flex-row'}`}>
        <input
          ref={box}
          readOnly
          value={full ? url : linkLabel(url)}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={ariaLabel}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void copy()} className={button}>
            <CopyLabel copied={copied} label="Copy link" />
          </Button>
          <ViewLink path={path} label={viewLabel} className={button} />
        </div>
      </div>
      {full && <p className="text-xs text-slate-500">Your browser didn’t let SchoolMule copy it. It’s selected: press Ctrl+C (⌘C on a Mac).</p>}
    </div>
  )
}

/**
 * A discount code as a chip: tap it to copy the code ("Copied" in place, a
 * tick for two seconds); when the browser refuses, the code is shown
 * selected to copy by hand.
 */
export function CopyChip({ text, className = '', size = 'md' }: { text: string; className?: string; size?: 'sm' | 'md' }) {
  const [copied, flash] = useCopied()
  const [fallback, setFallback] = useState<string | null>(null)
  const copy = async () => {
    if (await copyText(text)) flash()
    else setFallback(text)
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void copy()}
        title={copied ? 'Copied' : 'Copy the code'}
        className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border font-mono font-semibold tracking-wide transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
          copied ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-cyan-200 bg-cyan-50 text-cyan-900 hover:border-cyan-300 hover:bg-cyan-100'
        } ${size === 'sm' ? 'min-h-7 px-2 py-0.5 text-xs' : 'min-h-9 px-2.5 py-1 text-sm'} ${className}`}
      >
        <span className="truncate">{text}</span>
        {copied ? <CheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" /> : <ClipboardDocumentIcon className="h-4 w-4 shrink-0 text-cyan-600" aria-hidden="true" />}
        <span className="sr-only">{copied ? ', copied' : ', copy it'}</span>
        <span className="sr-only" aria-live="polite">{copied ? 'Copied' : ''}</span>
      </button>
      <CopyFallbackModal text={fallback} onClose={() => setFallback(null)} what="code" />
    </>
  )
}
