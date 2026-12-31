'use client'

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'
import { CODE_LENGTH, nextCodeBoxes } from '@/lib/schoolStart'

interface Props {
  boxes: string[]
  onChange: (boxes: string[]) => void
  disabled: boolean
  invalid: boolean
  /** The id of what is said about the code (where it went, or what is wrong). */
  describedBy: string
}

/**
 * Six boxes for a 6-digit code. Typing moves on, backspace moves back, and a
 * pasted or auto-filled code fills them all. No maxLength: a phone fills the
 * whole code into the first box.
 */
export default function CodeInput({ boxes, onChange, disabled, invalid, describedBy }: Props) {
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const enter = (index: number, input: string) => {
    const next = nextCodeBoxes(boxes, index, input)
    onChange(next.boxes)
    inputs.current[next.focus]?.focus()
  }

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Backspace' || /^\d$/.test(e.key)) {
      e.preventDefault()
      enter(index, e.key === 'Backspace' ? '' : e.key)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      inputs.current[index + (e.key === 'ArrowLeft' ? -1 : 1)]?.focus()
    }
  }

  const onPaste = (e: ClipboardEvent, index: number) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text')
    if (pasted) enter(index, pasted)
  }

  return (
    <div role="group" aria-label="6-digit code" aria-describedby={describedBy} className="flex gap-2 sm:gap-2.5">
      {boxes.map((digit, i) => (
        <input
          key={i}
          ref={(el) => { inputs.current[i] = el }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1} of ${CODE_LENGTH}`}
          aria-invalid={invalid || undefined}
          autoFocus={i === 0}
          disabled={disabled}
          value={digit}
          onChange={(e) => enter(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
          onPaste={(e) => onPaste(e, i)}
          onFocus={(e) => e.target.select()}
          className={`h-16 w-full min-w-0 max-w-14 rounded-xl border-2 bg-white text-center text-[26px] font-semibold text-slate-900 transition-colors focus:border-accent focus:outline-none focus:ring-0 disabled:opacity-60 ${invalid ? 'border-rose-600' : 'border-slate-200'}`}
        />
      ))}
    </div>
  )
}
