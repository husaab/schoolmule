'use client'
// Observe → Muley → Conversations: every school's Muley conversations for the
// platform owner, newest first, filtered by school, by who had them and by
// person (name or email). One opens as the person saw it, read only; the
// server notes each opening on that school's audit log.

import { useEffect, useMemo, useState } from 'react'
import { ChatBubbleLeftRightIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import Panel from './Panel'
import StateBlock from './StateBlock'
import { RolePill, SchoolPill } from './pills'
import { fmtDateTime, fmtNum, timeAgo } from './format'
import Modal from '@/components/shared/modal'
import { ModalBody, ModalHeader } from '@/components/shared/modalKit'
import MuleyMessage from '@/components/muley/MuleyMessage'
import { muleyTone } from '@/components/muley/tone'
import { muleyReducer } from '@/lib/muley/reducer'
import { EMPTY_THREAD } from '@/lib/muley/types'
import { getAnyMuleyChat, listAllMuleyChats, type MuleyChat, type MuleyChatSummary } from '@/services/muleyService'

const VIEWS = [
  { value: '', label: 'Everyone' },
  { value: 'TEACHER', label: 'Teachers' },
  { value: 'ADMIN', label: 'Admins' },
  { value: 'PARENT', label: 'Parents' },
]
const VIEW_NAME: Record<string, string> = { ADMIN: 'Admin', TEACHER: 'Teacher', PARENT: 'Parent' }

const problem = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const noop = () => {}

const control =
  'rounded-lg border border-white/[0.08] bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400'

type Page = { key: string; rows: MuleyChatSummary[]; next: string | null }

export default function MuleyChats({ schools }: { schools: { school: string; name: string }[] }) {
  const [school, setSchool] = useState('')
  const [view, setView] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<Page | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const [moreBusy, setMoreBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  // A search waits for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const key = JSON.stringify([school, view, q, attempt])
  useEffect(() => {
    let live = true
    listAllMuleyChats({ school, view, q }).then(
      (res) => live && setPage({ key, rows: res.conversations, next: res.next }),
      (err) => live && setFailure({ key, message: problem(err, "The conversations couldn't be loaded") }),
    )
    return () => {
      live = false
    }
  }, [key, school, view, q])

  const current = page?.key === key ? page : null
  const failed = failure?.key === key ? failure.message : null

  const loadMore = async () => {
    if (!current?.next) return
    setMoreBusy(true)
    try {
      const res = await listAllMuleyChats({ school, view, q, before: current.next })
      setPage((p) => (p && p.key === key ? { key, rows: [...p.rows, ...res.conversations], next: res.next } : p))
    } catch (err) {
      setFailure({ key: `${key}:more`, message: problem(err, "More conversations couldn't be loaded") })
    } finally {
      setMoreBusy(false)
    }
  }

  return (
    <Panel
      title="Conversations"
      subtitle="Every school's, newest first · opening one is noted on that school's audit log"
      padded={false}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Search by name or email</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email" className={`${control} w-44 pl-7`} />
          </label>
          <select aria-label="School" value={school} onChange={(e) => setSchool(e.target.value)} className={`${control} cursor-pointer`}>
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.school} value={s.school}>{s.name}</option>
            ))}
          </select>
          <select aria-label="Who" value={view} onChange={(e) => setView(e.target.value)} className={`${control} cursor-pointer`}>
            {VIEWS.map((v) => (
              <option key={v.value} value={v.value}>{v.label}</option>
            ))}
          </select>
        </div>
      }
    >
      {failed && !current ? (
        <StateBlock kind="error" message={failed} onRetry={() => setAttempt((a) => a + 1)} />
      ) : !current ? (
        <StateBlock kind="loading" />
      ) : current.rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">{school || view || q ? 'No conversations match.' : 'No one has talked to Muley yet.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-sm">
            <thead>
              <tr className="border-y border-white/[0.06] text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-5 py-2 font-semibold">Person</th>
                <th scope="col" className="px-3 py-2 font-semibold">Conversation</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Questions</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Saved</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Tokens</th>
                <th scope="col" className="px-5 py-2 text-right font-semibold">Last message</th>
              </tr>
            </thead>
            <tbody>
              {current.rows.map((c) => (
                <tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03]">
                  <td className="px-5 py-3 align-top">
                    <div className="font-medium text-slate-100">{c.person.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <RolePill role={c.view} />
                      <SchoolPill school={c.school} />
                      {c.person.email && <span className="truncate">{c.person.email}</span>}
                    </div>
                  </td>
                  <td className="max-w-[340px] px-3 py-3 align-top">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenId(c.id)
                      }}
                      className="block w-full cursor-pointer truncate text-left text-slate-200 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      {c.title || 'Untitled conversation'}
                    </button>
                    <div className="mt-0.5 text-xs text-slate-500">started {fmtDateTime(c.createdAt)}</div>
                  </td>
                  <td className="px-3 py-3 text-right align-top tabular-nums text-slate-300">{c.questions}</td>
                  <td className="px-3 py-3 text-right align-top tabular-nums text-slate-300">{c.changesSaved}</td>
                  <td className="px-3 py-3 text-right align-top tabular-nums text-slate-400">{fmtNum(c.tokens)}</td>
                  <td className="px-5 py-3 text-right align-top text-xs text-slate-400" title={fmtDateTime(c.lastMessageAt)}>{timeAgo(c.lastMessageAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(current.next || failure?.key === `${key}:more`) && (
            <div className="flex items-center justify-center gap-3 border-t border-white/[0.04] px-5 py-3">
              {failure?.key === `${key}:more` && <span className="text-xs text-amber-300">{failure.message}</span>}
              {current.next && (
                <button type="button" onClick={() => void loadMore()} disabled={moreBusy} className="cursor-pointer rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.05] disabled:cursor-wait disabled:opacity-60">
                  {moreBusy ? 'Loading…' : 'Show more'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <ChatModal id={openId} onClose={() => setOpenId(null)} />
    </Panel>
  )
}

function ChatModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [loaded, setLoaded] = useState<{ id: string; chat: MuleyChat | null; error: string | null } | null>(null)

  useEffect(() => {
    if (!id) return
    let live = true
    getAnyMuleyChat(id).then(
      (chat) => live && setLoaded({ id, chat, error: null }),
      (err) => live && setLoaded({ id, chat: null, error: problem(err, "That conversation couldn't be loaded") }),
    )
    return () => {
      live = false
    }
  }, [id])

  const current = loaded && loaded.id === id ? loaded : null
  const chat = current?.chat ?? null
  // The same messages the panel draws, built the way the panel builds them.
  const thread = useMemo(
    () => (chat ? muleyReducer(EMPTY_THREAD, { t: 'local:loaded', conversationId: chat.id, messages: chat.messages, actions: chat.actions }) : null),
    [chat],
  )
  const tone = muleyTone(chat?.view === 'PARENT' ? 'PARENT' : 'TEACHER')

  return (
    <Modal
      isOpen={id != null}
      onClose={onClose}
      closeOnEscape
      fullScreenOnMobile
      ariaLabel="Muley conversation"
      style="w-full max-w-2xl h-full sm:h-auto"
      maxHeightClass="max-h-full sm:max-h-[88vh]"
    >
      {chat && thread ? (
        <>
          <ModalHeader
            title={chat.title || 'Untitled conversation'}
            subtitle={`${chat.person.name} · ${VIEW_NAME[chat.view] ?? chat.view} · ${chat.schoolName}`}
            icon={ChatBubbleLeftRightIcon}
          />
          <ModalBody>
            <p className="text-xs text-slate-500">
              Started {fmtDateTime(chat.createdAt)} · last message {fmtDateTime(chat.lastMessageAt)}
              {chat.person.email ? ` · ${chat.person.email}` : ''}. Read only, as they saw it.
            </p>
            {thread.messages.length === 0 ? (
              <p className="text-sm text-slate-500">This conversation has no messages.</p>
            ) : (
              <div className="space-y-4">
                {thread.messages.map((message) => (
                  <MuleyMessage
                    key={message.id}
                    message={message}
                    readOnly
                    streaming={false}
                    actions={thread.actions}
                    tone={tone}
                    onChoose={noop}
                    onNavigate={noop}
                    onAction={noop}
                    onAsk={noop}
                  />
                ))}
              </div>
            )}
          </ModalBody>
        </>
      ) : current?.error ? (
        <div className="px-6 py-8">
          <p role="alert" className="text-sm text-slate-700">{current.error}</p>
        </div>
      ) : (
        <div className="px-6 py-8 text-sm text-slate-500">Loading the conversation…</div>
      )}
    </Modal>
  )
}
