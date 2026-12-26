// What just happened, at the bottom left, with Undo.
'use client'

import { useEffect, useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useScreen } from '@/hooks/useScreen'
import { cornerPlace } from '@/lib/media/corner'
import { useCornerStore } from '@/store/useCornerStore'

export interface Message { id: number; text: string; more?: string | null; bad?: boolean; undo?: () => void }

export default function UndoMessage({ message, onClose }: { message: Message | null; onClose: () => void }) {
  const [held, setHeld] = useState(false)
  const screen = useScreen()
  const { muley, bar, tray } = useCornerStore()
  const id = message?.id
  const long = Boolean(message?.more || message?.bad)
  useEffect(() => {
    if (id === undefined || held) return
    const timer = setTimeout(onClose, long ? 14_000 : 8000)
    return () => clearTimeout(timer)
  }, [id, held, long, onClose])

  // On a phone the selection bar and the uploads stand under it.
  const above = screen.width < 640 ? bar + (tray ? tray + 12 : 0) : 0
  const at = cornerPlace({ screen, pageLeft: screen.pageLeft, side: 'left', width: 420, height: 72, above, muley })
  return (
    <div role="status" aria-live="polite" style={{ left: at.left, bottom: at.bottom, width: at.width }} className="pointer-events-none fixed z-[53] flex print:hidden">
      {message && (
        <div
          key={message.id} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
          className="pointer-events-auto flex max-w-full items-center gap-2 rounded-xl bg-slate-900 py-2 pl-4 pr-1.5 text-sm text-white shadow-xl"
        >
          <p className="min-w-0 break-words py-1">
            {message.text}
            {message.more && <span className="block text-xs text-slate-300">{message.more}</span>}
          </p>
          {message.undo && <button type="button" onClick={message.undo} className="h-9 shrink-0 cursor-pointer rounded-lg px-3 font-semibold text-cyan-300 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">Undo</button>}
          <button type="button" onClick={onClose} aria-label="Close this message" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"><XMarkIcon className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  )
}
