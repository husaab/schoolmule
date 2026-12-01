'use client'

// Copying the shop's links, for the office's quick links. A Copy button says
// "Copied" where it is; when the browser refuses the clipboard, the link is
// shown selected so it can be copied by hand. "View" links open the shop in
// a new tab (staff see their closed shop as a preview).

import React, { useEffect, useRef, useState } from 'react'
import { ArrowTopRightOnSquareIcon, CheckIcon, LinkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { linkLabel } from '@/lib/shop'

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

/** The link, selected, for when the clipboard said no. */
export function CopyFallbackModal({ text, onClose }: { text: string | null; onClose: () => void }) {
  return (
    <Modal isOpen={Boolean(text)} onClose={onClose} size="sm" ariaLabel="Copy the link">
      <ModalHeader title="Copy the link" icon={LinkIcon} />
      <ModalBody>
        <p className="text-sm text-slate-600">Your browser didn’t let SchoolMule copy it. It’s selected below: press Ctrl+C (⌘C on a Mac) to copy it.</p>
        <input
          readOnly
          autoFocus
          value={text ?? ''}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="The link"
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
export function CopyButton({ text, label = 'Copy link', className = '' }: { text: string; label?: string; className?: string }) {
  const [copied, flash] = useCopied()
  const [fallback, setFallback] = useState<string | null>(null)
  const copy = async () => {
    if (await copyText(text)) flash()
    else setFallback(text)
  }
  return (
    <>
      <Button variant="secondary" onClick={() => void copy()} className={className}>
        <CopyLabel copied={copied} label={label} />
      </Button>
      <CopyFallbackModal text={fallback} onClose={() => setFallback(null)} />
    </>
  )
}

const viewClass =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

/** "View shop ↗": the shop (or a product in it) in a new tab. */
export function ViewLink({ path, label = 'View shop', className = '' }: { path: string; label?: string; className?: string }) {
  return (
    <a href={path} target="_blank" rel="noopener noreferrer" className={`${viewClass} ${className}`}>
      <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

/**
 * The shop's link as people read it, with Copy and View. When copying is
 * refused, the full link is put in the box and selected.
 */
export function LinkField({ path, viewLabel = 'View shop' }: { path: string; viewLabel?: string }) {
  const url = absoluteUrl(path)
  const [copied, flash] = useCopied()
  const [full, setFull] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const copy = async () => {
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={box}
          readOnly
          value={full ? url : linkLabel(url)}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Shop link"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void copy()} className="min-h-11 flex-1 sm:min-h-0 sm:flex-none">
            <CopyLabel copied={copied} label="Copy link" />
          </Button>
          <ViewLink path={path} label={viewLabel} className="min-h-11 flex-1 sm:min-h-0 sm:flex-none" />
        </div>
      </div>
      {full && <p className="text-xs text-slate-500">Your browser didn’t let SchoolMule copy it. It’s selected: press Ctrl+C (⌘C on a Mac).</p>}
    </div>
  )
}
