'use client'

// Sync with staff accounts: every teacher and admin account without a
// directory entry, ready to add in one go. Each added entry follows its
// account (name, email, classes, homeroom stay up to date). An entry the
// office already typed in with the same email is linked instead of doubled.
// Teachers and links start ticked; admins are the office's call.

import React, { useEffect, useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import { getStaffAccounts, syncStaff } from '@/services/staffService'
import type { StaffAccount } from '@/services/types/staff'
import { useNotificationStore } from '@/store/useNotificationStore'
import {
  defaultSyncSelection,
  homeroomLabel,
  syncActionLabel,
  syncPayload,
  syncResultMessage,
  syncRows,
  type SyncRow,
} from '@/lib/staffDirectory'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import { ArrowPathIcon, CheckCircleIcon } from '@heroicons/react/24/outline'

interface StaffSyncModalProps {
  isOpen: boolean
  onClose: () => void
  onSynced: () => void
}

const summary = (a: StaffAccount) => {
  const parts: string[] = [a.staffRole]
  const homeroom = homeroomLabel(a.homeroomGrade)
  if (homeroom) parts.push(`Homeroom ${homeroom}`)
  if (a.teachingAssignments.length) {
    const shown = a.teachingAssignments.slice(0, 3).join(', ')
    const more = a.teachingAssignments.length - 3
    parts.push(more > 0 ? `${shown} +${more} more` : shown)
  }
  return parts.join(' · ')
}

const StaffSyncModal: React.FC<StaffSyncModalProps> = ({ isOpen, onClose, onSynced }) => {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [rows, setRows] = useState<SyncRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let alive = true
    setRows(null)
    setError(null)
    getStaffAccounts()
      .then((res) => {
        if (!alive) return
        if (res.status !== 'success') throw new Error(res.message || 'Couldn’t load staff accounts')
        const next = syncRows(res.data)
        setRows(next)
        setSelected(defaultSyncSelection(next))
      })
      .catch((err) => alive && setError(err instanceof Error && err.message ? err.message : 'Couldn’t load staff accounts'))
    return () => {
      alive = false
    }
  }, [isOpen])

  const payload = useMemo(() => syncPayload(rows ?? [], selected), [rows, selected])
  const links = (rows ?? []).filter((r) => r.kind === 'link')
  const adds = (rows ?? []).filter((r) => r.kind === 'add')
  const allTicked = Boolean(rows?.length) && rows!.every((r) => selected.has(r.account.userId))

  const toggle = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })

  const submit = async () => {
    setSaving(true)
    try {
      const res = await syncStaff(payload)
      if (res.status !== 'success') throw new Error(res.message || 'Couldn’t sync the directory')
      showNotification(syncResultMessage(res.data), 'success')
      onSynced()
      onClose()
    } catch (err) {
      showNotification(err instanceof Error && err.message ? err.message : 'Couldn’t sync the directory', 'error')
    } finally {
      setSaving(false)
    }
  }

  const row = (r: SyncRow) => (
    <li key={r.account.userId}>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
        <input
          type="checkbox"
          checked={selected.has(r.account.userId)}
          onChange={() => toggle(r.account.userId)}
          className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-slate-900">
            {r.account.fullName || r.account.email || 'Unnamed account'}
            {r.account.accountRole === 'ADMIN' && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">Admin</span>
            )}
            {r.account.invitePending && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">Invited</span>
            )}
          </span>
          <span className="block truncate text-xs text-slate-500">{summary(r.account)}</span>
        </span>
      </label>
    </li>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} style="w-full max-w-xl">
      <ModalHeader
        title="Sync with staff accounts"
        subtitle="Add teachers from their accounts. Their name, email, classes and homeroom then stay up to date by themselves."
        icon={ArrowPathIcon}
      />

      <ModalBody className="space-y-5">
        {error ? (
          <p className="text-sm text-rose-700">{error}</p>
        ) : rows === null ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <CheckCircleIcon className="h-8 w-8 text-emerald-500" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-900">Every staff account is in the directory</p>
            <p className="max-w-sm text-sm text-slate-500">New teachers show up here once their account is set up.</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-600">
                Phone numbers and contact hours aren’t copied: add the school’s number for each person afterwards if families should call them.
              </p>
              <button
                type="button"
                onClick={() => setSelected(allTicked ? new Set() : new Set(rows.map((r) => r.account.userId)))}
                className="shrink-0 cursor-pointer text-sm font-medium text-cyan-700 hover:text-cyan-800"
              >
                {allTicked ? 'Clear all' : 'Select all'}
              </button>
            </div>
            {links.length > 0 && (
              <section>
                <h3 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Already listed: link to their account
                </h3>
                <ul>{links.map(row)}</ul>
              </section>
            )}
            {adds.length > 0 && (
              <section>
                <h3 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Not in the directory yet
                </h3>
                <ul>{adds.map(row)}</ul>
              </section>
            )}
          </>
        )}
      </ModalBody>

      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
          {rows?.length === 0 ? 'Close' : 'Cancel'}
        </Button>
        {rows && rows.length > 0 && (
          <Button
            type="button"
            variant="primary"
            onClick={submit}
            loading={saving}
            disabled={payload.add.length + payload.link.length === 0}
          >
            {syncActionLabel(payload)}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}

export default StaffSyncModal
