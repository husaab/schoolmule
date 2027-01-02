import type { RibbonItem, SetupDay } from './types'

/**
 * The shape of one day as a strip: lessons of `defaultMinutes` filled between the day's breaks.
 * Time left over that is too short for a lesson shows as a "Free time" break.
 */
export function dayRibbon(day: Pick<SetupDay, 'ranges' | 'breaks'>, defaultMinutes: number): RibbonItem[] {
  const out: RibbonItem[] = []
  let lessonNo = 0
  const fill = (from: number, to: number) => {
    let cursor = from
    while (defaultMinutes > 0 && cursor + defaultMinutes <= to) {
      lessonNo += 1
      out.push({ kind: 'lesson', label: `Lesson ${lessonNo}`, minutes: defaultMinutes })
      cursor += defaultMinutes
    }
    if (to - cursor > 0) out.push({ kind: 'break', label: 'Free time', minutes: to - cursor })
  }
  for (const range of [...day.ranges].sort((a, b) => a.startMin - b.startMin)) {
    let cursor = range.startMin
    const breaks = day.breaks
      .filter((b) => b.startMin >= range.startMin && b.endMin <= range.endMin && b.endMin > b.startMin)
      .sort((a, b) => a.startMin - b.startMin)
    for (const br of breaks) {
      if (br.startMin < cursor) continue
      fill(cursor, br.startMin)
      out.push({ kind: 'break', label: br.label, minutes: br.endMin - br.startMin })
      cursor = br.endMin
    }
    fill(cursor, range.endMin)
  }
  return out
}
