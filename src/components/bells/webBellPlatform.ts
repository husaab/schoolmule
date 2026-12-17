// What the bell runner (lib/bells/runner) needs from a browser: a clock that
// keeps time behind other windows, the speakers, and the screen held on.

import { BellDeviceRevoked, type BellPlatform } from '@/lib/bells/runner'
import { FADE_MS, MAX_WHOLE_MS, ringPlan, soundPart } from '@/lib/bells/ring'
import type { BellScheduleSound } from '@/lib/bells/types'
import { BUILTIN_SOUNDS, DEFAULT_SOUND, KEEPALIVE_GAIN, KEEPALIVE_HZ } from '@/lib/bells/sounds'
import { BELL_TOKEN_KEY, syncBellDevice } from '@/services/bellDeviceService'

const CACHE = 'sm-bells-v1'
const VERSION = '1'

/** localStorage, or memory when the browser won't let us have it. */
const memory = new Map<string, string>()
export const webStore: BellPlatform['store'] = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return memory.get(key) ?? null
    }
  },
  set(key, value) {
    memory.set(key, value)
    localStorage.setItem(key, value)
  },
  remove(key) {
    memory.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {
      // nothing to remove
    }
  },
}

// ── Time ────────────────────────────────────────────────────────────────

/** A worker's timer: a browser slows a page's own right down while another tab is in front. */
function every(ms: number, fn: () => void): () => void {
  let worker: Worker | null = null
  let plain: ReturnType<typeof setInterval> | null = null
  const fallBack = () => {
    worker?.terminate()
    worker = null
    plain ??= setInterval(fn, ms)
  }
  try {
    worker = new Worker('/bells/ticker.js')
    worker.onmessage = fn
    worker.onerror = fallBack
  } catch {
    fallBack()
  }
  return () => {
    worker?.terminate()
    worker = null
    if (plain) clearInterval(plain)
  }
}

// ── Sound ───────────────────────────────────────────────────────────────

