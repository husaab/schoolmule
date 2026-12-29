// The Schedule Planner's Must and Prefer rules, read through the generator's own rule helpers.
// A planner rule names things by the planner's ids (teacherIds, classGroupIds, courseIds, roomIds)
// and a window's day by its ISO weekday (`day`). The editor and the sentences work on a setup, so a
// planner rule becomes a SetupRule over a "names setup" built from the planner, and back again.
// Pure: the app copies this file.

import type {
  ClassGroup, PlannerConfig, PlannerRule, PlannerRuleInput, PlannerRuleTarget,
} from '@/services/types/schedulePlanner'
import { courseGroupIds } from './plannerCourses'
import { RULE_KINDS, ruleSentence, type RuleKind } from './timetable/rules'
import type { SetupRule, TimetableSetup } from './timetable/types'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

type SetupKey = keyof SetupRule['target']
type PlannerKey = keyof PlannerRuleTarget

const TARGETS: [SetupKey, PlannerKey][] = [
  ['activityIds', 'courseIds'],
  ['peopleIds', 'teacherIds'],
  ['groupIds', 'classGroupIds'],
  ['placeIds', 'roomIds'],
]

/**
 * The kinds the planner takes. "Not right after a break" is left out: in the planner a break is a
 * block on one day, so that rule is said as a "When lessons can happen" window instead.
 */
export const PLANNER_RULE_KINDS: RuleKind[] = RULE_KINDS.filter((k) => k !== 'avoid_after')

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Every course once, combined courses included, in the planner's group order. */
function coursesOf(classGroups: ClassGroup[]) {
  const seen = new Set<string>()
  return classGroups.flatMap((g) => g.courses ?? []).filter((c) => !seen.has(c.courseId) && seen.add(c.courseId))
}

/** The planner as a setup, for names only: the rule editor's pickers and the rule sentences. */
export function plannerNamesSetup(config: PlannerConfig): TimetableSetup {
  const open = [...config.dayTemplates].filter((d) => d.fillableRanges.length > 0).sort((a, b) => a.dayOfWeek - b.dayOfWeek)
  const isos = open.length ? open.map((d) => d.dayOfWeek) : [1, 2, 3, 4, 5]
  const days = isos.map((iso) => ({
    id: String(iso),
    label: WEEKDAYS[iso - 1] ?? `Day ${iso}`,
    iso,
    ranges: open.find((d) => d.dayOfWeek === iso)?.fillableRanges.map((r) => ({ startMin: r.startMin, endMin: r.endMin })) ?? [],
    breaks: config.fixedBlocks
      .filter((b) => b.dayOfWeek === iso)
      .map((b) => ({
        id: b.fixedBlockId,
        label: b.label,
        startMin: b.startMin,
        endMin: b.endMin,
        ...(b.classGroupIds.length ? { groupIds: [...b.classGroupIds] } : {}),
      })),
  }))
  return {
    version: 1,
    template: 'school',
    defaultMinutes: config.settings.defaultDurationMinutes,
    days,
    groups: config.classGroups.map((g) => ({ id: g.classGroupId, name: g.name })),
    people: config.teachers.map((t) => ({ id: t.plannerTeacherId, name: t.displayName })),
    places: config.rooms.map((r) => ({ id: r.roomId, name: r.name })),
    activities: coursesOf(config.classGroups).map((c) => ({
      id: c.courseId,
      name: c.name,
      groupIds: courseGroupIds(c).filter((id) => config.classGroups.some((g) => g.classGroupId === id)),
      peopleIds: c.assignedTeacherId ? [c.assignedTeacherId] : [...(c.candidateTeacherIds ?? [])],
      ...(c.requiredRoomId ? { placeId: c.requiredRoomId } : {}),
      perWeek: c.sessionsPerWeek,
      ...(c.durationMinutes ? { minutes: c.durationMinutes } : {}),
      maxPerDay: c.maxPerDay,
      ...(c.parallelGroup ? { parallelGroup: c.parallelGroup } : {}),
    })),
    rules: [],
  }
}

/** A window's ISO `day` becomes the names setup's day id, and back. A day id that isn't a weekday
 * number is kept as it is: dropping it would widen the rule to every day. */
function mapWindows(params: Record<string, unknown>, way: 'toSetup' | 'toPlanner'): Record<string, unknown> {
  if (!Array.isArray(params.windows)) return { ...params }
  const windows = params.windows.map((w) => {
    if (!isObject(w)) return w
    const { day, dayId, ...rest } = w
    if (way === 'toSetup') {
      if (typeof day === 'number') return { dayId: String(day), ...rest }
      return dayId !== undefined ? { dayId, ...rest } : rest
    }
    if (typeof dayId === 'string' && /^[1-7]$/.test(dayId)) return { day: Number(dayId), ...rest }
    if (typeof dayId === 'string' && dayId) return { dayId, ...rest }
    return typeof day === 'number' ? { day, ...rest } : rest
  })
  return { ...params, windows }
}

function sourceOf(v: unknown): SetupRule['source'] {
  if (isObject(v) && typeof v.assumed === 'string') return { assumed: v.assumed }
  if (isObject(v) && typeof v.quote === 'string') {
    return {
      quote: v.quote,
      ...(typeof v.file === 'string' ? { file: v.file } : {}),
      ...(typeof v.page === 'number' ? { page: v.page } : {}),
    }
  }
  return { quote: '' }
}

/** A planner rule as the generator's rule editor and sentences take it. */
export function toSetupRule(rule: PlannerRule): SetupRule {
  const target: SetupRule['target'] = {}
  for (const [setupKey, plannerKey] of TARGETS) {
    const ids = strings(rule.target?.[plannerKey])
    if (ids.length) target[setupKey] = ids
  }
  const prefer = rule.strength === 'prefer'
  return {
    id: rule.ruleId,
    kind: rule.kind,
    strength: prefer ? 'prefer' : 'must',
    ...(prefer && typeof rule.weight === 'number' ? { weight: rule.weight } : {}),
    target,
    params: mapWindows(isObject(rule.params) ? rule.params : {}, 'toSetup'),
    source: sourceOf(rule.source),
    text: typeof rule.text === 'string' ? rule.text : '',
  }
}

/** The body POST and PATCH /rules take. A Prefer carries its weight (10 unless set); a Must has none. */
export function toPlannerRuleInput(rule: SetupRule): PlannerRuleInput {
  const target: PlannerRuleTarget = {}
  for (const [setupKey, plannerKey] of TARGETS) {
    const ids = rule.target[setupKey] ?? []
    if (ids.length) target[plannerKey] = [...ids]
  }
  return {
    kind: rule.kind,
    strength: rule.strength,
    ...(rule.strength === 'prefer' ? { weight: rule.weight ?? 10 } : {}),
    target,
    params: mapWindows(rule.params, 'toPlanner'),
    ...(rule.text?.trim() ? { text: rule.text.trim() } : {}),
  }
}

/** The plain sentence for a planner rule, from the names in the planner now. */
export const plannerRuleSentence = (rule: PlannerRule, names: TimetableSetup) => ruleSentence(toSetupRule(rule), names)

export type PlannerRuleProblem = 'sparesOnTeacher'

/** What the planner can't take as a rule. A spares limit belongs on the teacher (Teachers tab). */
export function plannerRuleProblem(rule: SetupRule): PlannerRuleProblem | null {
  if (rule.kind === 'load' && rule.params.maxSparesPerDay !== undefined) return 'sparesOnTeacher'
  return null
}
