// Users → Add people: what each person needs, what is sent, and what is said afterwards.
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { ParentInviteStatus, ParentOnFile } from '@/services/types/adminUser'
import { blockedText, inviteRequest, isBlank, keepAsContact, newPerson, onFileDone, onFileLine, personName, problemsOf, relationOf, sendEach, type Person } from './addPeople'

const person = (id: number, over: Partial<Person> = {}) => newPerson(id, { firstName: 'Rania', lastName: 'Testman', email: `rania${id}@example.test`, ...over })

describe('what a person needs', () => {
  const ask = (p: Person, kind: 'staff' | 'parents' = 'staff', others: Person[] = [], children = 0) => problemsOf(p, kind, [p, ...others], children)

  it('a name and an email are enough for staff', () => {
    expect(ask(person(1))).toEqual({})
    expect(Object.keys(ask(newPerson(1)))).toEqual(['firstName', 'lastName', 'email'])
    expect(ask(person(1, { email: 'rania@example' }))).toEqual({ email: 'This isn’t a whole email address.' })
    expect(ask(person(1, { phone: '12' })).phone).toMatch(/full phone number/)
  })

  it('one email is one person, whatever its capitals', () => {
    const twin = person(2, { email: ' RANIA1@example.test ' })
    expect(ask(person(1), 'staff', [twin]).email).toMatch(/Two people here/)
    expect(ask(twin, 'staff', [person(1)]).email).toMatch(/Two people here/)
  })

  it('a parent without an email is a contact, and only a child’s', () => {
    const contact = person(1, { email: '', relation: 'Mother' })
    expect(ask(contact, 'parents', [], 1)).toEqual({})
    expect(ask(contact, 'parents').email).toMatch(/choose a child/)
  })

  it('a parent is something to the children who were chosen', () => {
    expect(ask(person(1), 'parents')).toEqual({})
    expect(ask(person(1), 'parents', [], 2)).toEqual({ relation: 'Choose what they are to the child.' })
    expect(ask(person(1, { relation: 'Other', otherRelation: ' ' }), 'parents', [], 2)).toEqual({ relation: 'Say what they are to the child.' })
    expect(relationOf(person(1, { relation: 'Other', otherRelation: ' Aunt ' }))).toBe('Aunt')
  })

  it('a spare row is left alone; choosing a role isn’t typing', () => {
    expect(isBlank(newPerson(1, { role: 'ADMIN', email: ' ' }))).toBe(true)
    expect(isBlank(newPerson(1, { phone: '4' }))).toBe(false)
  })
})

describe('what the server is asked', () => {
  const typed = person(1, { firstName: ' Rania ', email: ' rania@example.test ', phone: '416-555-0100' })
  const base = { firstName: 'Rania', lastName: 'Testman', email: 'rania@example.test', phone: '416-555-0100' }

  it('a teacher, and an administrator only from a full admin', () => {
    expect(inviteRequest(typed, 'staff', [], true)).toEqual({ ...base, role: 'TEACHER', honorific: null })
    const admin = { ...typed, role: 'ADMIN' as const, honorific: 'Dr.' as const, alsoTeaches: true, accessRoleId: 'r1' }
    expect(inviteRequest(admin, 'staff', [], true)).toEqual({ ...base, role: 'ADMIN', honorific: 'Dr.', accessRoleId: 'r1', alsoTeaches: true })
    expect(inviteRequest(admin, 'staff', [], false)).toEqual({ ...base, role: 'TEACHER', honorific: 'Dr.' })
    // Made a teacher again after "Also teaches" was ticked.
    expect(inviteRequest({ ...admin, role: 'TEACHER' }, 'staff', [], true)).not.toHaveProperty('alsoTeaches')
  })

  it('a parent with their children, and none of the staff’s fields', () => {
    const parent = { ...typed, relation: 'Mother', honorific: 'Ms.' as const, role: 'ADMIN' as const }
    expect(inviteRequest(parent, 'parents', ['c1', 'c2'], true)).toEqual({ ...base, role: 'PARENT', children: [{ studentId: 'c1', relation: 'Mother' }, { studentId: 'c2', relation: 'Mother' }] })
    expect(inviteRequest(parent, 'parents', [], true)).toEqual({ ...base, role: 'PARENT' })
  })
})

