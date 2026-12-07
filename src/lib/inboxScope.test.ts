import { describe, it, expect } from 'vitest'
import { PERMISSIONS, TEACHER_DEFAULT, type AccessUser } from './permissions'
import { defaultInboxScope, hasInboxScopeChoice, inboxScopeOf, inboxScopeParam } from './inboxScope'

const fullAdmin: AccessUser = { role: 'ADMIN', isFullAdmin: true, permissions: [...PERMISSIONS], isTeachingStaff: false }
const teachingAdmin: AccessUser = { ...fullAdmin, isTeachingStaff: true }
const teacher: AccessUser = { role: 'TEACHER', isFullAdmin: false, permissions: [...TEACHER_DEFAULT], isTeachingStaff: true }
const office: AccessUser = { role: 'ADMIN', isFullAdmin: false, permissions: ['messages.all', 'users'], isTeachingStaff: false }

describe('inbox scope', () => {
  it('is a choice only for someone who sees every conversation', () => {
    expect(hasInboxScopeChoice(fullAdmin)).toBe(true)
    expect(hasInboxScopeChoice(office)).toBe(true)
    expect(hasInboxScopeChoice(teacher)).toBe(false)
    expect(inboxScopeOf(teacher, 'school')).toBeUndefined()
  })

  it('opens an admin who teaches on their own threads, everyone else on the whole school', () => {
    expect(defaultInboxScope(teachingAdmin)).toBe('mine')
    expect(defaultInboxScope(fullAdmin)).toBe('school')
    expect(defaultInboxScope(office)).toBe('school')
    expect(inboxScopeOf(teachingAdmin, null)).toBe('mine')
    expect(inboxScopeOf(fullAdmin, '')).toBe('school')
    expect(inboxScopeOf(fullAdmin, 'bogus')).toBe('school')
  })

  it('keeps the URL choice, and writes only a non-default one', () => {
    expect(inboxScopeOf(teachingAdmin, 'school')).toBe('school')
    expect(inboxScopeOf(office, 'mine')).toBe('mine')
    expect(inboxScopeParam(teachingAdmin, 'mine')).toBeNull()
    expect(inboxScopeParam(teachingAdmin, 'school')).toBe('school')
    expect(inboxScopeParam(fullAdmin, 'school')).toBeNull()
    expect(inboxScopeParam(fullAdmin, 'mine')).toBe('mine')
  })
})
