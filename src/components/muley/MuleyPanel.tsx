'use client'
// Muley's panel: the conversation, or the list of earlier ones. On a wide
// screen there is no dimming, so the page stays in view and usable beside it:
// a compact chat window in the bottom corner on the side Muley's button is on,
// or the full height of the right edge, as the person picks (lib/muley/panelSize). On a phone it is a sheet
// that rises to nearly the full height; dragged down by its top, it stops
// halfway so the screen above shows and can be used.

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftIcon, ArrowsPointingInIcon, ArrowsPointingOutIcon, ClockIcon, PencilSquareIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import MuleyAvatar from './MuleyAvatar'
import MuleyMessage from './MuleyMessage'
import MuleyComposer from './MuleyComposer'
import MuleyNotice from './MuleyNotice'
import { useMuleyStore } from '@/store/useMuleyStore'
import { useUserStore } from '@/store/useUserStore'
import { useMuleyPanelSize } from '@/hooks/useMuleyPanelSize'
import { useScreen } from '@/hooks/useScreen'
import { useCornerStore } from '@/store/useCornerStore'
import { can, isFullAdmin } from '@/lib/permissions'
import { muleyTone } from './tone'
import { pageContextFor, pageLabel, startersFor } from '@/lib/muley/pageContext'
import { noticeFor } from '@/lib/muley/notice'
import { dragSheetTop, settleSheet, sheetStops, type SheetStop } from '@/lib/muley/panelSize'
import type { LauncherSide } from '@/lib/muley/launcher'
import type { Block, ChoiceOption } from '@/lib/muley/types'

const onPhone = () => window.matchMedia('(max-width: 767px)').matches
/** The tall sheet's gap above it: the page's edge still shows (top-3). */
const SHEET_GAP = 12

// The window's place and shape, wider than a phone. Every class is written out in full so Tailwind finds it.
const WIDE = {
  compact: 'md:inset-x-auto md:top-auto md:bottom-4 md:h-[min(640px,calc(100dvh_-_2rem))] md:w-[380px] md:rounded-2xl md:border lg:bottom-6 lg:h-[min(640px,calc(100dvh_-_3rem))]',
  full: 'md:inset-x-auto md:inset-y-0 md:right-0 md:top-0 md:w-[420px] md:rounded-none md:border-l',
} as const
/** The compact window's corner: the side the button is on (on the left, beside a docked sidebar: --muley-left). */
const COMPACT_SIDE: Record<LauncherSide, string> = {
  right: 'md:right-4 lg:right-6',
  left: 'md:left-[calc(var(--muley-left)_+_1rem)] lg:left-[calc(var(--muley-left)_+_1.5rem)]',
}

type Drag = { pointer: number; startY: number; startTop: number; lastY: number; lastAt: number; velocity: number; moved: boolean }

const relative = (iso: string) => {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000)
  if (days <= 0) return then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (days === 1) return 'Yesterday'
  if (days < 7) return then.toLocaleDateString([], { weekday: 'long' })
  return then.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

type Props = {
  pathname: string
  search?: string
  firstName: string | null
  /** The side Muley's button is on, and where the page starts beside a docked sidebar. */
  side?: LauncherSide
  pageLeft?: number
  onClose: () => void
}

