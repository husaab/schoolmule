'use client'

// Upload a sound, or change one: its name and the part of it that plays. The
// office hears the part before saving; nothing is cut out of the file itself.

import { useEffect, useRef, useState } from 'react'
import { PlayIcon, StopIcon } from '@heroicons/react/24/solid'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { SOUND_TEXT, lengthText, tooLongText } from '@/lib/bells/page'
import { MAX_WHOLE_MS, STEP_MS, movePart, partToSave, soundPart } from '@/lib/bells/ring'
import { uploadSizeLabel } from '@/lib/uploadPrep'
import type { BellSoundPart } from '@/services/types/bells'
import { FormError, messageOf } from './parts'
import { playPart } from './playPart'

export type SoundSource = { kind: 'file'; file: File } | { kind: 'url'; url: string | null }
export type SoundValues = BellSoundPart & { name: string; durationMs: number | null }

const BARS = 120
/** How long to wait for a file's header: iPad Safari reads nothing until it plays. */
const HEADER_WAIT_MS = 1500
type Handle = 'start' | 'end'
type Loaded = { durationMs: number; peaks: number[] }

/** How loud each stretch of the sound is, 0 to 1, for drawing it. */
function peaksOf(sound: AudioBuffer): number[] {
  const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c))
  const size = Math.max(1, Math.floor(sound.length / BARS))
  const peaks = Array.from({ length: BARS }, (_, bar) => {
    let top = 0
    for (const data of channels) {
      for (let i = bar * size; i < Math.min((bar + 1) * size, data.length); i += 1) top = Math.max(top, Math.abs(data[i]))
    }
    return top
  })
  const loudest = Math.max(...peaks, 0.01)
  return peaks.map((p) => p / loudest)
}

/** Decoded at a low rate: enough to draw, a fraction of the memory. */
async function decodeForDrawing(data: ArrayBuffer): Promise<AudioBuffer> {
  // Older Safari refuses a context under 22,050 Hz.
  for (const rate of [8000, 22050, 44100]) {
    let ctx: OfflineAudioContext
    try {
      ctx = new OfflineAudioContext(1, 1, rate)
    } catch {
      continue
    }
    return ctx.decodeAudioData(data)
  }
  throw new Error('No audio decoding here')
}

/**
 * The length the browser reads from the file's header, so a recording far too
 * long is turned away before it is all decoded. Null when the browser hasn't
 * read it in time, or can't say (a stream reads as Infinity).
 */
const headerLengthMs = (audio: HTMLAudioElement): Promise<number | null> =>
  new Promise((done, fail) => {
    const length = () => (Number.isFinite(audio.duration) ? audio.duration * 1000 : null)
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) return done(length())
    audio.addEventListener('loadedmetadata', () => done(length()), { once: true })
    audio.addEventListener('error', () => fail(new Error('unreadable')), { once: true })
    setTimeout(() => done(null), HEADER_WAIT_MS)
  })

