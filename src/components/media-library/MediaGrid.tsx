// The library's folders and files, as a grid or a list. The whole place has its
// full height from the start (lib/media/grid), but only the rows near the
// screen are drawn: 5,000 photos cost no more than 50. What isn't loaded yet is
// a grey box where it will be.
'use client'

import { memo, useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { CheckIcon, MinusIcon } from '@heroicons/react/24/solid'
import { rowsBetween, type Layout } from '@/lib/media/grid'
import { folderKey, itemKey, isSelected, type MediaKey, type Selection } from '@/lib/media/selection'
import { sharedLine } from '@/lib/media/words'
import type { MediaItem, MediaShared } from '@/services/types/mediaLibrary'
import { FileCell, FolderCell, listColumns, type Column, type FolderCard } from './MediaTile'

interface Props {
  grid: RefObject<HTMLDivElement | null>
  boxEl: RefObject<HTMLDivElement | null>
  layout: Layout
  view: 'grid' | 'list'
  folders: FolderCard[]
  items: MediaItem[]
  total: number
  /** Whether something can be dropped on the folders. */
  drops: boolean
  selection: Selection
  selecting: boolean
  cut: Selection | null
  current: number
  renaming: MediaKey | null
  columns: Column[]
  onRename: (key: MediaKey, name: string | null) => void
  /** The last cell on screen, so more can be loaded in time. */
  onSeen: (last: number) => void
  onWidth: (width: number) => void
  /** Who sees the open folder: a file in it with the same people needs no mark of its own. */
  hereShared: MediaShared | null
}

/** Drawn above and below the screen, so a quick scroll finds rows there. */
const MARGIN = 700

function MediaGrid({ grid, boxEl, layout, view, folders, items, total, drops, selection, selecting, cut, current, renaming, columns, onRename, onSeen, onWidth, hereShared }: Props) {
  const [range, setRange] = useState({ first: 0, end: 0 })

  useLayoutEffect(() => {
    const el = grid.current!
    const watch = new ResizeObserver(() => onWidth(el.clientWidth))
    watch.observe(el)
    onWidth(el.clientWidth)
    return () => watch.disconnect()
  }, [grid, onWidth])

  useLayoutEffect(() => {
    let frame = 0
    const look = () => {
      frame = 0
      const top = grid.current?.getBoundingClientRect().top ?? 0
      const next = rowsBetween(layout, -top - MARGIN, -top + window.innerHeight + MARGIN)
      setRange((was) => (was.first === next.first && was.end === next.end ? was : next))
    }
    const soon = () => { frame ||= requestAnimationFrame(look) }
    look()
    window.addEventListener('scroll', soon, { passive: true })
    window.addEventListener('resize', soon)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', soon)
      window.removeEventListener('resize', soon)
    }
  }, [grid, layout])

  const rows = layout.rows.slice(range.first, range.end)
  const last = rows[rows.length - 1]?.to ?? 0
  useEffect(() => { onSeen(last) }, [last, onSeen, items.length])
  // The one the arrow keys are on is always there, so focus has somewhere to be.
  const kept = layout.rows.findIndex((r) => (r.kind === 'files' || r.kind === 'folders') && current >= r.from && current < r.to)
  const drawn = kept >= 0 && (kept < range.first || kept >= range.end) ? [...rows, layout.rows[kept]] : rows

  const shared = (key: MediaKey, index: number) => ({
    dataKey: key, index, view, selecting, columns,
    selected: isSelected(selection, key), faded: cut !== null && isSelected(cut, key), current: index === current, renaming: renaming === key,
    onRename: renaming === key ? (name: string | null) => onRename(key, name) : IGNORE,
  })

  return (
    <div ref={grid} role="grid" aria-label="Files and folders" aria-multiselectable="true" aria-rowcount={layout.rows.length} aria-colcount={layout.columns} className="relative" style={{ height: layout.height }}>
      {drawn.map((row) => {
        const at = { top: row.top, height: row.height }
        if (row.kind === 'title') return <h2 key="title" style={at} className="absolute left-0 flex items-center text-sm font-semibold text-slate-700">Files</h2>
        if (row.kind === 'heading') {
          const { section } = row
          const have = items.slice(section!.start, section!.start + section!.count).filter((i) => isSelected(selection, itemKey(i.itemId))).length
          const state = have === 0 ? 'none' : have === section!.count || (selection.all && have === Math.min(section!.count, items.length - section!.start)) ? 'all' : 'some'
          return (
            <div key={`h${section!.key}`} style={at} className="group absolute left-0 flex items-center gap-1">
              <h2 className="text-sm font-semibold text-slate-700">{section!.label}</h2>
              <button
                type="button" role="checkbox" aria-checked={state === 'some' ? 'mixed' : state === 'all'} aria-label={`Select ${section!.label}, ${section!.count} ${section!.count === 1 ? 'file' : 'files'}`} data-act="day" data-day={section!.key}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-cyan-500 [@media(hover:none)]:opacity-100 ${selecting ? '' : 'opacity-0 group-hover:opacity-100'}`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 ${state === 'none' ? 'border-slate-400 bg-white text-transparent' : 'border-cyan-600 bg-cyan-600 text-white'}`}>
                  {state === 'some' ? <MinusIcon className="h-3.5 w-3.5" aria-hidden="true" /> : <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                </span>
              </button>
            </div>
          )
        }
        const isFolders = row.kind === 'folders'
        const template = view === 'list' ? undefined : `repeat(${isFolders ? layout.folderColumns : layout.columns}, ${isFolders ? layout.folderWidth : layout.tile}px)`
        return (
          <div
            key={`${row.kind}${row.from}`} role="row" style={{ ...at, gridTemplateColumns: template, gridTemplateRows: '100%', columnGap: layout.gap, '--list': listColumns(columns) } as React.CSSProperties}
            className={`absolute inset-x-0 ${view === 'list' ? '[&>*]:[grid-template-columns:var(--list)]' : 'grid'}`}
          >
            {Array.from({ length: row.to - row.from }, (_, n) => {
              const index = row.from + n
              if (isFolders) return <FolderCell key={folders[index].folderId} folder={folders[index]} drop={drops} {...shared(folderKey(folders[index].folderId), index)} />
              const item = items[index - folders.length]
              if (!item) {
                return view === 'list'
                  ? <div key={index} className="flex h-full items-center gap-3 border-b border-slate-100 bg-white px-4"><span className="h-8 w-8 rounded-md bg-slate-200/70" /><span className="h-3 w-40 rounded bg-slate-200/70" /></div>
                  : <div key={index} className="flex h-full flex-col"><span className="block min-h-0 flex-1 rounded-xl bg-slate-200/70" /><span className="mx-1.5 my-3 h-3 w-2/3 rounded bg-slate-200/70" /></div>
              }
              return <FileCell key={item.itemId} item={item} mark={sharedLine(item.shared) !== sharedLine(hereShared)} {...shared(itemKey(item.itemId), index)} />
            })}
          </div>
        )
      })}
      <div ref={boxEl} aria-hidden="true" style={{ display: 'none' }} className="pointer-events-none absolute z-10 rounded-sm border border-cyan-600 bg-cyan-500/15" />
      <span className="sr-only">{total} files and folders</span>
    </div>
  )
}
const IGNORE = () => {}

export default memo(MediaGrid)
