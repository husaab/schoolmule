// Makes the school bell's built-in sounds (public/bells/*.mp3) from plain
// maths, so there is nothing to license. Needs ffmpeg:
//   node scripts/make-bell-sounds.mjs
// Then copy public/bells/*.mp3 to the app's assets/bells. Each sound ends in
// silence, so a bell that repeats has no click at the join.

import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const RATE = 44100
const OUT = path.resolve(import.meta.dirname, '../public/bells')
const TAU = Math.PI * 2

const make = (seconds, sampleAt) => {
  const n = Math.round(seconds * RATE)
  const samples = Float64Array.from({ length: n }, (_, i) => sampleAt(i / RATE))
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1
  // Full loudness, with the last 60 ms faded to nothing.
  return samples.map((v, i) => (v / peak) * 0.89 * Math.min(1, (n - i) / (0.06 * RATE)))
}

/** A struck partial: quick attack, exponential decay. */
const struck = (t, at, hz, loud, decay) => (t < at ? 0 : Math.sin(TAU * hz * (t - at)) * loud * Math.exp(-(t - at) / decay) * Math.min(1, (t - at) / 0.003))

// A hand bell: the inharmonic partials of struck metal, hit 14 times a
// second like an electric school bell, then left to ring out.
const PARTIALS = [[1, 1, 0.5], [2.01, 0.7, 0.42], [2.98, 0.55, 0.3], [4.17, 0.4, 0.2], [5.43, 0.25, 0.14], [6.8, 0.15, 0.1]]
const bell = make(4, (t) => {
  let v = 0
  for (let hit = 0; hit < 40; hit += 1) {
    const at = hit / 14
    if (t < at || t - at > 1.2) continue
    for (const [ratio, loud, decay] of PARTIALS) v += struck(t, at, 880 * ratio, loud, decay)
  }
  return v
})

const chime = make(4, (t) => [[0, 659.25], [0.7, 523.25], [1.4, 392]].reduce((v, [at, hz]) =>
  v + struck(t, at, hz, 1, 0.75) + struck(t, at, hz * 2, 0.35, 0.45) + struck(t, at, hz * 3, 0.12, 0.25), 0))

const tone = make(2, (t) => {
  const on = Math.min(1, t / 0.08) * Math.min(1, Math.max(0, (1.6 - t) / 0.3))
  return on * (Math.sin(TAU * 523.25 * t) + 0.25 * Math.sin(TAU * 1046.5 * t))
})

// One second of 30 Hz, far too quiet to hear, for the app to loop: it keeps a
// Bluetooth speaker awake between bells (the web page makes its own). A wav,
// because mp3 throws a sound this quiet away and adds a gap to the loop.
const keepalive = Float64Array.from({ length: RATE }, (_, i) => Math.sin(TAU * 30 * (i / RATE)) * 0.002)

const wav = (samples) => {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + i * 2))
  return b
}

mkdirSync(OUT, { recursive: true })
for (const [name, samples] of Object.entries({ bell, chime, tone })) {
  const raw = path.join(OUT, `${name}.wav`)
  writeFileSync(raw, wav(samples))
  const done = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-codec:a', 'libmp3lame', '-b:a', '128k', path.join(OUT, `${name}.mp3`)], { stdio: 'inherit' })
  if (done.status !== 0) throw new Error(`ffmpeg couldn't make ${name}.mp3`)
  rmSync(raw)
}
writeFileSync(path.join(OUT, 'keepalive.wav'), wav(keepalive))