/** A sound's file, kept on the device so it's there without internet. */
async function fileOf(key: string, url: string): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null)
  const name = `/sm-bells/${key}`
  const kept = await cache?.match(name)
  if (kept) return kept.arrayBuffer()
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Sound ${key}: ${res.status}`)
  await cache?.put(name, res.clone()).catch(() => {})
  return res.arrayBuffer()
}

/**
 * The part of a sound that plays, copied out of the whole file so only that
 * stays in memory (a decoded minute of sound is about 20 MB). Never longer
 * than a whole-sound ring can play.
 */
function partOf(ctx: AudioContext, whole: AudioBuffer, startMs?: number | null, endMs?: number | null): AudioBuffer {
  const part = soundPart(whole.duration * 1000, startMs, endMs)
  const from = Math.floor((part.startMs / 1000) * whole.sampleRate)
  const to = Math.min(whole.length, Math.ceil((Math.min(part.endMs, part.startMs + MAX_WHOLE_MS) / 1000) * whole.sampleRate))
  if (from === 0 && to === whole.length) return whole
  const cut = ctx.createBuffer(whole.numberOfChannels, Math.max(1, to - from), whole.sampleRate)
  for (let c = 0; c < whole.numberOfChannels; c += 1) cut.copyToChannel(whole.getChannelData(c).subarray(from, to), c)
  return cut
}

function webAudio(): BellPlatform['audio'] {
  let ctx: AudioContext | null = null
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null
  /** Each sound ready to play, with the part it was cut to. */
  const buffers = new Map<string, { buffer: AudioBuffer; part: string }>()
  /** The part each sound should be cut to, from the newest schedule. */
  const wanted = new Map<string, string>()

  const load = async (id: string, key: string, url: string, sound?: BellScheduleSound) => {
    const part = `${sound?.startMs ?? ''}-${sound?.endMs ?? ''}`
    wanted.set(id, part)
    if (!ctx || buffers.get(id)?.part === part) return
    const data = await fileOf(key, url)
    if (!ctx || wanted.get(id) !== part) return
    const whole = await ctx.decodeAudioData(data)
    // A newer schedule may have changed the part while this one decoded.
    if (ctx && wanted.get(id) === part) buffers.set(id, { buffer: partOf(ctx, whole, sound?.startMs, sound?.endMs), part })
  }

  const stopRing = () => {
    if (!playing || !ctx) return
    const { source, gain } = playing
    playing = null
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
    source.stop(ctx.currentTime + 0.15)
  }

  return {
    async start() {
      if (!ctx) {
        ctx = new AudioContext()
        // Too quiet to hear, always on: it keeps a Bluetooth speaker awake,
        // and the browser from putting the page to sleep.
        const hum = ctx.createOscillator()
        const quiet = ctx.createGain()
        hum.frequency.value = KEEPALIVE_HZ
        quiet.gain.value = KEEPALIVE_GAIN
        hum.connect(quiet).connect(ctx.destination)
        hum.start()
        const mine = ctx
        ctx.onstatechange = () => {
          if (ctx === mine && mine.state !== 'running' && mine.state !== 'closed') mine.resume().catch(() => {})
        }
      }
      // Without a tap, resume() may never settle: give it a second.
      await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, 1000))])
      if (ctx?.state !== 'running') return false
      await Promise.allSettled(BUILTIN_SOUNDS.map((s) => load(s.id, `${s.key}-${VERSION}`, `/bells/${s.key}.mp3`)))
      return buffers.has(DEFAULT_SOUND)
    },
    ok: () => ctx?.state === 'running',
    async prepare(sounds) {
      await Promise.allSettled(sounds.map((s) => load(s.id, s.id, s.url, s)))
    },
    ring(sound, ringSeconds) {
      const buffer = (buffers.get(sound) ?? buffers.get(DEFAULT_SOUND))?.buffer
      if (!ctx || ctx.state !== 'running' || !buffer) return null
      stopRing()
      const plan = ringPlan(buffer.duration * 1000, ringSeconds)
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      source.loop = plan.loop
      source.connect(gain).connect(ctx.destination)
      const ends = ctx.currentTime + plan.totalMs / 1000
      gain.gain.setValueAtTime(1, Math.max(ctx.currentTime, ends - FADE_MS / 1000))
      gain.gain.linearRampToValueAtTime(0, ends)
      source.start()
      source.stop(ends)
      const mine = { source, gain }
      playing = mine
      source.onended = () => {
        if (playing === mine) playing = null
      }
      return { totalMs: plan.totalMs }
    },
    stopRing,
    close() {
      const closing = ctx
      ctx = null
      playing = null
      buffers.clear()
      wanted.clear()
      closing?.close().catch(() => {})
    },
  }
}

// ── The screen ──────────────────────────────────────────────────────────

function wakeLock() {
  let wanted = false
  let lock: WakeLockSentinel | null = null
  const take = async (): Promise<boolean> => {
    if (!('wakeLock' in navigator)) return false
    try {
      lock = await navigator.wakeLock.request('screen')
      return true
    } catch {
      return false
    }
  }
  // The browser lets go whenever the page is hidden.
  const onVisible = () => {
    if (wanted && document.visibilityState === 'visible') void take()
  }
  return async (on: boolean): Promise<boolean> => {
    wanted = on
    document.removeEventListener('visibilitychange', onVisible)
    if (on) {
      document.addEventListener('visibilitychange', onVisible)
      return take()
    }
    await lock?.release().catch(() => {})
    lock = null
    return false
  }
}

export const webBellPlatform = (): BellPlatform => ({
  kind: 'web',
  version: VERSION,
  now: () => Date.now(),
  monotonic: () => performance.now(),
  every,
  store: webStore,
  sync: (body) => {
    const token = webStore.get(BELL_TOKEN_KEY)
    return token ? syncBellDevice(token, body) : Promise.reject(new BellDeviceRevoked())
  },
  audio: webAudio(),
  keepAwake: wakeLock(),
  foreground: () => document.visibilityState === 'visible',
})
