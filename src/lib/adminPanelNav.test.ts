import { describe, it, expect } from 'vitest'
import { ADMIN_PANEL_GROUPS, adminPanelNavFor } from './adminPanelNav'
import { PERMISSIONS, TEACHER_DEFAULT, canOpenPath, type AccessUser } from './permissions'

const OFFICE_STAFF = [
  'students', 'report_cards', 'attendance.daily', 'attendance.classes', 'staff_attendance', 'users',
  'messages.all', 'announcements.school', 'school_setup', 'scheduling', 'bells', 'forms', 'shop',
]

const fullAdmin: AccessUser = { role: 'ADMIN', isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null, teachesClasses: false }
const officeStaffTestUser: AccessUser = { role: 'ADMIN', isFullAdmin: false, permissions: OFFICE_STAFF, accessRole: { id: 'r1', name: 'Office Staff' }, teachesClasses: false }
const teacher: AccessUser = { role: 'TEACHER', isFullAdmin: false, permissions: [...TEACHER_DEFAULT], accessRole: null, teachesClasses: true }
const restricted = (permissions: string[]): AccessUser => ({ role: 'ADMIN', isFullAdmin: false, permissions, accessRole: { id: 'r', name: 'Custom' }, teachesClasses: false })

const labels = (user: AccessUser) => adminPanelNavFor(user).groups.map((g) => [g.label, g.items.map((i) => i.label)])

describe('adminPanelNavFor', () => {
  it('gives a full admin everything, Roles included', () => {
    const nav = adminPanelNavFor(fullAdmin, { highSchool: true })
    expect(nav.show).toBe(true)
    expect(nav.overview).toBe(true)
    expect(nav.groups.flatMap((g) => g.items.map((i) => i.href))).toContain('/admin-panel/roles')
    expect(nav.groups).toHaveLength(ADMIN_PANEL_GROUPS.length)
  })

  it('gives the Office Staff test user her section 7 tools and no Roles', () => {
    const nav = adminPanelNavFor(officeStaffTestUser)
    expect(nav.show).toBe(true)
    expect(nav.overview).toBe(true)
    expect(labels(officeStaffTestUser)).toEqual([
      ['People', ['Users', 'Staff Directory', 'Student accounts', 'Sign-up page', 'User Approvals', 'Parent Relations', 'All Messages']],
      ['School setup', ['School Settings', 'School Calendar', 'Attendance Settings', 'School Bells', 'School Assets', 'Grading', 'Report Templates', 'Certificate Templates']],
      ['Planning', ['Schedule Planner', 'School Schedule', 'Agenda Editor', 'Parent–Teacher Meetings']],
    ])
  })

  it('has Bring in your lists only for a full admin, and only where the server has it on', () => {
    const setup = (user: AccessUser, on?: boolean) =>
      adminPanelNavFor(user, on === undefined ? undefined : { listImport: on }).groups.find((g) => g.label === 'School setup')?.items.map((i) => i.label) ?? []
    expect(setup(fullAdmin, true)).toContain('Bring in your lists')
    expect(setup(fullAdmin, false)).not.toContain('Bring in your lists')
    // Not known yet: it isn't offered.
    expect(setup(fullAdmin)).not.toContain('Bring in your lists')
    expect(setup(officeStaffTestUser, true)).not.toContain('Bring in your lists')
  })

  it('has Plan and billing only for a full admin whose school pays, and never the way to it otherwise', () => {
    const setup = (user: AccessUser, billing?: boolean) => adminPanelNavFor(user, { billing }).groups.find((g) => g.label === 'School setup')?.items.map((i) => i.label) ?? []
    expect(setup(fullAdmin, true).slice(0, 2)).toEqual(['School Settings', 'Plan and billing'])
    expect(setup(fullAdmin, false)).not.toContain('Plan and billing')
    expect(setup(fullAdmin)).not.toContain('Plan and billing')
    expect(setup(officeStaffTestUser, true)).not.toContain('Plan and billing')
  })

  it('has High school only where the school switched on Grades 9 to 12, for whoever runs its part', () => {
    const tools = (user: AccessUser, highSchool?: boolean) => adminPanelNavFor(user, { highSchool }).groups.find((g) => g.label === 'High school')?.items.map((i) => i.label) ?? null
    expect(tools(fullAdmin)).toBeNull()
    expect(tools(fullAdmin, false)).toBeNull()
    expect(tools(fullAdmin, true)).toEqual(['Courses', 'Course marks'])
    expect(tools(restricted(['classes.manage']), true)).toEqual(['Courses'])
    expect(tools(restricted(['high_school_records']), true)).toEqual(['Course marks'])
    expect(tools(teacher, true)).toBeNull()
  })

  it('the sign-up page is for whoever manages users', () => {
    expect(labels(restricted(['users']))[0]).toEqual(['People', ['Users', 'Staff Directory', 'Student accounts', 'Sign-up page', 'User Approvals', 'Parent Relations']])
    expect(labels(restricted(['school_setup'])).flat(2)).not.toContain('Sign-up page')
  })

  it('drops a group heading with nothing left under it', () => {
    expect(labels(restricted(['messages.all']))).toEqual([
      ['People', ['All Messages']],
      ['Planning', ['School Schedule']],
    ])
  })

  it('has no dropdown for teachers or a forms-only role (School Schedule alone is not a reason)', () => {
    expect(adminPanelNavFor(teacher).show).toBe(false)
    expect(adminPanelNavFor(restricted(['forms'])).show).toBe(false)
    // The Shop has its own sidebar group, like Forms.
    expect(adminPanelNavFor(restricted(['shop'])).show).toBe(false)
    expect(adminPanelNavFor({ role: 'PARENT', isFullAdmin: true, permissions: [...PERMISSIONS] }).show).toBe(false)
  })

  it('every item it can show is a page the router lets the user stay on', () => {
    for (const user of [fullAdmin, officeStaffTestUser, teacher, restricted(['users']), restricted(['scheduling'])]) {
      for (const g of adminPanelNavFor(user).groups) for (const i of g.items) expect(canOpenPath(i.href, user), i.href).toBe(true)
    }
  })
})
