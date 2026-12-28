import { describe, expect, it } from 'vitest'
import { appSchools, appTotals, appVersions, filterAppPeople, reachBySchool, versionLabel } from './observeAppUsers'
import type { AppDevice, AppPerson, AppReachRow } from '@/services/types/observe'

const device = (over: Partial<AppDevice> = {}): AppDevice => ({ platform: 'ios', version: '1.0.5', build: '24', lastUsedAt: '2026-12-28T10:00:00Z', notifications: true, ...over })
const person = (over: Partial<AppPerson> = {}): AppPerson => ({
  id: 'u1', name: 'Tariq Test', email: 'tariq@school.test', school: 'OAKSCHOOL', role: 'TEACHER',
  firstUsedAt: '2026-12-01T10:00:00Z', lastUsedAt: '2026-12-28T10:00:00Z', devices: [device()], ...over,
})
const petra = person({ id: 'u2', name: 'Petra Test', email: 'petra@home.test', role: 'PARENT', school: 'ELMSCHOOL', lastUsedAt: '2026-12-10T10:00:00Z', devices: [device({ platform: 'android', version: '1.0.10', build: null, notifications: false })] })
const both = person({ id: 'u3', name: 'Bo Both', email: 'bo@school.test', devices: [device({ version: null, build: '23', notifications: false }), device({ platform: 'android', version: null, build: null, notifications: false })] })
const people = [person(), petra, both]

describe('observeAppUsers', () => {
  it('filters by name or email, school and role together', () => {
    const ids = (f: Parameters<typeof filterAppPeople>[1]) => filterAppPeople(people, f).map((p) => p.id)
    expect(ids({})).toEqual(['u1', 'u2', 'u3'])
    expect(ids({ q: ' PETRA@ ' })).toEqual(['u2'])
    expect(ids({ school: 'OAKSCHOOL', role: 'TEACHER', q: 'bo' })).toEqual(['u3'])
    expect(ids({ school: 'ELMSCHOOL', role: 'TEACHER' })).toEqual([])
  })

  it('counts a person once, and under each kind of phone they use', () => {
    expect(appTotals(people, '2026-12-27T10:00:00Z')).toEqual({ people: 3, recent: 2, ios: 2, android: 2, notifications: 1 })
    expect(appTotals([], '2026-12-27T10:00:00Z')).toEqual({ people: 0, recent: 0, ios: 0, android: 0, notifications: 0 })
  })

  it('names a version by what is known', () => {
    expect([device(), device({ version: null }), device({ version: null, build: null })].map(versionLabel)).toEqual(['1.0.5', 'build 24', 'not known'])
  })

  it('puts the newest version first (1.0.10 after 1.0.5) and unknown ones last', () => {
    expect(appVersions(people).map((v) => [v.label, v.count])).toEqual([
      ['Android · 1.0.10', 1], ['iPhone / iPad · 1.0.5', 1], ['Android · not known', 1], ['iPhone / iPad · build 23', 1],
    ])
  })

  it('groups reach by school, busiest first, roles in order', () => {
    const row = (school: string, role: string, active: number, onApp: number): AppReachRow => ({ school, schoolName: `${school} name`, role, active, onApp })
    const reach = [row('ELMSCHOOL', 'ADMIN', 2, 1), row('OAKSCHOOL', 'PARENT', 100, 3), row('OAKSCHOOL', 'ADMIN', 4, 4), row('OAKSCHOOL', 'TEACHER', 17, 11)]
    const got = reachBySchool(reach)
    expect(got.map((s) => s.name)).toEqual(['OAKSCHOOL name', 'ELMSCHOOL name'])
    expect(got[0].rows.map((r) => r.role)).toEqual(['ADMIN', 'TEACHER', 'PARENT'])
    expect(reachBySchool(reach, 'ELMSCHOOL')).toHaveLength(1)
    expect(appSchools(people, [reach[0]])).toEqual([{ school: 'ELMSCHOOL', name: 'ELMSCHOOL name' }, { school: 'OAKSCHOOL', name: 'oakschool' }])
  })
})
