// Sharing: who has access to what is selected, giving access, changing it and
// taking it away, and who a copied link works for. Every change is saved as it
// is made; only new people wait for the Share button.
'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { CheckIcon, LinkIcon, MagnifyingGlassIcon, ShieldCheckIcon, UserGroupIcon, UserPlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Avatar from '@/components/avatar/Avatar'
import Modal from '@/components/shared/modal'
import { Button, inputClass, ModalBody, ModalFooter, ModalHeader, selectClass, textareaClass } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import { ADMINS_SEE, LEVELS, levelLabel } from '@/lib/media/words'
import { changeMediaAccess, getMediaSharing, listMediaStaff, setMediaLink, shareMedia } from '@/services/mediaLibraryService'
import type { MediaAccess, MediaLevel, MediaSharing, MediaStaff, MediaTarget } from '@/services/types/mediaLibrary'

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That didn’t work. Try again.')
const EVERYONE = '*'
const SHOWN = 6
const REMOVE = 'remove'

const Face = ({ name, photoUrl, everyone = false, size = 36 }: { name: string; photoUrl: string | null; everyone?: boolean; size?: number }) => (everyone
  ? <span className="flex shrink-0 items-center justify-center rounded-full bg-cyan-100 text-cyan-800" style={{ width: size, height: size }}><UserGroupIcon className="h-1/2 w-1/2" aria-hidden="true" /></span>
  : <Avatar name={name} photoUrl={photoUrl} size={size} />)

