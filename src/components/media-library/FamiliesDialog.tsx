// src/components/media-library/FamiliesDialog.tsx
// Share with families: a folder as a photo album in the parent portal. Not the
// staff Share window, on purpose. First who it is for and what it says, then
// the album as a parent will see it with how many families, and only then
// Share. Once shared, the same window reviews what was added since, hides,
// changes, tells families and stops.
'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowLeftIcon, BellAlertIcon, CheckIcon, EyeSlashIcon, HeartIcon, NoSymbolIcon, PencilSquareIcon, PhotoIcon } from '@heroicons/react/24/outline'
import { AlbumGrid, AlbumHead } from '@/components/albums/AlbumView'
import { useMediaViewer } from '@/components/media/useMediaViewer'
import Modal from '@/components/shared/modal'
import { Button, Field, inputClass, ModalBody, ModalFooter, ModalHeader, textareaClass } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import { albumDay, audienceReady, cannotLine, familiesCount, includedLines, MESSAGE_MAX, PERMISSION_LINE, STATE_NAMES, things, TITLE_MAX } from '@/lib/media/albums'
import { countAlbumFamilies, getAlbumAudience, lookAtAlbum, reviewAlbum, shareAlbum, stopAlbum, tellAlbumFamilies, updateAlbum } from '@/services/mediaAlbumsService'
import { getMediaLink } from '@/services/mediaLibraryService'
import type { AlbumAudience, AlbumAudienceOptions, AlbumFamilies, AlbumItem, AlbumLook, AlbumScope, AlbumState, AlbumText } from '@/services/types/mediaLibrary'
import { useAlbumItems } from './useAlbumItems'

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That didn’t work. Try again.')

interface Draft extends AlbumText, AlbumAudience { withSubfolders: boolean }
type Step = 'details' | 'preview' | 'manage' | 'edit' | 'stop'

const draftOf = (look: AlbumLook): Draft => ({
  title: look.album?.title ?? look.name, message: look.album?.message ?? '', coverItemId: look.album?.coverItemId ?? null,
  scope: look.album?.scope ?? 'class', grades: look.album?.grades ?? [], classIds: look.album?.classIds ?? [], withSubfolders: look.withSubfolders,
})
const SCOPES: { value: AlbumScope; label: string }[] = [{ value: 'class', label: 'Classes' }, { value: 'grade', label: 'Grades' }, { value: 'school', label: 'Whole school' }]

/** How many families an audience comes to, asked a moment after it was chosen. */
function useFamilies(audience: AlbumAudience): AlbumFamilies | null {
  const key = audienceReady(audience) ? JSON.stringify({ scope: audience.scope, grades: audience.scope === 'grade' ? audience.grades : [], classIds: audience.scope === 'class' ? audience.classIds : [] }) : null
  const [answer, setAnswer] = useState<{ key: string; families: AlbumFamilies } | null>(null)
  useEffect(() => {
    if (!key) return
    const timer = setTimeout(() => { countAlbumFamilies(JSON.parse(key) as AlbumAudience).then((families) => setAnswer({ key, families }), () => {}) }, 250)
    return () => clearTimeout(timer)
  }, [key])
  return answer?.key === key ? answer.families : null
}

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" role="checkbox" aria-checked={on} onClick={onClick}
    className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${on ? 'border-cyan-600 bg-cyan-50 font-medium text-cyan-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
    {on && <CheckIcon className="h-4 w-4" aria-hidden="true" />}{children}
  </button>
)
const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