describe('sending them one after another', () => {
  const three = [person(1), person(2), person(3)]
  const run = async (send: (p: Person) => Promise<{ text: string }>) => {
    const done: number[] = []
    const calls = vi.fn(send)
    return { failed: await sendEach(three, calls, (so) => done.push(so.id), 0), done, calls: calls.mock.calls.length }
  }

  it('says how each one went, by name', async () => {
    const said: unknown[] = []
    expect(await sendEach([person(1)], async () => ({ text: 'Invite sent' }), (so) => said.push(so), 0)).toEqual([])
    expect(said).toEqual([{ id: 1, name: 'Rania Testman', text: 'Invite sent' }])
    expect(personName(newPerson(1, { firstName: ' Rania ' }))).toBe('Rania')
  })

  it('one that is refused doesn’t stop the others', async () => {
    const got = await run(async (p) => { if (p.id === 2) throw new ApiError('An account with this email already exists', { status: 409 }); return { text: 'ok' } })
    expect(got).toEqual({ failed: [{ id: 2, message: 'An account with this email already exists' }], done: [1, 3], calls: 3 })
  })

  it('no connection, or today’s limit, stops them, and the rest stay on the form', async () => {
    const lost = await run(async (p) => { if (p.id === 2) throw new TypeError('Failed to fetch'); return { text: 'ok' } })
    expect(lost.failed).toEqual([{ id: 2, message: expect.stringMatching(/can’t tell if this went through\. Look for them in Users/) }, { id: 3, message: 'Not sent yet.' }])
    expect([lost.done, lost.calls]).toEqual([[1], 2])
    const full = await run(async () => { throw new ApiError('Your school has sent all its invites for today.', { status: 429 }) })
    expect(full).toMatchObject({ failed: [{ id: 1, message: 'Your school has sent all its invites for today.' }, { id: 2 }, { id: 3 }], calls: 1 })
  })
})

describe('parents on the student files', () => {
  const onFile = (blocked: ParentOnFile['blocked'] = null): ParentOnFile => ({ email: 'r@example.test', name: 'Rania Testman', hasAccount: false, blocked, children: [{ name: 'Amina Testman', grade: '4' }] })

  it('counts the ones who can be invited', () => {
    expect(onFileLine([onFile()])).toBe('1 parent on your student files isn’t on SchoolMule yet.')
    expect(onFileLine([onFile(), onFile(), onFile('TAKEN')])).toBe('2 parents on your student files aren’t on SchoolMule yet.')
    expect(onFileLine([onFile('CLOSED')])).toBeNull()
  })

  it('has a reason for each one who can’t', () => {
    const reasons = (['TAKEN', 'STUDENT', 'CLOSED', 'NEW_STAFF', 'OTHER_NAME'] as const).map(blockedText)
    expect(new Set(reasons).size).toBe(5)
  })

  it('says how it went, and what is left to do', () => {
    const after = (statuses: ParentInviteStatus[], notReached = 0) => onFileDone(statuses.map((status) => ({ status })), notReached)
    expect(after(['invited', 'invited', 'linked'])).toEqual({ text: '2 invites sent. 1 parent who already had an account was linked to their children.', bad: false })
    expect(after(['invited', 'not_sent'])).toMatchObject({ text: expect.stringMatching(/^1 invite sent\. 1 account was made, but the email didn’t go out/), bad: true })
    expect(after(['invited', 'full', 'full'], 10)).toEqual({ text: '1 invite sent. Your school has reached today’s limit on invites. The other 12 can go out tomorrow.', bad: true })
    expect(after(['invited', 'failed'], 3)).toEqual({ text: '1 invite sent. 4 invites didn’t go out. Try again in a few minutes: nobody gets two.', bad: true })
    expect(after(['skipped'])).toEqual({ text: 'Everyone here was invited already.', bad: false })
  })
})

describe('a parent without an email', () => {
  const family = [{ studentId: 'c1', name: 'Amina Testman' }, { studentId: 'c2', name: 'Omar Testman' }]
  const contact = person(1, { email: '', relation: 'Mother', phone: '416-555-0100' })
  const keep = async (answers: Record<string, unknown>) => {
    const asked: unknown[] = []
    const so = await keepAsContact(contact, family, async (body) => {
      asked.push(body)
      const answer = answers[body.studentId]
      if (answer) throw answer
      return { status: 'success', data: {} } as never
    }).catch((err: unknown) => err)
    return { so, asked }
  }
  const lost = new TypeError('Failed to fetch')

  it('is a contact of each child', async () => {
    const { so, asked } = await keep({})
    expect(so).toEqual({ text: 'Added as a contact' })
    const same = { relation: 'Mother', parentId: null, parentName: 'Rania Testman', parentEmail: null, parentNumber: '416-555-0100' }
    expect(asked).toEqual([{ studentId: 'c1', ...same }, { studentId: 'c2', ...same }])
  })

  it('one child refused is said, and the person isn’t tried again as a whole', async () => {
    expect((await keep({ c2: new ApiError('No such student', { status: 404 }) })).so).toEqual({ text: 'Added 1 of 2. Omar Testman: No such student. Add the rest in Parent Relations.', warn: true })
    expect((await keep({ c1: new ApiError('No', { status: 400 }), c2: new ApiError('No', { status: 400 }) })).so).toMatchObject({ message: 'Amina Testman, Omar Testman: No' })
  })

  it('a lost connection never reads as “not added”, and nothing more is asked', async () => {
    const first = await keep({ c1: lost })
    expect([first.so, first.asked.length]).toEqual([lost, 1])
    expect((await keep({ c2: lost })).so).toEqual({ text: expect.stringMatching(/^Added for Amina Testman, and then we lost the connection/), warn: true })
    expect(await sendEach([contact], async () => { throw lost }, () => {}, 0)).toEqual([{ id: 1, message: expect.stringMatching(/Look for them in Parent Relations/) }])
  })
})