export default function MuleyPanel({ pathname, search = '', firstName, side = 'right', pageLeft = 0, onClose }: Props) {
  const reduceMotion = useReducedMotion()
  const view = useMuleyStore((s) => s.view)
  const thread = useMuleyStore((s) => s.thread)
  const draft = useMuleyStore((s) => s.draft)
  const conversations = useMuleyStore((s) => s.conversations)
  const config = useMuleyStore((s) => s.config)
  const attachments = useMuleyStore((s) => s.attachments)
  const noticeProblem = useMuleyStore((s) => s.noticeProblem)
  const user = useUserStore((s) => s.user)
  const { attach, removeAttachment, setDraft, send, stop, retry, newConversation, setView, openConversation, deleteConversation, applyAction, undoAction, dismissAction, acceptNotice } = useMuleyStore.getState()
  const writes = config.status === 'ready' && config.writes === true
  const parent = user.role === 'PARENT'
  const tone = muleyTone(user.role)
  // Until the AI notice is accepted, the panel shows it and nothing else.
  const notice = noticeFor(user.role)
  const noticeWaiting = config.status === 'ready' && Boolean(config.notice) && !config.notice?.accepted
  // An image is for the school's own stamp, logo or signature: School Assets' permission.
  const canAttach = writes && (isFullAdmin(user) || can(user, 'school_setup'))

  const page = pageContextFor(pathname, search)
  const streaming = thread.status === 'streaming'
  const scrollRef = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const [announce, setAnnounce] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const wasStreaming = useRef(false)
  const [size, setSize] = useMuleyPanelSize(user.id)
  // Where it stands, for what else sits along the bottom (the Media Library's
  // uploads). On a phone it is a sheet over everything.
  const screen = useScreen()
  useEffect(() => {
    const { setMuley } = useCornerStore.getState()
    const { width, height } = screen
    if (width < 768) return setMuley(null)
    if (size === 'full') return setMuley({ left: width - 420, top: 0, right: width, bottom: height })
    const gap = width >= 1024 ? 24 : 16
    const left = side === 'left' ? pageLeft + gap : width - gap - 380
    setMuley({ left, top: height - gap - Math.min(640, height - (gap === 24 ? 48 : 32)), right: left + 380, bottom: height - gap })
  }, [screen, size, side, pageLeft])
  // The phone sheet: where it stopped, and where its top is while a finger drags it.
  const panelRef = useRef<HTMLElement>(null)
  const [sheet, setSheet] = useState<SheetStop>('tall')
  const [dragTop, setDragTop] = useState<number | null>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)

  const dragStart = (e: React.PointerEvent) => {
    // A drag whose lift fired no click must not swallow the next real press.
    dragged.current = false
    // A second finger while one drags the sheet changes nothing; the first one finishes it.
    if (drag.current?.moved || !onPhone() || (e.pointerType === 'mouse' && e.button !== 0)) return
    const top = panelRef.current?.getBoundingClientRect().top ?? SHEET_GAP
    drag.current = { pointer: e.pointerId, startY: e.clientY, startTop: top, lastY: e.clientY, lastAt: e.timeStamp, velocity: 0, moved: false }
  }
  const dragMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const dy = e.clientY - d.startY
    if (!d.moved) {
      // A tap on a header button stays a tap.
      if (Math.abs(dy) < 6) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      // The keyboard goes down with the sheet.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }
    const elapsed = e.timeStamp - d.lastAt
    if (elapsed > 0) d.velocity = (e.clientY - d.lastY) / elapsed
    d.lastY = e.clientY
    d.lastAt = e.timeStamp
    setDragTop(dragSheetTop(d.startTop + dy, sheetStops(window.innerHeight, SHEET_GAP), window.innerHeight))
  }
  const dragEnd = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    drag.current = null
    if (!d.moved) return
    dragged.current = true
    // Where the finger last was: a cancelled pointer reports no position.
    const top = dragSheetTop(d.startTop + (d.lastY - d.startY), sheetStops(window.innerHeight, SHEET_GAP), window.innerHeight)
    // A finger held still before letting go is not a flick.
    const velocity = e.timeStamp - d.lastAt > 100 ? 0 : d.velocity
    const where = settleSheet(top, velocity, sheetStops(window.innerHeight, SHEET_GAP))
    setDragTop(null)
    if (where === 'close') onClose()
    else setSheet(where)
  }

  // Stay at the newest message unless the person has scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [thread])

  // Screen readers hear one short line when an answer is complete, not every word as it streams.
  useEffect(() => {
    if (wasStreaming.current && !streaming) setAnnounce(thread.error ? 'Muley could not finish.' : 'Muley replied.')
    wasStreaming.current = streaming
  }, [streaming, thread.error])

  const pageContext = { route: page.route, classId: page.classId }
  const submit = (text: string) => {
    pinned.current = true
    void send(text, { pageContext })
  }
  const choose = (block: Extract<Block, { kind: 'choices' }>, option: ChoiceOption) => {
    pinned.current = true
    void send(option.label, { choice: { ref: option.ref }, choicesId: block.id, optionId: option.id, pageContext })
  }
  // A tall phone sheet covers the page a link opens; a short one leaves it in view.
  const followLink = () => {
    if (onPhone() && sheet === 'tall') onClose()
  }
  const act = (actionId: string, step: 'apply' | 'undo' | 'dismiss') => {
    if (step === 'apply') void applyAction(actionId)
    else if (step === 'undo') void undoAction(actionId)
    else void dismissAction(actionId)
  }

  const label = thread.contextLabel || pageLabel(page)
  const empty = thread.messages.length === 0
  const lastAnswerId = [...thread.messages].reverse().find((m) => m.role === 'assistant')?.id ?? null

  // The compact window rises from the corner; the full panel slides in from the edge.
  const away = reduceMotion ? { opacity: 0 } : size === 'compact' ? { opacity: 0, y: 24 } : { opacity: 0, x: 32 }
  const sheetTop = dragTop !== null ? `${dragTop}px` : sheet === 'short' ? '50%' : `${SHEET_GAP}px`

  return (
    <>
      {/* The tall phone sheet dims the page behind it; the short sheet and the wider window do not. */}
      {sheet === 'tall' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[58] bg-slate-900/30 md:hidden print:hidden"
          aria-hidden="true"
        />
      )}
      <motion.aside
        ref={panelRef}
        role="complementary"
        aria-label="Muley"
        initial={away}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, y: 0 }}
        exit={away}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
            e.stopPropagation()
            onClose()
          }
        }}
        style={{ '--muley-top': sheetTop, '--muley-left': `${pageLeft}px` } as React.CSSProperties}
        className={`fixed inset-x-0 bottom-0 top-[var(--muley-top)] z-[59] flex flex-col overflow-hidden rounded-t-2xl border-slate-200 bg-white shadow-2xl ${dragTop === null ? 'transition-[top] duration-200 ease-out' : ''} md:transition-none ${WIDE[size]} ${size === 'compact' ? COMPACT_SIDE[side] : ''} print:hidden`}
      >
        {/* On a phone the top is a handle: drag it down to see the page above, and back up. */}
        <header
          onPointerDown={dragStart}
          onPointerMove={dragMove}
          onPointerUp={dragEnd}
          onPointerCancel={dragEnd}
          onLostPointerCapture={(e) => {
            // Only the header's own capture: a touch hands the pointer to the header from the button under it, and that button's loss bubbles up.
            if (e.target === e.currentTarget) dragEnd(e)
          }}
          onClickCapture={(e) => {
            // The lift at the end of a drag is not a press on the button under the finger.
            if (dragged.current) {
              dragged.current = false
              e.stopPropagation()
              e.preventDefault()
            }
          }}
          className={`relative flex touch-none items-center gap-3 border-b ${tone.header} px-4 py-3 md:touch-auto`}
        >
          <button
            type="button"
            onClick={() => setSheet(sheet === 'tall' ? 'short' : 'tall')}
            aria-label={sheet === 'tall' ? 'Make Muley shorter' : 'Make Muley taller'}
            className="absolute left-1/2 top-0 flex h-4 w-14 -translate-x-1/2 cursor-pointer items-center justify-center md:hidden"
          >
            <span className="h-1 w-9 rounded-full bg-slate-300" />
          </button>
          <MuleyAvatar size={30} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold leading-tight text-slate-900">Muley</h2>
            <p className={`truncate text-xs ${tone.headerText}`}>{label ? `On this page: ${label}` : 'Your SchoolMule assistant'}</p>
          </div>
          {noticeWaiting ? null : view === 'chat' ? (
            <>
              <button type="button" data-tour="muley.history" onClick={() => setView('history')} aria-label="Earlier conversations" title="Earlier conversations" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800">
                <ClockIcon className="h-5 w-5" />
              </button>
              <button type="button" onClick={newConversation} disabled={empty && !thread.conversationId} aria-label="New conversation" title="New conversation" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 disabled:opacity-40">
                <PencilSquareIcon className="h-5 w-5" />
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setView('chat')} aria-label="Back to the conversation" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800">
              <ArrowLeftIcon className="h-5 w-5" />
            </button>
          )}
          {/* A phone has one size: the sheet. */}
          <button
            type="button"
            data-tour="muley.size"
            onClick={() => setSize(size === 'compact' ? 'full' : 'compact')}
            aria-label={size === 'compact' ? 'Make Muley bigger' : 'Make Muley smaller'}
            title={size === 'compact' ? 'Make Muley bigger' : 'Make Muley smaller'}
            className="hidden cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 md:inline-flex"
          >
            {size === 'compact' ? <ArrowsPointingOutIcon className="h-5 w-5" /> : <ArrowsPointingInIcon className="h-5 w-5" />}
          </button>
          <button type="button" onClick={onClose} aria-label="Close Muley" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </header>

        {noticeWaiting ? (
          <div className="flex-1 overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] py-4">
            <MuleyNotice notice={notice} problem={noticeProblem} tone={tone} onContinue={() => acceptNotice(notice.version)} onNotNow={onClose} />
          </div>
        ) : view === 'history' ? (
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <h3 className="px-1 pb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Earlier conversations</h3>
            {conversations === null ? (
              <p className="px-1 text-sm text-slate-500">Loading…</p>
            ) : conversations.length === 0 ? (
              <p className="px-1 text-sm text-slate-500">No conversations yet.</p>
            ) : (
              <ul className="space-y-1">
                {conversations.map((c) => (
                  <li key={c.id} className="group flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-slate-50">
                    <button type="button" onClick={() => void openConversation(c.id)} className="min-w-0 flex-1 cursor-pointer text-left">
                      <span className="block truncate text-sm font-medium text-slate-900">{c.title || 'Untitled conversation'}</span>
                      <span className="block text-xs text-slate-500">{relative(c.lastMessageAt)}</span>
                    </button>
                    {confirmDelete === c.id ? (
                      <span className="flex items-center gap-1">
                        <button type="button" onClick={() => { setConfirmDelete(null); void deleteConversation(c.id) }} className="cursor-pointer rounded-md bg-rose-600 px-2 py-1 text-xs font-medium text-white hover:bg-rose-700">Delete</button>
                        <button type="button" onClick={() => setConfirmDelete(null)} className="cursor-pointer rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100">Keep</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setConfirmDelete(c.id)} aria-label={`Delete "${c.title || 'Untitled conversation'}"`} className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-white hover:text-rose-600">
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div
            ref={scrollRef}
            onScroll={(e) => {
              const el = e.currentTarget
              pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
            }}
            className="flex-1 overflow-y-auto px-4 py-4"
          >
            {empty ? (
              <div className="flex flex-col items-center pt-6 text-center">
                <MuleyAvatar size={88} framed={false} />
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">{firstName ? `Hi ${firstName}, I'm Muley` : "Hi, I'm Muley"}</h3>
                <p className="mt-1 max-w-[30ch] text-sm leading-relaxed text-slate-600">
                  {parent
                    ? 'I can tell you how your children are doing, what is due, what is coming up at school, and where anything is in the parent portal.'
                    : writes
                    ? 'I can look up your classes, marks and attendance, tell you how a class or a student is doing, get attendance and marks ready for you to check and save, and show you where anything is in SchoolMule.'
                    : 'I can look up your classes, marks and attendance, tell you how a class or a student is doing, and show you where anything is in SchoolMule.'}
                </p>
                <div data-tour="muley.starters" className="mt-5 flex w-full flex-col gap-2">
                  {startersFor(page, writes, user.role).map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => submit(starter)}
                      className={`cursor-pointer rounded-xl border bg-white px-3 py-2 text-left text-sm ${tone.starter}`}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {thread.messages.map((message) => (
                  <div key={message.id} data-tour={message.id === lastAnswerId ? 'muley.answer' : undefined}>
                    <MuleyMessage
                      message={message}
                      onChoose={choose}
                      onNavigate={followLink}
                      streaming={streaming}
                      actions={thread.actions || {}}
                      onAction={act}
                      onAsk={submit}
                      tone={tone}
                    />
                  </div>
                ))}
                {thread.error && (
                  <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                    <p>{thread.error.message}</p>
                    {thread.error.retryable && (
                      <button type="button" onClick={() => void retry()} className="mt-1.5 cursor-pointer font-medium text-amber-800 underline underline-offset-2 hover:text-amber-950">
                        Try again
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* The history list is for picking a conversation, or starting one: the message box comes back with it. */}
        {view === 'history' && !noticeWaiting && (
          <div className="border-t border-slate-100 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <button
              type="button"
              onClick={newConversation}
              className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm ${tone.send}`}
            >
              <PencilSquareIcon className="h-5 w-5" />
              Start a new conversation
            </button>
          </div>
        )}
        {view === 'chat' && !noticeWaiting && (
          // Typing on a phone brings a short sheet back up: the keyboard would leave no room for the answer.
          <div onFocusCapture={(e) => { if (e.target instanceof HTMLTextAreaElement) setSheet('tall') }} className="border-t border-slate-100 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <MuleyComposer
              value={draft}
              onChange={setDraft}
              onSend={() => submit(draft)}
              onStop={stop}
              streaming={streaming}
              maxLength={config.status === 'ready' && config.maxMessageLength ? config.maxMessageLength : 4000}
              autoFocus
              attachments={attachments}
              canAttach={canAttach}
              onAttach={(file) => void attach(file, { name: file.name, previewUrl: URL.createObjectURL(file) })}
              onRemoveAttachment={removeAttachment}
              tone={tone}
              voice
            />
            <p data-tour="muley.footer" className="mt-2 text-center text-[11px] text-slate-400">
              {parent
                ? 'Muley sees only what the school shares with you, and can\u2019t change anything.'
                : writes ? 'Muley works with your access, and saves nothing until you press Save.' : 'Muley reads with your access. It can\u2019t change anything yet.'}
            </p>
          </div>
        )}
        <div className="sr-only" aria-live="polite">{announce}</div>
      </motion.aside>
    </>
  )
}

export function MuleyPresence({ open, children }: { open: boolean; children: React.ReactNode }) {
  return <AnimatePresence>{open ? children : null}</AnimatePresence>
}