/** Who it is for, what is in it, and what it says. */
function Details({ look, draft, set, options, families }: { look: AlbumLook; draft: Draft; set: (patch: Partial<Draft>) => void; options: AlbumAudienceOptions; families: AlbumFamilies | null }) {
  const id = useId()
  const cannot = families && cannotLine(families)
  const [find, setFind] = useState('')
  const word = find.trim().toLowerCase()
  // What is chosen stays in sight whatever is typed.
  const first = new Set(look.album?.classIds)
  const classes = [...options.classes.filter((c) => first.has(c.classId)), ...options.classes.filter((c) => !first.has(c.classId))].filter((c) => !word || draft.classIds.includes(c.classId) || c.label.toLowerCase().includes(word))
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700">Who can see it</legend>
        <div role="radiogroup" aria-label="Who can see it" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {SCOPES.map((s) => (
            <button key={s.value} type="button" role="radio" aria-checked={draft.scope === s.value} onClick={() => set({ scope: s.value })}
              className={`min-h-10 cursor-pointer rounded-lg px-4 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${draft.scope === s.value ? 'bg-white font-semibold text-cyan-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{s.label}</button>
          ))}
        </div>
        {draft.scope === 'class' && options.classes.length > 12 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a class" aria-label="Find a class" className={`${inputClass} mt-3`} />}
        {draft.scope !== 'school' && (
          <div role="group" aria-label={draft.scope === 'grade' ? 'Grades' : 'Classes'} className="mt-3 flex max-h-44 flex-wrap gap-2 overflow-y-auto p-0.5">
            {draft.scope === 'grade'
              ? options.grades.map((g) => <Chip key={g.grade} on={draft.grades.includes(g.grade)} onClick={() => set({ grades: flip(draft.grades, g.grade) })}>{/^\d/.test(g.grade) ? `Grade ${g.grade}` : g.grade}</Chip>)
              : classes.map((c) => <Chip key={c.classId} on={draft.classIds.includes(c.classId)} onClick={() => set({ classIds: flip(draft.classIds, c.classId) })}>{c.label}</Chip>)}
            {(draft.scope === 'grade' ? options.grades : options.classes).length === 0 && <p className="text-sm text-slate-500">There are none this year yet.</p>}
          </div>
        )}
        <p aria-live="polite" className="mt-2 min-h-5 text-sm text-slate-600">
          {!audienceReady(draft) ? `Choose one or more ${draft.scope === 'grade' ? 'grades' : 'classes'}.` : families ? `${familiesCount(families.families)}.${cannot ? ` ${cannot}` : ''}` : 'Counting families…'}
        </p>
      </fieldset>

      <Field label="Album title" htmlFor={`${id}t`} hint="Families see this title, never the folder’s name.">
        <input id={`${id}t`} value={draft.title} maxLength={TITLE_MAX} onChange={(e) => set({ title: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Message (optional)" htmlFor={`${id}m`}>
        <textarea id={`${id}m`} rows={3} value={draft.message} maxLength={MESSAGE_MAX} onChange={(e) => set({ message: e.target.value })} className={textareaClass} />
      </Field>

      <section aria-label="What is in it">
        <h3 className="text-sm font-medium text-slate-700">What is in it</h3>
        {includedLines(look, draft.withSubfolders).map((l) => <p key={l} className="mt-1 text-sm text-slate-600">{l}</p>)}
        {look.inside > 0 && (
          <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
            <input type="checkbox" checked={draft.withSubfolders} onChange={(e) => set({ withSubfolders: e.target.checked })} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
            <span className="text-sm text-slate-800">Include the folders inside it too: {things(look.inside)}</span>
          </label>
        )}
      </section>
    </>
  )
}

const TileButton = ({ onClick, children, label }: { onClick: () => void; children: ReactNode; label: string }) => (
  <button type="button" onClick={onClick} aria-label={label} className="min-h-9 min-w-0 flex-1 cursor-pointer truncate rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">{children}</button>
)

/** The pictures, each opening in the viewer, with what may be done about each under it. */
function Pictures({ list, title, under, faded, none }: { list: ReturnType<typeof useAlbumItems>; title: string; under: (item: AlbumItem) => ReactNode; faded?: (item: AlbumItem) => boolean; none: string }) {
  const { open, viewer } = useMediaViewer()
  const files = list.items.map((i) => ({
    id: i.itemId, name: title, mimeType: 'image/jpeg', kind: i.kind === 'video' ? ('video' as const) : undefined, poster: i.kind === 'video' ? i.thumbUrl : undefined,
    fileName: 'photo.jpg', resolve: () => getMediaLink(i.itemId, 'view'), caption: i.caption,
  }))
  return (
    <>
      {list.items.length > 0 && <AlbumGrid items={list.items.map((i) => ({ ...i, kind: i.kind as 'photo' | 'video', durationMs: i.video?.durationMs ?? null }))} onOpen={(itemId) => open(files, itemId)} under={under} faded={faded} />}
      {list.loading && <div className="flex justify-center py-8"><Spinner size="lg" /></div>}
      {list.error && <div className="space-y-2 py-4 text-center"><p role="alert" className="text-sm text-rose-700">{list.error}</p><Button type="button" variant="secondary" onClick={list.items.length ? list.more : list.reload}>Try again</Button></div>}
      {!list.loading && !list.error && list.items.length === 0 && <p className="py-8 text-center text-sm text-slate-500">{none}</p>}
      {!list.loading && !list.error && list.next && <div className="pt-3 text-center"><Button type="button" variant="secondary" onClick={list.more}>Show more</Button></div>}
      {viewer}
    </>
  )
}

export default function FamiliesDialog({ folder, onChanged, onClose }: { folder: { folderId: string; name: string }; /** What families see changed: the page's badges are out of date. */ onChanged: () => void; onClose: () => void }) {
  const { folderId } = folder
  const [look, setLook] = useState<AlbumLook | null>(null)
  const [options, setOptions] = useState<AlbumAudienceOptions | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [step, setStep] = useState<Step>('details')
  const [tab, setTab] = useState<AlbumState>('waiting')
  const [tell, setTell] = useState(true)
  /** What was changed in the preview: left out, or brought back. */
  const [picked, setPicked] = useState<ReadonlyMap<string, { out: boolean; kind: string }>>(new Map())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [now, who] = await Promise.all([lookAtAlbum(folderId), getAlbumAudience()])
      setLook(now)
      setOptions(who)
      setDraft(draftOf(now))
      if (now.album?.shared) { setStep('manage'); setTab(now.counts.waiting ? 'waiting' : 'shown') }
    } catch (err) {
      setError(messageOf(err))
    }
  }, [folderId])
  useEffect(() => { void load() }, [load])

  const shared = look?.album?.shared ? look.album : null
  const families = useFamilies(draft ?? { scope: 'class', grades: [], classIds: [] })
  const list = useAlbumItems(folderId, step === 'manage' ? tab : undefined, step === 'manage' ? undefined : draft?.withSubfolders)
  const set = (patch: Partial<Draft>) => { setDraft((d) => d && { ...d, ...patch }); setNote(null) }

  // Copies for families are being made, or they are about to be told: asked about until it is done.
  const waiting = Boolean(shared && (shared.telling || look!.preparing > 0))
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => { if (!document.hidden) lookAtAlbum(folderId).then((now) => setLook((l) => l && { ...l, preparing: now.preparing, album: now.album }), () => {}) }, 8000)
    return () => clearInterval(timer)
  }, [waiting, folderId])

  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { body.current?.scrollIntoView({ block: 'start' }) }, [step])

  const run = async (key: string, work: () => Promise<AlbumLook>, said?: (after: AlbumLook) => string): Promise<AlbumLook | null> => {
    setBusy(key)
    setError(null)
    setNote(null)
    try {
      const after = await work()
      setLook(after)
      if (said) setNote(said(after))
      onChanged()
      return after
    } catch (err) {
      setError(messageOf(err))
      return null
    } finally {
      setBusy(null)
    }
  }

  const preview = async () => {
    // Counted again, so what is shared is what is looked at now.
    setBusy('preview')
    setError(null)
    try {
      const now = await lookAtAlbum(folderId, draft!.withSubfolders)
      setLook(now)
      setPicked(new Map())
      list.reload()
      setStep('preview')
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(null)
    }
  }
  const share = async () => {
    const ids = (out: boolean) => [...picked].filter(([, p]) => p.out === out).map(([id]) => id)
    const after = await run('share', () => shareAlbum(folderId, { ...draft!, title: draft!.title.trim(), message: draft!.message.trim(), hideIds: ids(true), showIds: ids(false), asOf: look!.asOf, tell }),
      () => (tell ? 'Shared. Families hear about it as soon as their copies are ready.' : 'Shared. Families weren’t told about it.'))
    if (after) { setTab('shown'); setStep('manage') }
  }
  const save = async () => {
    const was = draftOf(look!)
    const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join()
    const audience = draft!.scope !== was.scope || (draft!.scope === 'grade' && !same(draft!.grades, was.grades)) || (draft!.scope === 'class' && !same(draft!.classIds, was.classIds))
    const after = await run('save', () => updateAlbum(folderId, {
      title: draft!.title.trim(), message: draft!.message.trim(),
      ...(audience && { scope: draft!.scope, grades: draft!.grades, classIds: draft!.classIds }),
      ...(draft!.withSubfolders !== was.withSubfolders && { withSubfolders: draft!.withSubfolders }),
    }), (l) => (l.counts.waiting > 0 && draft!.withSubfolders && !was.withSubfolders ? 'Saved. What is in the folders inside waits for your review.' : 'Saved.'))
    if (after) { setDraft(draftOf(after)); setTab(after.counts.waiting ? 'waiting' : 'shown'); setStep('manage') }
  }
  const review = async (state: 'shown' | 'hidden', which: { itemIds: string[] } | { all: true }) => {
    const after = await run('itemIds' in which ? which.itemIds[0] : 'all', () => reviewAlbum(folderId, state, 'itemIds' in which ? which : { all: true, asOf: look!.asOf }),
      (l) => (state === 'shown' ? `Families can now see ${(l.files ?? 0).toLocaleString('en-CA')} more.` : `${things(l.files ?? 0)} hidden from families.`))
    if (!after) return
    if ('itemIds' in which) list.drop(which.itemIds)
    else list.reload()
  }
  const cover = async (itemId: string) => { if (await run('cover', () => updateAlbum(folderId, { coverItemId: itemId }), () => 'That is the cover now.')) set({ coverItemId: itemId }) }
  const stop = async () => {
    const after = await run('stop', () => stopAlbum(folderId))
    if (after) onClose()
  }

  const isOut = (i: AlbumItem) => picked.get(i.itemId)?.out ?? i.state === 'hidden'
  const ready = Boolean(draft && draft.title.trim() && audienceReady(draft) && look && look.here + (draft.withSubfolders ? look.inside : 0) > 0)
  // The album's own numbers, less what is left out: hidden before (their kind isn't known until they are loaded), or just now.
  const changedOut = (kind: string) => [...picked.values()].reduce((n, p) => (p.kind === kind ? n + (p.out ? 1 : -1) : n), 0)
  const hiddenBefore = (kind: string) => list.items.filter((i) => i.kind === kind && i.state === 'hidden').length
  const left = look && { photos: look.photos - hiddenBefore('photo') - changedOut('photo'), videos: look.videos - hiddenBefore('video') - changedOut('video') }
  const leftTotal = look ? look.photos + look.videos - look.counts.hidden - changedOut('photo') - changedOut('video') : 0
  const title = shared ? `“${shared.title}”` : `Share “${folder.name}” with families`

  const messages = (
    <div aria-live="polite" className="empty:hidden">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {note && <p className="flex items-start gap-1.5 text-sm text-emerald-800"><CheckIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{note}</p>}
    </div>
  )

  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style={`w-full ${step === 'preview' || step === 'manage' ? 'max-w-3xl' : 'max-w-lg'}`}>
      <div ref={body} />
      <ModalHeader title={title} icon={HeartIcon} subtitle={shared ? `Families can see this: ${shared.who}${step === 'manage' ? `. Shared ${albumDay(shared.sharedAt)}` : ''}` : step === 'preview' ? 'This is what parents will see' : 'As a photo album in their parent portal'} />
      {!look || !options || !draft ? (
        <ModalBody>{error ? <div className="space-y-3 py-6 text-center"><p role="alert" className="text-sm text-rose-700">{error}</p><Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button></div> : <div className="flex justify-center py-12"><Spinner size="lg" /></div>}</ModalBody>
      ) : step === 'details' || step === 'edit' ? (
        <>
          <ModalBody>
            <Details look={look} draft={draft} set={set} options={options} families={families} />
            {step === 'edit' && <p className="text-sm text-slate-500">To change the cover, choose Cover under a photo.</p>}
            {messages}
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => { if (step === 'edit') { setDraft(draftOf(look)); setError(null); setStep('manage') } else onClose() }}>Cancel</Button>
            {step === 'edit'
              ? <Button type="button" loading={busy === 'save'} disabled={!ready} onClick={() => void save()}>Save</Button>
              : <Button type="button" loading={busy === 'preview'} disabled={!ready} onClick={() => void preview()}>Preview</Button>}
          </ModalFooter>
        </>
      ) : step === 'preview' ? (
        <>
          <ModalBody>
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
              <AlbumHead title={draft.title.trim()} message={draft.message.trim() || null} photos={left!.photos} videos={left!.videos} />
              <Pictures
                list={list} title={draft.title.trim()} faded={isOut} none="There are no photos or videos in this folder yet."
                under={(i) => {
                  const it = i as AlbumItem
                  return (
                    <div className="mt-1 flex gap-1">
                      <TileButton label={isOut(it) ? 'Put back' : 'Leave out'} onClick={() => setPicked((p) => { const next = new Map(p); if (next.has(it.itemId)) next.delete(it.itemId); else next.set(it.itemId, { out: it.state !== 'hidden', kind: it.kind }); return next })}>{isOut(it) ? 'Put back' : 'Leave out'}</TileButton>
                      {!isOut(it) && it.thumbUrl && (draft.coverItemId === it.itemId ? <span className="flex min-h-9 flex-1 items-center justify-center text-xs font-semibold text-cyan-800">Cover</span> : <TileButton label="Make cover" onClick={() => set({ coverItemId: it.itemId })}>Make cover</TileButton>)}
                    </div>
                  )
                }}
              />
            </div>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
              <span className="text-sm"><span className="block font-medium text-slate-800">Tell families</span><span className="block text-xs text-slate-500">One email and one phone notification for the album, as each family’s settings allow.</span></span>
            </label>
            <p className="text-sm text-slate-600">Parents can save each photo and video, without where it was taken. {PERMISSION_LINE}</p>
            {families && cannotLine(families) && <p className="text-sm text-slate-600">{cannotLine(families)}</p>}
            {messages}
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => { setError(null); setStep('details') }}><ArrowLeftIcon className="h-4 w-4" />Back</Button>
            <Button type="button" loading={busy === 'share'} disabled={busy !== null || list.loading || leftTotal < 1} onClick={() => void share()}>Share with {families ? familiesCount(families.families) : 'families'}</Button>
          </ModalFooter>
        </>
      ) : step === 'manage' && shared ? (
        <>
          <ModalBody>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => { setNote(null); setStep('edit') }}><PencilSquareIcon className="h-4 w-4" />Edit</Button>
              <Button type="button" variant="secondary" loading={busy === 'tell'} disabled={busy !== null || shared.telling} onClick={() => void run('tell', () => tellAlbumFamilies(folderId), () => 'Families will hear about it in a few minutes.')}><BellAlertIcon className="h-4 w-4" />{shared.toldAt || shared.telling ? 'Tell families about new photos' : 'Tell families'}</Button>
              <Button type="button" variant="secondary" className="!text-rose-700" onClick={() => { setNote(null); setStep('stop') }}><NoSymbolIcon className="h-4 w-4" />Stop sharing</Button>
            </div>
            {(shared.telling || look.preparing > 0) && <p className="text-sm text-slate-600">{look.preparing > 0 ? `Getting ${things(look.preparing)} ready for families. They show up in the album on their own.` : 'Telling families now.'}</p>}
            {messages}
            <div role="tablist" aria-label="Photos and videos" className="flex gap-1 border-b border-slate-200">
              {STATE_NAMES.map((s) => (
                <button key={s.value} type="button" role="tab" aria-selected={tab === s.value} onClick={() => { setTab(s.value); setNote(null) }}
                  className={`-mb-px min-h-11 cursor-pointer border-b-2 px-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${tab === s.value ? 'border-cyan-600 font-semibold text-cyan-900' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{s.label} ({look.counts[s.value].toLocaleString('en-CA')})</button>
              ))}
            </div>
            {tab === 'waiting' && look.counts.waiting > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="min-w-0 flex-1 text-sm text-amber-950">Added since this folder was shared. Families can’t see {look.counts.waiting === 1 ? 'it' : 'them'} until you approve {look.counts.waiting === 1 ? 'it' : 'them'}.</p>
                <Button type="button" loading={busy === 'all'} disabled={busy !== null} onClick={() => void review('shown', { all: true })}><CheckIcon className="h-4 w-4" />Approve all</Button>
              </div>
            )}
            <Pictures
              list={list} title={shared.title} none={STATE_NAMES.find((s) => s.value === tab)!.none}
              under={(i) => (
                <div className="mt-1 flex gap-1">
                  {tab !== 'shown' && <TileButton label={tab === 'waiting' ? 'Approve' : 'Show to families'} onClick={() => void review('shown', { itemIds: [i.itemId] })}>{tab === 'waiting' ? 'Approve' : 'Show'}</TileButton>}
                  {tab !== 'hidden' && <TileButton label="Hide from families" onClick={() => void review('hidden', { itemIds: [i.itemId] })}><EyeSlashIcon className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Hide</TileButton>}
                  {tab === 'shown' && i.thumbUrl && (shared.coverItemId === i.itemId ? <span className="flex min-h-9 flex-1 items-center justify-center text-xs font-semibold text-cyan-800">Cover</span> : <TileButton label="Make cover" onClick={() => void cover(i.itemId)}><PhotoIcon className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Cover</TileButton>)}
                </div>
              )}
            />
          </ModalBody>
          <ModalFooter><Button type="button" variant="secondary" onClick={onClose}>Done</Button></ModalFooter>
        </>
      ) : (
        <>
          <ModalBody>
            <p className="text-sm leading-relaxed text-slate-600">The album goes from every parent’s Photos right away. The folder and its files stay as they are. Photos a parent has already saved stay with them.</p>
            {messages}
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => { setError(null); setStep('manage') }}>Keep sharing</Button>
            <Button type="button" variant="danger" loading={busy === 'stop'} onClick={() => void stop()}>Stop sharing</Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
