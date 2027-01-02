import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  buildFeed,
  dayKeyLabel,
  dayLabel,
  emailAudienceKind,
  emailCheckboxText,
  emailedLabel,
  itemEmailReach,
  whoGetsEmailsCounts,
  noticeHeadline,
  noticeMeta,
  postByline,
  resolveAuthor,
  seenChips,
  upcomingLabel,
} from './classStream'
import type { AnnouncementItem } from '@/services/types/announcement'
import type { StreamNotice } from '@/services/types/classroom'

// A date names its year only outside the current one, so the tests keep to 2026.
beforeAll(() => { vi.useFakeTimers({ now: new Date('2026-10-20T16:00:00Z') }) })
afterAll(() => { vi.useRealTimers() })

const post = (id: string, publishedAt: string, extra: Partial<AnnouncementItem> = {}): AnnouncementItem => ({
  announcementId: id,
  scope: 'class',
  classId: 'c1',
  classSubject: 'Science',
  classGrade: '5',
  grade: null,
  scopeLabel: 'Gr 5 Science',
  title: `Post ${id}`,
  body: 'Body',
  authorId: 'u1',
  authorName: 'Amal Haddad',
  authorRole: 'TEACHER',
  publishedAt,
  pinnedUntil: null,
  isPinned: false,
  editedAt: null,
  attachmentCount: 0,
  read: true,
  canEdit: true,
  ackRequested: false,
  acked: false,
  ackedAt: null,
  ...extra,
})

const notice = (id: string, postedAt: string, extra: Partial<StreamNotice> = {}): StreamNotice => ({
  itemId: id,
  kind: 'assignment',
  title: `Item ${id}`,
  postedAt,
  dueAt: null,
  ...extra,
})

// The posts below are from October 2026: a date in another year says its year.
beforeAll(() => void vi.useFakeTimers({ now: new Date('2026-10-20T16:00:00Z'), toFake: ['Date'] }))
afterAll(() => void vi.useRealTimers())

describe('buildFeed', () => {
  it('interleaves posts and notices newest first', () => {
    const feed = buildFeed(
      [post('p1', '2026-10-12T15:00:00Z'), post('p2', '2026-10-08T15:00:00Z')],
      [notice('n1', '2026-10-13T15:00:00Z'), notice('n2', '2026-10-10T15:00:00Z')],
    )
    expect(feed.map((e) => e.key)).toEqual(['notice:n1', 'post:p1', 'notice:n2', 'post:p2'])
  })

  it('keeps pinned posts first, whatever their age, newest first among them', () => {
    const feed = buildFeed(
      [
        post('old-pin', '2026-09-01T15:00:00Z', { isPinned: true }),
        post('p1', '2026-10-12T15:00:00Z'),
        post('new-pin', '2026-09-20T15:00:00Z', { isPinned: true }),
      ],
      [notice('n1', '2026-10-13T15:00:00Z')],
    )
    expect(feed.map((e) => e.key)).toEqual(['post:new-pin', 'post:old-pin', 'notice:n1', 'post:p1'])
  })

  it('puts a post before a notice posted at the same moment', () => {
    const feed = buildFeed([post('p1', '2026-10-12T15:00:00Z')], [notice('n1', '2026-10-12T15:00:00Z')])
    expect(feed.map((e) => e.key)).toEqual(['post:p1', 'notice:n1'])
  })

  it('is empty with nothing to show, and works without notices', () => {
    expect(buildFeed([], [])).toEqual([])
    expect(buildFeed([post('p1', '2026-10-12T15:00:00Z')], []).map((e) => e.key)).toEqual(['post:p1'])
  })

  it('does not reorder its input', () => {
    const posts = [post('a', '2026-10-01T15:00:00Z'), post('b', '2026-10-05T15:00:00Z')]
    buildFeed(posts, [])
    expect(posts.map((p) => p.announcementId)).toEqual(['a', 'b'])
  })
})

describe('emailedLabel', () => {
  it('says not emailed for a post made without email, whoever is in the class', () => {
    expect(emailedLabel(false, { students: 22, guardians: 31 })).toBe('not emailed')
  })
  it('names who the class can be emailed today', () => {
    expect(emailedLabel(true, { students: 22, guardians: 31 })).toBe('emailed to students and parents')
    expect(emailedLabel(undefined, { students: 22, guardians: 31 })).toBe('emailed to students and parents')
    expect(emailedLabel(true, { students: 0, guardians: 31 })).toBe('emailed to parents')
    expect(emailedLabel(true, { students: 22, guardians: 0 })).toBe('emailed to students')
    expect(emailedLabel(true, { students: 0, guardians: 0 })).toBe('emailed')
  })
})

