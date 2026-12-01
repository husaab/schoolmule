import { describe, expect, it } from 'vitest'
import type { StaffAccount } from '@/services/types/staff'
import {
  accountOptionLabel,
  defaultSyncSelection,
  homeroomLabel,
  linkableAccounts,
  syncActionLabel,
  syncPayload,
  syncResultMessage,
  syncRows,
  unsyncedTeacherCount,
} from './staffDirectory'

const account = (over: Partial<StaffAccount> = {}): StaffAccount => ({
  userId: 'u1',
  fullName: 'Ms. Test Teacher',
  email: 'teacher@example.test',
  accountRole: 'TEACHER',
  invitePending: false,
  teachingAssignments: [],
  homeroomGrade: null,
  staffRole: 'Teacher',
  linkedStaffId: null,
  emailStaffId: null,
  ...over,
})

describe('staff directory linking', () => {
  it('labels homerooms', () => {
    expect(homeroomLabel('4')).toBe('Grade 4')
    expect(homeroomLabel(5)).toBe('Grade 5')
    expect(homeroomLabel('SK')).toBe('SK')
    expect(homeroomLabel('SK, 4, 5')).toBe('SK, Grade 4 and Grade 5')
    expect(homeroomLabel('')).toBeNull()
    expect(homeroomLabel(null)).toBeNull()
  })

  it('lists accounts without an entry: typed-in matches to link first, then the rest to add', () => {
    const rows = syncRows([
      account({ userId: 'a' }),
      account({ userId: 'b', linkedStaffId: 's1' }),
      account({ userId: 'c', emailStaffId: 's2' }),
      account({ userId: 'd', accountRole: 'ADMIN' }),
    ])
    expect(rows.map((r) => [r.kind, r.account.userId])).toEqual([['link', 'c'], ['add', 'a'], ['add', 'd']])
  })

  it('ticks links and teachers, leaves admins for the office, and sends what is ticked', () => {
    const rows = syncRows([account({ userId: 'a' }), account({ userId: 'c', emailStaffId: 's2' }), account({ userId: 'd', accountRole: 'ADMIN' })])
    const ticked = defaultSyncSelection(rows)
    expect([...ticked].sort()).toEqual(['a', 'c'])
    expect(syncPayload(rows, ticked)).toEqual({ add: ['a'], link: [{ staffId: 's2', userId: 'c' }] })
    expect(syncPayload(rows, new Set(['d']))).toEqual({ add: ['d'], link: [] })
  })

  it('says what a sync will do and did', () => {
    expect(syncActionLabel({ add: ['a', 'b'], link: [{ staffId: 's', userId: 'c' }] })).toBe('Add 2 and link 1')
    expect(syncActionLabel({ add: [], link: [] })).toBe('Nothing selected')
    expect(syncResultMessage({ added: 3, linked: 1 })).toBe('Added 3 staff members and linked 1 entry to its account.')
    expect(syncResultMessage({ added: 1, linked: 0 })).toBe('Added 1 staff member.')
    expect(syncResultMessage({ added: 0, linked: 2 })).toBe('Linked 2 entries to their accounts.')
    expect(syncResultMessage({ added: 0, linked: 0 })).toBe('Everyone was already in the directory.')
  })

  it('nudges about teachers only, and picks only unlinked accounts', () => {
    const accounts = [account({ userId: 'a' }), account({ userId: 'b', linkedStaffId: 's1' }), account({ userId: 'd', accountRole: 'ADMIN' })]
    expect(unsyncedTeacherCount(accounts)).toBe(1)
    expect(linkableAccounts(accounts).map((a) => a.userId)).toEqual(['a', 'd'])
    expect(accountOptionLabel(account({ accountRole: 'ADMIN', invitePending: true }))).toBe('Ms. Test Teacher · Admin (invited)')
  })
})
