import type { TimetableSession, TimetableSetup, TimetableViewKind } from './types'

/** Same identity the Schedule Planner uses for pins, conflicts and grid ids. */
export const sessionKey = (s: Pick<TimetableSession, 'courseId' | 'sessionIndex'>): string => `${s.courseId}:${s.sessionIndex}`

/**
 * Swaps the day and start of two lessons. Each lesson keeps its own length, teacher and room.
 * Returns a new array; unknown keys return the sessions unchanged.
 */
export function swapSessions(sessions: TimetableSession[], aKey: string, bKey: string): TimetableSession[] {
  const a = sessions.find((s) => sessionKey(s) === aKey)
  const b = sessions.find((s) => sessionKey(s) === bKey)
  if (!a || !b || a === b) return sessions.slice()
  return sessions.map((s) => {
    if (s === a) return { ...s, day: b.day, startMin: b.startMin, endMin: b.startMin + (a.endMin - a.startMin) }
    if (s === b) return { ...s, day: a.day, startMin: a.startMin, endMin: a.startMin + (b.endMin - b.startMin) }
    return s
  })
}

/** The lessons that belong to one class, teacher, room or day, in week order. */
export function groupByView(
  sessions: TimetableSession[],
  setup: TimetableSetup,
  view: TimetableViewKind,
  id: string,
): TimetableSession[] {
  const activity = (courseId: string) => setup.activities.find((a) => a.id === courseId)
  const dayIso = setup.days.find((d) => d.id === id)?.iso ?? Number(id)
  const matches = (s: TimetableSession): boolean => {
    switch (view) {
      case 'class':
        // A combined lesson fills every listed group, not only the first.
        return s.classGroupId === id || (activity(s.courseId)?.groupIds.includes(id) ?? false)
      case 'teacher':
        return s.teacherId === id
      case 'room':
        return s.roomId === id || (!s.roomId && activity(s.courseId)?.placeId === id)
      case 'day':
        return s.day === dayIso
    }
  }
  return sessions.filter(matches).sort((x, y) => x.day - y.day || x.startMin - y.startMin)
}
