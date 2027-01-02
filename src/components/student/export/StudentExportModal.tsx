'use client'
// Students → Export: the students in the list as a spreadsheet, with the
// columns the office ticks. Last time's columns are remembered on this device,
// except the private ones.

import { useEffect, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import Spinner from '@/components/Spinner'
import { EXPORT_FORMATS, columnGroups, exportAction, exportFileName, pickedColumns, startingColumns, whoIsExported, type ExportColumn, type ExportFormat } from '@/lib/studentExport'
import { exportStudents, getExportColumns } from '@/services/studentService'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

interface Props {
  /** The students the page shows now. */
  studentIds: string[]
  total: number
  grade: string
  archived: boolean
  onClose: () => void
}

const savedKey = (userId: string) => `sm.studentExport:${userId}`

const readSaved = (userId: string): string[] | null => {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(savedKey(userId)) ?? 'null')
    return Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : null
  } catch {
    return null
  }
}

const quiet = 'cursor-pointer rounded px-1 text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

export default function StudentExportModal({ studentIds, total, grade, archived, onClose }: Props) {
  const userId = useUserStore((s) => s.user.id) ?? ''
  const notify = useNotificationStore((s) => s.showNotification)
  const [columns, setColumns] = useState<ExportColumn[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    getExportColumns()
      .then((list) => {
        if (!live) return
        setColumns(list)
        setPicked(startingColumns(list, readSaved(userId)))
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [userId, tries])

  const set = (keys: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev)
      keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
      return next
    })

  const save = async () => {
    const keys = pickedColumns(columns ?? [], picked)
    setSaving(true)
    try {
      await exportStudents({ studentIds, columns: keys, format }, exportFileName({ grade, archived, format, today: new Date().toLocaleDateString('en-CA') }))
      try {
        window.localStorage.setItem(savedKey(userId), JSON.stringify(keys))
      } catch {
        // Only the next export's ticks are lost.
      }
      onClose()
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : 'The students couldn’t be exported', 'error')
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} style="w-full max-w-xl">
      <ModalHeader title="Export students" subtitle={whoIsExported(studentIds.length, total, archived)} />
      <ModalBody>
        {failed ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
            The columns couldn’t be loaded.
            <button type="button" className={quiet} onClick={() => { setFailed(false); setTries((n) => n + 1) }}>Try again</button>
          </div>
        ) : !columns ? (
          <div className="flex justify-center py-10"><Spinner size="lg" /></div>
        ) : (
          columnGroups(columns).map((g) => {
            const keys = g.columns.map((c) => c.key)
            const all = keys.every((k) => picked.has(k))
            return (
              <fieldset key={g.id} className="border-b border-line pb-4 last:border-b-0 last:pb-0">
                <legend className="float-left text-sm font-semibold text-slate-900">{g.label}</legend>
                {keys.length > 1 && g.id !== 'private' && (
                  <button type="button" onClick={() => set(keys, !all)} className={`${quiet} float-right`} aria-label={`${all ? 'Clear' : 'Tick'} every column under ${g.label}`}>
                    {all ? 'Clear all' : 'Tick all'}
                  </button>
                )}
                {g.note && <p className="clear-both pt-1 text-sm text-slate-500">{g.note}</p>}
                <div className="clear-both grid gap-x-4 pt-1 sm:grid-cols-3">
                  {g.columns.map((c) => (
                    <label key={c.key} className="flex min-h-10 cursor-pointer items-center gap-2.5 py-1 text-sm text-slate-700 lg:min-h-8">
                      <input
                        type="checkbox"
                        checked={picked.has(c.key)}
                        onChange={(e) => set([c.key], e.target.checked)}
                        className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-accent focus:ring-accent"
                      />
                      <span className="min-w-0 break-words">{c.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )
          })
        )}
      </ModalBody>
      <ModalFooter>
        <Segmented label="Kind of file" options={EXPORT_FORMATS} value={format} onChange={setFormat} disabled={saving} className="mr-auto" />
        <Button variant="secondary" onClick={onClose} disabled={saving} className="max-sm:hidden">Cancel</Button>
        <Button onClick={save} loading={saving} disabled={!columns || picked.size === 0}>{exportAction(studentIds.length)}</Button>
      </ModalFooter>
    </Modal>
  )
}