describe('postByline', () => {
  it('reads "date · emailed to …", plus edited once the words changed', () => {
    const audience = { students: 22, guardians: 31 }
    expect(postByline(post('p', '2026-10-12T16:00:00Z'), audience)).toBe('Oct 12 · emailed to students and parents')
    expect(postByline(post('p', '2026-10-12T16:00:00Z', { editedAt: '2026-10-13T16:00:00Z' }), audience)).toBe(
      'Oct 12 · emailed to students and parents · edited',
    )
    expect(postByline(post('p', '2026-10-12T16:00:00Z', { sendEmail: false }), audience)).toBe('Oct 12 · not emailed')
  })
})

describe('resolveAuthor', () => {
  const teachers = [
    { userId: 'u1', role: 'lead' as const, avatar: { style: 'hijab' as const, skin: 1 as const, bg: 2 as const }, photoUrl: null },
    { userId: 'u2', role: 'co' as const, avatar: null, photoUrl: 'https://example.com/u2.jpg' },
  ]
  it('reads the lead teacher without a tag', () => {
    expect(resolveAuthor('u1', teachers)).toEqual({ avatar: teachers[0].avatar, photoUrl: null, coTeacher: false })
  })
  it('tags a co-teacher and carries their photo', () => {
    expect(resolveAuthor('u2', teachers)).toEqual({ avatar: null, photoUrl: 'https://example.com/u2.jpg', coTeacher: true })
  })
  it('gives anyone else (an admin, a removed author) the neutral avatar', () => {
    expect(resolveAuthor('u9', teachers)).toEqual({ avatar: null, photoUrl: null, coTeacher: false })
    expect(resolveAuthor(null, teachers)).toEqual({ avatar: null, photoUrl: null, coTeacher: false })
  })
  it("gives an author who isn't one of the class's teachers (an admin) the post's own picture", () => {
    const own = { avatar: { style: 'kufi' as const, skin: 3 as const, bg: 1 as const }, photoUrl: 'https://example.com/admin.jpg' }
    expect(resolveAuthor('u9', teachers, own)).toEqual({ ...own, coTeacher: false })
    // A class teacher's header photo still wins (it is the fresher one).
    expect(resolveAuthor('u2', teachers, own)).toEqual({ avatar: null, photoUrl: 'https://example.com/u2.jpg', coTeacher: true })
  })
})

describe('seenChips', () => {
  it('shows parents, students and Got it, each saying whom', () => {
    const chips = seenChips(
      post('p', '2026-10-12T16:00:00Z', {
        seenCount: 26,
        audienceCount: 31,
        studentSeenCount: 18,
        studentAudienceCount: 22,
        ackRequested: true,
        ackCount: 21,
      }),
    )
    expect(chips).toEqual([
      { kind: 'parents', text: 'Seen by 26 of 31 parents' },
      { kind: 'students', text: 'Seen by 18 of 22 students' },
      { kind: 'ack', text: 'Got it · 21' },
    ])
  })
  it('leaves out the student chip when no student login can read the post, and Got it when not asked for', () => {
    const chips = seenChips(post('p', '2026-10-12T16:00:00Z', { seenCount: 0, audienceCount: 1, studentAudienceCount: 0 }))
    expect(chips).toEqual([{ kind: 'parents', text: 'Seen by 0 of 1 parent' }])
  })
  it('is empty when nobody can read the post', () => {
    expect(seenChips(post('p', '2026-10-12T16:00:00Z'))).toEqual([])
  })
})

