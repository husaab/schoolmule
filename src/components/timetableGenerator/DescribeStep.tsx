'use client'
// Describe: what are you scheduling, your week in your own words or in files, an example to start
// from, then "Read my school" (or a blank form). Shared by the free page and the in-app planner: no
// route-group providers, no toast; a refusal or rate limit shows next to the button. Inside
// SchoolMule there is no picker (a school timetable only) and the page has its own title.

import { useId, useMemo, useState, type DragEvent } from 'react'
import { ArrowRight, Check, Lock, Upload, X } from 'lucide-react'
import { textareaClass } from '@/components/shared/modalKit'
import { blankReadResult } from '@/lib/timetable/blank'
import { acceptFiles, type UploadProblem } from '@/lib/timetable/uploads'
import type { ReadResult } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { setupCounts, trackTimetable } from './analytics'
import {
  DESCRIBE, MAX_FILES, MAX_FILE_MB, MAX_TEXT, PRIVACY_LINE, TEMPLATE_COPY, templateChoices,
  type Template, type TemplateCopy,
} from './copy'
import { serviceFor, type GeneratorService } from './service'
import { BODY_FONT } from './check/ui'

export interface DescribeStepProps {
  /** A read came back (or the blank form was opened); it is already in the store. */
  onRead: (result: ReadResult, how: 'read' | 'blank') => void
  /** 'public' (the default from the store) or 'app'. Picks the calls when `service` isn't given. */
  mode?: 'public' | 'app'
  service?: GeneratorService
  /** The template words; server templates override TEMPLATE_COPY here once they exist. */
  templateCopy?: Record<Template, TemplateCopy>
  initialTemplate?: Template
  /** The heading, the lead and the three steps. Off when the page has its own. */
  intro?: boolean
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

function uploadMessage(problem: UploadProblem): string {
  if (problem.kind === 'tooMany') return DESCRIBE.tooManyFiles
  if (problem.kind === 'tooBig') return DESCRIBE.fileTooBig(problem.name)
  return DESCRIBE.fileType(problem.name)
}

const chip = (on: boolean) =>
  `min-h-10 cursor-pointer rounded-full border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
    on ? 'border-accent bg-accent text-on-accent' : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
  }`

export default function DescribeStep({
  onRead, mode, service, templateCopy = TEMPLATE_COPY, initialTemplate = 'school', intro = true,
}: DescribeStepProps) {
  const storeMode = useTimetableGeneratorStore((s) => s.mode)
  const loadReadResult = useTimetableGeneratorStore((s) => s.loadReadResult)
  const flow = mode ?? storeMode
  const svc = useMemo(() => service ?? serviceFor(flow), [service, flow])
  const textId = useId()
  // Inside SchoolMule only a school timetable can go into the planner: no picker.
  const choices = templateChoices(flow)

  const [template, setTemplate] = useState<Template>(() => (choices.includes(initialTemplate) ? initialTemplate : choices[0]))
  const copy = templateCopy[template] ?? TEMPLATE_COPY[template]
  const [text, setText] = useState(() => copy.examples[0]?.text ?? '')
  const [picked, setPicked] = useState<string | null>(() => copy.examples[0]?.id ?? null)
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Inside SchoolMule, a read-only school's AI is off: said as a plain notice, and reading again won't help.
  const [paused, setPaused] = useState(false)

  const pickTemplate = (next: Template) => {
    setTemplate(next)
    // An example still in the box follows the template; the person's own words stay.
    if (picked !== null || !text.trim()) {
      const first = (templateCopy[next] ?? TEMPLATE_COPY[next]).examples[0]
      setText(first?.text ?? '')
      setPicked(first?.id ?? null)
    }
  }

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return
    const out = acceptFiles(files, Array.from(list), { maxFiles: MAX_FILES, maxBytes: MAX_FILE_MB * 1024 * 1024 })
    setFiles(out.files)
    setFileError(out.problem ? uploadMessage(out.problem) : null)
  }

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setDragging(false)
    addFiles(e.dataTransfer.files)
  }

  const read = async () => {
    if (reading || paused) return
    if (!text.trim() && !files.length) return setError(DESCRIBE.empty)
    if (text.length > MAX_TEXT) return setError(DESCRIBE.tooLong)
    setError(null)
    trackTimetable('tt_describe', template, { words: words(text), files: files.length })
    setReading(true)
    const out = await svc.read({ text, template, files })
    setReading(false)
    if (!out.ok) {
      setPaused(out.paused === true)
      return setError(out.message)
    }
    const result = out.value
    loadReadResult(result)
    trackTimetable('tt_read', result.setup.template, {
      ...setupCounts(result.setup),
      questions: result.questions.length,
      unhandled: result.unhandled.length,
    })
    onRead(result, 'read')
  }

  const startBlank = () => {
    const result = blankReadResult(template, copy.defaults)
    loadReadResult(result)
    onRead(result, 'blank')
  }

  const count = words(text)
  return (
    <div className={`${BODY_FONT} flex flex-col gap-7 text-slate-900`}>
      {intro && (
        <div className="flex max-w-[760px] flex-col gap-3">
          <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-[46px]">{copy.heading}</h1>
          <p className="text-lg leading-relaxed text-slate-600">{copy.lead}</p>
        </div>
      )}

      {choices.length > 1 && (
        <div role="group" aria-label={DESCRIBE.picker} className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[15px] font-medium">{DESCRIBE.picker}</span>
          {choices.map((t) => (
            <button key={t} type="button" aria-pressed={template === t} onClick={() => pickTemplate(t)} className={chip(template === t)}>
              {(templateCopy[t] ?? TEMPLATE_COPY[t]).title}
            </button>
          ))}
        </div>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(15,42,51,0.04),0_8px_24px_rgba(15,42,51,0.05)] sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <label htmlFor={textId} className="font-display text-lg font-semibold">{DESCRIBE.box(copy.noun)}</label>
          <span className="text-[13px] text-slate-500">{DESCRIBE.boxHint}</span>
        </div>
        <textarea
          id={textId}
          rows={13}
          maxLength={MAX_TEXT}
          value={text}
          onChange={(e) => {
            setText(e.target.value.slice(0, MAX_TEXT))
            setPicked(null)
          }}
          className={`${textareaClass} px-4 py-4 text-[15px] leading-relaxed`}
        />
        {text.length > MAX_TEXT - 1000 && (
          <p aria-live="polite" className={`-mt-2 text-xs ${text.length >= MAX_TEXT ? 'text-amber-800' : 'text-slate-500'}`}>
            {text.length >= MAX_TEXT ? DESCRIBE.tooLong : DESCRIBE.chars(text.length)}
          </p>
        )}

        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-wrap items-center gap-3.5 rounded-xl border-[1.5px] border-dashed px-4 py-3.5 transition-colors focus-within:ring-2 focus-within:ring-accent ${
            dragging ? 'border-accent bg-accent-soft' : 'border-slate-300 bg-slate-50/60'
          }`}
        >
          <Upload className="size-6 flex-none text-accent" strokeWidth={1.8} aria-hidden />
          <span className="flex min-w-0 flex-[1_1_260px] flex-col gap-0.5">
            <strong className="text-[15px] font-semibold">{copy.filesTitle}</strong>
            <span className="text-[13px] text-slate-500">{DESCRIBE.filesSub}</span>
          </span>
          <span className="inline-flex min-h-10 items-center rounded-[10px] border border-accent px-3.5 text-sm font-medium text-accent">{DESCRIBE.chooseFiles}</span>
          <input
            type="file"
            accept="application/pdf,image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        {(files.length > 0 || fileError) && (
          <div className="-mt-1 flex flex-col gap-2">
            {files.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {files.map((f) => (
                  <li key={`${f.name}-${f.size}`} className="inline-flex items-center gap-1 rounded-lg bg-fill py-1 pl-3 pr-1 text-sm">
                    <span className="max-w-60 truncate">{f.name}</span>
                    <span className="text-slate-500">{DESCRIBE.fileSize(f.size)}</span>
                    <button
                      type="button"
                      aria-label={DESCRIBE.removeFile(f.name)}
                      onClick={() => setFiles(files.filter((x) => x !== f))}
                      className="flex size-7 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {fileError && <p role="alert" className="text-sm text-amber-800">{fileError}</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-slate-600">{DESCRIBE.examples}</span>
          {copy.examples.map((ex) => (
            <button
              key={ex.id}
              type="button"
              aria-pressed={picked === ex.id}
              onClick={() => {
                setText(ex.text)
                setPicked(ex.id)
              }}
              className={chip(picked === ex.id)}
            >
              {ex.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <span className="text-sm text-slate-600">{DESCRIBE.footer(count)}</span>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={startBlank}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-[10px] border border-slate-300 bg-white px-4.5 text-[15px] font-medium text-slate-900 transition-colors hover:bg-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              {DESCRIBE.blank}
            </button>
            <button
              type="button"
              onClick={() => void read()}
              disabled={reading || paused}
              className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] bg-accent px-5.5 text-base font-medium text-on-accent transition-colors hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-70 ${paused ? 'disabled:cursor-not-allowed' : 'disabled:cursor-wait'}`}
            >
              {reading ? DESCRIBE.reading : DESCRIBE.read(copy.noun)}
              <ArrowRight className="size-[18px]" strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>
        <div aria-live="polite">
          {error && <p role="alert" className={`text-right text-sm ${paused ? 'text-slate-600' : 'text-rose-700'}`}>{error}</p>}
        </div>
      </section>

      {intro && (
        <ol className="flex flex-wrap gap-4">
          {DESCRIBE.steps.map((s, i) => (
            <li key={s.title} className="flex flex-[1_1_240px] items-start gap-3.5 p-1">
              <span aria-hidden className="flex size-8 flex-none items-center justify-center rounded-full bg-cyan-100 font-display text-[15px] font-semibold text-cyan-800">{i + 1}</span>
              <span className="flex flex-col gap-1">
                <strong className="text-base font-semibold">{s.title}</strong>
                <span className="text-sm leading-normal text-slate-600">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap gap-3">
        <p className="flex flex-[1_1_320px] items-start gap-3 rounded-xl border border-line bg-white p-4 text-sm leading-normal text-slate-600">
          <Lock className="size-[22px] flex-none text-accent" strokeWidth={1.6} aria-hidden />
          <span>{PRIVACY_LINE}</span>
        </p>
        <p className="flex flex-[1_1_320px] items-start gap-3 rounded-xl border border-line bg-white p-4 text-sm leading-normal text-slate-600">
          <Check className="size-[22px] flex-none text-accent" strokeWidth={1.8} aria-hidden />
          <span>{copy.engine}</span>
        </p>
      </div>
    </div>
  )
}