export default function ShareDialog({ target, what, onCopy, onChanged, onClose }: {
  target: MediaTarget
  /** "12 photos" */
  what: string
  /** Copies the link to the one thing being shared; null for several. */
  onCopy: (() => Promise<boolean>) | null
  /** Access changed: the page's badges are out of date. */
  onChanged: () => void
  onClose: () => void
}) {
  const id = useId()
  const [seen, setSeen] = useState<MediaSharing | null>(null)
  const [staff, setStaff] = useState<MediaStaff[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [level, setLevel] = useState<MediaLevel>('view')
  const [message, setMessage] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [now, people] = await Promise.all([getMediaSharing(target), listMediaStaff()])
      setSeen(now)
      setStaff(people)
    } catch (err) {
      setError(messageOf(err))
    }
  }, [target])
  useEffect(() => { void load() }, [load])

  const run = async (key: string, work: () => Promise<{ window: MediaSharing }>, said?: string) => {
    setBusy(key)
    setError(null)
    setNote(null)
    try {
      setSeen((await work()).window)
      if (said) setNote(said)
      onChanged()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    } finally {
      setBusy(null)
    }
  }

  const find = search.trim().toLowerCase()
  const found = useMemo(() => {
    const left = (staff ?? []).filter((p) => !chosen.includes(p.userId))
    return find ? left.filter((p) => p.name.toLowerCase().includes(find)) : left
  }, [staff, chosen, find])
  const everyoneFits = !chosen.includes(EVERYONE) && (!find || 'all staff'.includes(find) || 'everyone'.includes(find))
  const pick = (who: string) => { setChosen((c) => [...c, who]); setSearch(''); setNote(null) }
  const nameOf = (who: string) => (who === EVERYONE ? 'All staff' : staff?.find((p) => p.userId === who)?.name ?? '')

  const share = async () => {
    const done = await run('share', () => shareMedia(target, { userIds: chosen.filter((c) => c !== EVERYONE), everyone: chosen.includes(EVERYONE), level, message: message.trim() }),
      `Shared with ${chosen.length === 1 ? (chosen[0] === EVERYONE ? 'all staff' : nameOf(chosen[0])) : `${chosen.length} people`}.`)
    if (done) { setChosen([]); setMessage('') }
  }
  const onlyFiles = seen?.folders === 0
  const levels = onlyFiles ? LEVELS.filter((l) => l.value !== 'add') : LEVELS
  const title = seen?.name ? `Share “${seen.name}”` : `Share ${what}`

  const line = (p: MediaAccess, i: number) => {
    const name = p.name ?? 'Former staff member'
    const from = p.owner ? `made ${p.from?.name ? `the folder ${p.from.name}` : 'a folder above'}`
      : p.from ? (p.from.name ? `from the folder ${p.from.name}` : 'from a folder above')
      : p.via === 'link' ? 'opened the link'
      : seen!.count > 1 && p.count < seen!.count ? `${p.count} of ${seen!.count}` : null
    const key = `${p.userId}|${p.via}|${p.from?.folderId}|${i}`
    const on: MediaTarget = p.from?.folderId ? { itemIds: [], folderIds: [p.from.folderId] } : target
    return (
      <li key={key} className="flex min-h-12 items-center gap-3 py-1.5">
        <Face name={name} photoUrl={p.photoUrl} everyone={p.userId === null} />
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{name}</span>{from && <span className="block truncate text-xs text-slate-500">{from}</span>}</span>
        {!p.canChange ? <span className="shrink-0 pr-2 text-sm text-slate-500">{p.owner ? 'Owner' : p.level === 'mixed' ? 'Mixed' : levelLabel(p.level)}</span> : (
          <select
            aria-label={`What ${name} can do`} value={p.level} disabled={busy !== null} className={`${selectClass} !w-auto shrink-0 !py-1.5`}
            onChange={(e) => {
              const to = e.target.value
              const work = async () => {
                const after = await changeMediaAccess(on, p.userId, to === REMOVE ? null : (to as MediaLevel))
                // Changed on the folder above: this window is about what is in it.
                return p.from ? { window: await getMediaSharing(target) } : after
              }
              void run(key, work, to === REMOVE ? `${name} no longer has access${p.from?.name ? ` to the folder ${p.from.name}` : ''}.` : undefined)
            }}
          >
            {p.level === 'mixed' && <option value="mixed" disabled>Mixed</option>}
            {p.via === 'link' ? <option value="view">Can view</option> : LEVELS.filter((l) => l.value !== 'add' || !onlyFiles || p.from).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            <option value={REMOVE}>Remove access</option>
          </select>
        )}
      </li>
    )
  }

  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style="w-full max-w-lg">
      <ModalHeader title={title} subtitle={seen && seen.left > 0 ? `${seen.left} of these aren’t yours to share, so they stay as they are.` : undefined} icon={UserPlusIcon} />
      <ModalBody className="!space-y-5">
        {!seen || !staff ? (
          error ? <div className="space-y-3 py-6 text-center"><p role="alert" className="text-sm text-rose-700">{error}</p><Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button></div>
            : <div className="flex justify-center py-12"><Spinner size="lg" /></div>
        ) : (
          <>
            <section aria-label="Add people" className="space-y-3">
              {chosen.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Chosen">
                  {chosen.map((who) => (
                    <li key={who} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-cyan-50 py-0.5 pl-1 text-sm text-cyan-900 ring-1 ring-cyan-200">
                      <Face name={nameOf(who)} photoUrl={staff.find((p) => p.userId === who)?.photoUrl ?? null} everyone={who === EVERYONE} size={24} />
                      <span className="truncate">{nameOf(who)}</span>
                      <button type="button" aria-label={`Take ${nameOf(who)} off`} onClick={() => setChosen((c) => c.filter((x) => x !== who))} className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-cyan-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"><XMarkIcon className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id={`${id}q`} type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Add staff by name" aria-label="Add staff by name" className={`${inputClass} pl-9`}
                  onKeyDown={(e) => { if (e.key === 'Enter' && find) { e.preventDefault(); if (everyoneFits && found.length === 0) pick(EVERYONE); else if (found[0]) pick(found[0].userId) } }} />
              </div>
              {(find || chosen.length === 0) && (
                <ul aria-label="Staff" className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 p-1">
                  {everyoneFits && (
                    <li><button type="button" onClick={() => pick(EVERYONE)} className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1 text-left text-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                      <Face name="All staff" photoUrl={null} everyone size={32} /><span><span className="block font-medium text-slate-900">All staff</span><span className="block text-xs text-slate-500">People who join later too</span></span>
                    </button></li>
                  )}
                  {found.slice(0, find ? 30 : SHOWN).map((p) => (
                    <li key={p.userId}><button type="button" onClick={() => pick(p.userId)} className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1 text-left text-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                      <Face name={p.name} photoUrl={p.photoUrl} size={32} /><span className="min-w-0"><span className="block truncate text-slate-800">{p.name}</span>{p.manages && <span className="block text-xs text-slate-500">Sees everything already</span>}</span>
                    </button></li>
                  ))}
                  {!find && found.length > SHOWN && <li className="px-2 py-1.5 text-xs text-slate-500">Type a name to find {found.length - SHOWN} more.</li>}
                  {found.length === 0 && !everyoneFits && <li className="px-2 py-4 text-center text-sm text-slate-500">No staff member has that name.</li>}
                </ul>
              )}
              {chosen.length > 0 && (
                <>
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-medium text-slate-700">They can</legend>
                    <div className="space-y-1.5">
                      {levels.map((l) => (
                        <label key={l.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 ${level === l.value ? 'border-cyan-600 bg-cyan-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                          <input type="radio" name={`${id}level`} checked={level === l.value} onChange={() => setLevel(l.value)} className="mt-1 accent-cyan-600" />
                          <span className="text-sm"><span className="block font-medium text-slate-900">{l.label}</span><span className="block text-xs text-slate-600">{onlyFiles && l.value === 'edit' ? 'Also rename, caption, pin and delete' : l.means}</span></span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <textarea rows={2} value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} placeholder="Message (optional)" aria-label="Message" className={textareaClass} />
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">They get one email and a notification on their phone.</p>
                    <Button type="button" loading={busy === 'share'} disabled={busy !== null} onClick={() => void share()}>Share</Button>
                  </div>
                </>
              )}
            </section>

            <div aria-live="polite">
              {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
              {note && <p className="flex items-center gap-1.5 text-sm text-emerald-800"><CheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{note}</p>}
            </div>

            <section aria-label="Who has access">
              <h3 className="text-sm font-semibold text-slate-900">Who has access</h3>
              <ul className="mt-1 divide-y divide-slate-100">
                {seen.owner && (
                  <li className="flex min-h-12 items-center gap-3 py-1.5">
                    <Face name={seen.owner.name} photoUrl={seen.owner.photoUrl} /><span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{seen.owner.name}</span><span className="pr-2 text-sm text-slate-500">Owner</span>
                  </li>
                )}
                {seen.people.map(line)}
                <li className="flex min-h-12 items-center gap-3 py-1.5 text-sm text-slate-600">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100"><ShieldCheckIcon className="h-4 w-4" aria-hidden="true" /></span>{ADMINS_SEE}
                </li>
              </ul>
            </section>

            <section aria-label="Link">
              <h3 className="text-sm font-semibold text-slate-900">Link</h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select aria-label="Who the link works for" value={seen.link} disabled={busy !== null} onChange={(e) => void run('link', () => setMediaLink(target, e.target.value === 'staff'))} className={`${selectClass} !w-auto min-w-0 flex-1`}>
                  {seen.link === 'mixed' && <option value="mixed" disabled>Mixed</option>}
                  <option value="people">Only people added</option>
                  <option value="staff">Any staff member with the link</option>
                </select>
                {onCopy && <Button type="button" variant="secondary" onClick={() => void onCopy().then(setCopied)}><LinkIcon className="h-4 w-4" />{copied ? 'Copied' : 'Copy link'}</Button>}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {seen.link === 'staff' ? 'Any staff member at your school who opens the link can view it, and keeps it in Shared with me.' : 'For anyone else the link says they don’t have access.'} Links never work for parents, students or other schools.
              </p>
            </section>
          </>
        )}
      </ModalBody>
      <ModalFooter><Button type="button" variant="secondary" onClick={onClose}>Done</Button></ModalFooter>
    </Modal>
  )
}
