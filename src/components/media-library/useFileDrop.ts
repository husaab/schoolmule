// Files and folders dragged in from the computer, anywhere on the page: onto
// one folder (`data-drop`), or else into the open one.
'use client'

import { useEffect, useRef, useState } from 'react'
import { readDropped, type PickedGroup } from '@/lib/media/pickedFiles'

const fromComputer = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes('Files'))

export function useFileDrop(on: boolean, onFiles: (groups: PickedGroup[], folder: string | null) => void): 'page' | 'folder' | null {
  const [over, setOver] = useState<'page' | 'folder' | null>(null)
  const latest = useRef(onFiles)
  useEffect(() => { latest.current = onFiles })

  useEffect(() => {
    if (!on) return
    let lit: HTMLElement | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const light = (el: HTMLElement | null) => {
      if (lit === el) return
      lit?.removeAttribute('data-over')
      el?.setAttribute('data-over', 'true')
      lit = el
    }
    const end = () => {
      clearTimeout(timer)
      light(null)
      setOver(null)
    }
    // A dialog or Muley's box that takes files itself has already answered.
    const mine = (e: DragEvent) => fromComputer(e) && !e.defaultPrevented && !(e.target as Element | null)?.closest?.('[role="dialog"]')
    const drag = (e: DragEvent) => {
      if (!mine(e)) return
      e.preventDefault()
      e.dataTransfer!.dropEffect = 'copy'
      const folder = (e.target as Element | null)?.closest?.<HTMLElement>('[data-drop]') ?? null
      light(folder)
      setOver(folder ? 'folder' : 'page')
      // Browsers don't say for certain when a drag leaves the window: these events stop.
      clearTimeout(timer)
      timer = setTimeout(end, 400)
    }
    const drop = (e: DragEvent) => {
      const folder = lit?.dataset.drop ?? null
      end()
      if (!mine(e)) return
      e.preventDefault()
      void readDropped(e.dataTransfer!).then((groups) => latest.current(groups, folder))
    }
    window.addEventListener('dragenter', drag)
    window.addEventListener('dragover', drag)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', drag)
      window.removeEventListener('dragover', drag)
      window.removeEventListener('drop', drop)
      end()
    }
  }, [on])

  return over
}
