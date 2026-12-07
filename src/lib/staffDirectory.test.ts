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

  it('ticks an admin who also teaches like a teacher, and nudges about them', () => {
    const rows = syncRows([
      account({ userId: 'e', accountRole: 'ADMIN', isTeachingStaff: true }),
      account({ userId: 'f', accountRole: 'ADMIN', isTeachingStaff: false }),
    ])
    expect([...defaultSyncSelection(rows)]).toEqual(['e'])
    expect(unsyncedTeacherCount(rows.map((r) => r.account))).toBe(1)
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

describe('staff directory list', () => {
  const entry = (over: Record<string, unknown>) => ({ staffId: 's', school: 'X', fullName: 'A', staffRole: 'Teacher', createdAt: '', ...over })

  it('searches name, role, what they teach and homeroom', async () => {
    const { searchStaff } = await import('./staffDirectory')
    const list = [
      entry({ staffId: '1', fullName: 'Ms. Rana Saleh', teachingAssignments: ['Grade 4 Math'], homeroomGrade: '4' }),
      entry({ staffId: '2', fullName: 'Omar Haddad', staffRole: 'Principal' }),
      entry({ staffId: '3', fullName: 'Test SK', homeroomGrade: 'SK' }),
    ]
    expect(searchStaff(list, 'math').map((m) => m.staffId)).toEqual(['1'])
    expect(searchStaff(list, 'principal').map((m) => m.staffId)).toEqual(['2'])
    expect(searchStaff(list, 'grade 4').map((m) => m.staffId)).toEqual(['1'])
    expect(searchStaff(list, 'sk').map((m) => m.staffId)).toEqual(['3'])
    expect(searchStaff(list, '  ')).toHaveLength(3)
  })

  it('counts people and how many follow an account', async () => {
    const { directoryCountLine } = await import('./staffDirectory')
    expect(directoryCountLine([entry({}), entry({ userId: 'u' })])).toBe('2 people, 1 following a staff account')
    expect(directoryCountLine([entry({ userId: 'u' }), entry({ userId: 'v' }), entry({})])).toBe('3 people, 2 following their staff accounts')
    expect(directoryCountLine([entry({})])).toBe('1 person')
  })
})
