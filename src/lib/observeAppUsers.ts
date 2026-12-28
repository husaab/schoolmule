// src/lib/observeAppUsers.ts
// What Observe → App users counts and filters. The page and the app share it.

import type { AppDevice, AppPerson, AppReachRow } from '@/services/types/observe'

/** Activity was first kept on this day, so an earlier first use isn't known. */
export const APP_USAGE_SINCE = 'Nov 27, 2026'
export const APP_STORE_CONSOLE_URL = 'https://appstoreconnect.apple.com'
export const PLAY_CONSOLE_URL = 'https://play.google.com/console'

export const platformLabel = (platform: AppDevice['platform']): string => (platform === 'ios' ? 'iPhone / iPad' : 'Android')

export const versionLabel = (d: Pick<AppDevice, 'version' | 'build'>): string =>
  d.version ?? (d.build ? `build ${d.build}` : 'not known')

export interface AppUserFilter { q?: string; school?: string; role?: string }

export function filterAppPeople(people: AppPerson[], { q = '', school = '', role = '' }: AppUserFilter): AppPerson[] {
  const needle = q.trim().toLowerCase()
  return people.filter(
    (p) =>
      (!school || p.school === school) &&
      (!role || p.role === role) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle)),
  )
}

export interface AppTotals { people: number; recent: number; ios: number; android: number; notifications: number }

/** `from` is the start of the window; someone on both kinds of phone counts under each. */
export function appTotals(people: AppPerson[], from: string): AppTotals {
  const start = new Date(from).getTime()
  const has = (p: AppPerson, test: (d: AppDevice) => boolean) => p.devices.some(test)
  return {
    people: people.length,
    recent: people.filter((p) => new Date(p.lastUsedAt).getTime() >= start).length,
    ios: people.filter((p) => has(p, (d) => d.platform === 'ios')).length,
    android: people.filter((p) => has(p, (d) => d.platform === 'android')).length,
    notifications: people.filter((p) => has(p, (d) => d.notifications)).length,
  }
}

export interface AppVersionCount { key: string; label: string; count: number }

const newestFirst = (a: string, b: string) => b.localeCompare(a, 'en', { numeric: true })

/** People on each version of the app, newest version first, unknown ones last. */
export function appVersions(people: AppPerson[]): AppVersionCount[] {
  const counts = new Map<string, AppVersionCount & { version: string }>()
  for (const { devices } of people) {
    for (const d of devices) {
      const label = `${platformLabel(d.platform)} · ${versionLabel(d)}`
      const row = counts.get(label) ?? { key: label, label, count: 0, version: d.version ?? '' }
      row.count += 1
      counts.set(label, row)
    }
  }
  return [...counts.values()]
    .sort((a, b) => newestFirst(a.version, b.version) || a.label.localeCompare(b.label))
    .map(({ key, label, count }) => ({ key, label, count }))
}

const ROLE_ORDER = ['ADMIN', 'TEACHER', 'PARENT', 'STUDENT']
const ROLE_LABEL: Record<string, string> = { ADMIN: 'Admins', TEACHER: 'Teachers', PARENT: 'Parents', STUDENT: 'Students' }
export const roleLabel = (role: string): string => ROLE_LABEL[role] ?? role.toLowerCase()

export interface AppReachSchool { school: string; name: string; rows: AppReachRow[] }

/** Reach by school, the busiest school first, roles in the usual order. */
export function reachBySchool(reach: AppReachRow[], school = ''): AppReachSchool[] {
  const schools = new Map<string, AppReachSchool>()
  for (const r of reach) {
    if (school && r.school !== school) continue
    const s = schools.get(r.school) ?? { school: r.school, name: r.schoolName, rows: [] }
    s.rows.push(r)
    schools.set(r.school, s)
  }
  const active = (s: AppReachSchool) => s.rows.reduce((n, r) => n + r.active, 0)
  const place = (r: AppReachRow) => (ROLE_ORDER.includes(r.role) ? ROLE_ORDER.indexOf(r.role) : ROLE_ORDER.length)
  return [...schools.values()]
    .map((s) => ({ ...s, rows: [...s.rows].sort((a, b) => place(a) - place(b)) }))
    .sort((a, b) => active(b) - active(a) || a.name.localeCompare(b.name))
}

/** The schools to offer in the filter: everywhere anyone has been, by name. */
export function appSchools(people: AppPerson[], reach: AppReachRow[]): { school: string; name: string }[] {
  const names = new Map<string, string>()
  for (const p of people) names.set(p.school, p.school.toLowerCase())
  for (const r of reach) names.set(r.school, r.schoolName)
  return [...names].map(([school, name]) => ({ school, name })).sort((a, b) => a.name.localeCompare(b.name))
}