export default function SoundModal({ title, action, source, initial, onSave, onClose }: {
  title: string
  action: string
  source: SoundSource
  initial: { name: string } & BellSoundPart
  /** Rejects with the reason it couldn't. */
  onSave: (values: SoundValues) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial.name)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [part, setPart] = useState({ startMs: 0, endMs: 0 })
  const { startMs: start, endMs: end } = part
  const [playhead, setPlayhead] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const halt = useRef<(() => void) | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef<Handle | null>(null)
  const upload = source.kind === 'file'

  useEffect(() => {
    let gone = false
    const src = source.kind === 'file' ? URL.createObjectURL(source.file) : source.url
    const el = src ? new Audio(src) : null
    audio.current = el
    ;(async () => {
      if (!el || !src) throw new Error('unreadable')
      // The header can be a little off, so the decoded length has the last word.
      const header = await headerLengthMs(el)
      if (header !== null && header > MAX_WHOLE_MS + 30_000) return setProblem(tooLongText(header))
      const data = source.kind === 'file' ? await source.file.arrayBuffer() : await fetch(src).then((r) => {
        if (!r.ok) throw new Error('unreadable')
        return r.arrayBuffer()
      })
      const sound = await decodeForDrawing(data)
      if (gone) return
      const durationMs = Math.round(sound.duration * 1000)
      if (durationMs > MAX_WHOLE_MS) return setProblem(tooLongText(durationMs))
      setPart(soundPart(durationMs, initial.startMs, initial.endMs))
      setLoaded({ durationMs, peaks: peaksOf(sound) })
    })().catch(() => {
      if (!gone) setProblem(upload ? SOUND_TEXT.unplayable : SOUND_TEXT.unloadable)
    })
    return () => {
      gone = true
      halt.current?.()
      el?.removeAttribute('src')
      if (source.kind === 'file' && src) URL.revokeObjectURL(src)
    }
    // The dialog opens with one source and keeps it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stopPlaying = () => {
    halt.current?.()
    halt.current = null
    setPlayhead(null)
  }
  const play = () => {
    if (!audio.current || !loaded) return
    stopPlaying()
    setPlayhead(start)
    halt.current = playPart(audio.current, part, () => {
      halt.current = null
      setPlayhead(null)
    }, setPlayhead)
  }

  const move = (which: Handle, ms: number) => {
    if (loaded) setPart((now) => movePart(now, loaded.durationMs, which, ms))
  }
  const msAt = (clientX: number) => {
    const box = track.current?.getBoundingClientRect()
    if (!box || !loaded) return 0
    return (Math.min(Math.max(clientX - box.left, 0), box.width) / box.width) * loaded.durationMs
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await onSave({
        name: name.trim(),
        durationMs: loaded?.durationMs ?? null,
        // Kept as they were when the sound couldn't be loaded here.
        ...(loaded ? partToSave(part, loaded.durationMs) : { startMs: initial.startMs, endMs: initial.endMs }),
      })
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const pct = (ms: number) => `${loaded ? (ms / loaded.durationMs) * 100 : 0}%`
  const trimmed = loaded !== null && (start > 0 || end < loaded.durationMs)
  const renderHandle = (which: Handle, at: number) => (
    <div
      role="slider"
      tabIndex={0}
      data-handle={which}
      aria-label={which === 'start' ? 'Where it starts' : 'Where it ends'}
      aria-valuemin={0}
      aria-valuemax={loaded?.durationMs ?? 0}
      aria-valuenow={at}
      aria-valuetext={lengthText(at, true)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 1000 : STEP_MS
        const to = { ArrowLeft: at - step, ArrowDown: at - step, ArrowRight: at + step, ArrowUp: at + step, Home: 0, End: loaded?.durationMs ?? 0 }[e.key]
        if (to === undefined) return
        e.preventDefault()
        move(which, to)
      }}
      style={{ left: pct(at) }}
      className="group absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize justify-center focus:outline-none"
    >
      <span className="w-1 rounded-full bg-teal-600 group-focus-visible:ring-2 group-focus-visible:ring-cyan-500" />
      <span className="absolute top-1/2 h-6 w-3 -translate-y-1/2 rounded-md border border-teal-600 bg-white shadow-sm" />
    </div>
  )

  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <ModalHeader
          title={title}
          subtitle={source.kind === 'file' ? `${source.file.name}, ${uploadSizeLabel(source.file)}` : undefined}
        />
        <ModalBody>
          <Field label="Name" htmlFor="sound-name">
            <input id="sound-name" autoFocus className={inputClass} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </Field>

          {problem ? (
            <FormError>{problem}</FormError>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-slate-700">The part that plays</span>
                {loaded && (
                  <span className="text-xs tabular-nums text-slate-500">
                    {trimmed ? `${lengthText(end - start)} of ${lengthText(loaded.durationMs)}` : `The whole sound, ${lengthText(loaded.durationMs)}`}
                  </span>
                )}
              </div>
              {/* The padding keeps a handle at either end whole. */}
              <div aria-busy={!loaded} className="h-24 select-none rounded-xl border border-slate-200 bg-slate-50 px-3">
                <div
                  ref={track}
                  className="relative h-full touch-none"
                  onPointerDown={(e) => {
                    if (!loaded) return
                    const ms = msAt(e.clientX)
                    const which = ((e.target as HTMLElement).closest('[data-handle]')?.getAttribute('data-handle') as Handle | null)
                      ?? (Math.abs(ms - start) <= Math.abs(ms - end) ? 'start' : 'end')
                    dragging.current = which
                    e.currentTarget.setPointerCapture(e.pointerId)
                    stopPlaying()
                    move(which, ms)
                  }}
                  onPointerMove={(e) => {
                    if (dragging.current) move(dragging.current, msAt(e.clientX))
                  }}
                  onPointerUp={() => { dragging.current = null }}
                  onPointerCancel={() => { dragging.current = null }}
                >
                  {loaded ? (
                    <>
                      <div className="absolute inset-0 flex items-center gap-px" aria-hidden="true">
                        {loaded.peaks.map((p, i) => {
                          const at = ((i + 0.5) / BARS) * loaded.durationMs
                          const inside = at >= start && at <= end
                          return (
                            <span
                              key={i}
                              className={`flex-1 rounded-full ${inside ? 'bg-teal-500' : 'bg-slate-300'}`}
                              style={{ height: `${Math.max(4, p * 84)}%` }}
                            />
                          )
                        })}
                      </div>
                      <div className="absolute inset-y-0 left-0 bg-slate-50/60" style={{ width: pct(start) }} aria-hidden="true" />
                      <div className="absolute inset-y-0 right-0 bg-slate-50/60" style={{ left: pct(end) }} aria-hidden="true" />
                      {playhead !== null && (
                        <span className="absolute inset-y-0 w-0.5 bg-cyan-600" style={{ left: pct(playhead) }} aria-hidden="true" />
                      )}
                      {renderHandle('start', start)}
                      {renderHandle('end', end)}
                    </>
                  ) : (
                    <p className="flex h-full items-center justify-center text-sm text-slate-400">Reading the sound…</p>
                  )}
                </div>
              </div>
              {loaded && (
                <div className="flex justify-between text-xs tabular-nums text-slate-500">
                  <span>Starts at {lengthText(start, true)}</span>
                  <span>Ends at {lengthText(end, true)}</span>
                </div>
              )}
              <p className="text-xs text-slate-400">{SOUND_TEXT.howTo}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" disabled={!loaded} onClick={playhead === null ? play : stopPlaying}>
                  {playhead === null ? <PlayIcon className="h-4 w-4 text-teal-600" /> : <StopIcon className="h-4 w-4 text-teal-600" />}
                  {playhead === null ? 'Play this part' : 'Stop'}
                </Button>
                {trimmed && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      stopPlaying()
                      setPart({ startMs: 0, endMs: loaded.durationMs })
                    }}
                  >
                    Use the whole sound
                  </Button>
                )}
              </div>
            </div>
          )}
          <FormError>{error}</FormError>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!name.trim() || (upload && !loaded)}>{action}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