describe('notices', () => {
  it('headlines each kind of classwork', () => {
    expect(noticeHeadline('assignment')).toBe('New assignment')
    expect(noticeHeadline('quiz')).toBe('New quiz')
    expect(noticeHeadline('material')).toBe('New material')
    expect(noticeHeadline('assessment')).toBe('New assessment')
  })
  it('reads "date · due … · n of total turned in"', () => {
    expect(
      noticeMeta(notice('n', '2026-10-13T16:00:00Z', { dueAt: '2026-10-16T14:00:00Z', turnedInCount: 12, total: 22 })),
    ).toBe('Oct 13 · due Fri, Oct 16 · 12 of 22 turned in')
  })
  it('drops what the work does not have', () => {
    expect(noticeMeta(notice('n', '2026-10-13T16:00:00Z', { turnedInCount: 0, total: 22 }))).toBe('Oct 13 · 0 of 22 turned in')
    expect(noticeMeta(notice('n', '2026-10-13T16:00:00Z', { dueAt: '2026-10-16T14:00:00Z' }))).toBe('Oct 13 · due Fri, Oct 16')
    expect(noticeMeta(notice('n', '2026-10-13T16:00:00Z', { kind: 'material', turnedInCount: 0, total: 22 }))).toBe('Oct 13')
  })
  it('reads a late-evening due time on the Toronto calendar', () => {
    // 11:59 pm Toronto on Oct 16 is Oct 17 in UTC.
    expect(dayLabel('2026-10-17T03:59:00Z')).toBe('Fri, Oct 16')
  })
})

describe('upcomingLabel', () => {
  it('marks due work, in-class dates and plain dates', () => {
    expect(upcomingLabel({ date: '2026-10-16', dueAt: '2026-10-16T14:00:00Z', inClass: false })).toBe('Due Fri, Oct 16')
    expect(upcomingLabel({ date: '2026-10-23', dueAt: null, inClass: true })).toBe('Fri, Oct 23 · in class')
    expect(upcomingLabel({ date: '2026-10-21', dueAt: null, inClass: false })).toBe('Wed, Oct 21')
  })
  it('formats a calendar date without a time zone shift', () => {
    expect(dayKeyLabel('2026-01-01')).toBe('Thu, Jan 1')
  })
})

describe('who gets emails', () => {
  it('classifies the audience', () => {
    expect(emailAudienceKind({ students: 22, guardians: 31 })).toBe('both')
    expect(emailAudienceKind({ students: 0, guardians: 31 })).toBe('parents')
    expect(emailAudienceKind({ students: 22, guardians: 0 })).toBe('students')
    expect(emailAudienceKind({ students: 0, guardians: 0 })).toBe('none')
  })
  it('words the composer checkbox for each case', () => {
    expect(emailCheckboxText({ students: 22, guardians: 31 })).toBe('Email students and parents · 22 students, 31 parents')
    expect(emailCheckboxText({ students: 1, guardians: 1 })).toBe('Email students and parents · 1 student, 1 parent')
    expect(emailCheckboxText({ students: 0, guardians: 31 })).toBe('Email parents · 31 parents')
    expect(emailCheckboxText({ students: 22, guardians: 0 })).toBe('Email students · 22 students')
    expect(emailCheckboxText({ students: 0, guardians: 0 })).toBe('Email students and parents · no one has an email on file yet')
    // Nothing to count yet (no one picked, or the count is loading): no numbers, and no claim that no one has an email.
    expect(emailCheckboxText(null)).toBe('Email students and parents')
  })
})

describe('email reach (smoke S4: counts match who actually gets email)', () => {
  it('never says "all 1" or counts a roster it does not email', () => {
    expect(whoGetsEmailsCounts({ students: 1, guardians: 6 })).toEqual({ students: '1 student', guardians: '6 parents' })
    expect(whoGetsEmailsCounts({ students: 0, guardians: 2 })).toEqual({ students: null, guardians: '2 parents' })
  })

  it('an item email counts only the students who sign in', () => {
    expect(itemEmailReach({ audience: 'all', chosen: 0, roster: 6, emailable: 1 })).toBe('1 of 6 students, those who sign in')
    expect(itemEmailReach({ audience: 'all', chosen: 0, roster: 6, emailable: 6 })).toBe('all 6 students')
    expect(itemEmailReach({ audience: 'all', chosen: 0, roster: 1, emailable: 1 })).toBe('1 student')
    expect(itemEmailReach({ audience: 'all', chosen: 0, roster: 6, emailable: 0 })).toBe('no student signs in yet, so no email goes out')
  })

  it('says no count while it is unknown, rather than the roster', () => {
    expect(itemEmailReach({ audience: 'all', chosen: 0, roster: 6, emailable: null })).toBeNull()
    expect(itemEmailReach({ audience: 'some', chosen: 2, roster: 6, emailable: null })).toBe('2 chosen')
  })

  it('a pick says it reaches those of them who sign in', () => {
    expect(itemEmailReach({ audience: 'some', chosen: 2, roster: 6, emailable: 1 })).toBe('2 chosen, those who sign in')
    expect(itemEmailReach({ audience: 'some', chosen: 2, roster: 6, emailable: 6 })).toBe('2 chosen')
  })
})
