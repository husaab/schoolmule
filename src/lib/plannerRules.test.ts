import { describe, expect, it } from 'vitest'
import {
  PLANNER_RULE_KINDS, plannerNamesSetup, plannerRuleProblem, plannerRuleSentence, toPlannerRuleInput, toSetupRule,
} from './plannerRules'
import { newRule, ruleProblem } from './timetable/rules'
import type { PlannerConfig, PlannerRule } from '@/services/types/schedulePlanner'

const config = (): PlannerConfig => ({
  settings: { defaultDurationMinutes: 40, snapMinutes: 5 },
  teachers: [
    { plannerTeacherId: 't1', school: 'S', displayName: 'Test Teacher', isFullTime: true, allowedDays: [1, 2, 3, 4, 5], excludedWindows: [] },
    { plannerTeacherId: 't2', school: 'S', displayName: 'Other Teacher', isFullTime: true, allowedDays: [1, 2, 3, 4, 5], excludedWindows: [] },
  ],
  rooms: [{ roomId: 'gym', school: 'S', name: 'Gym' }],
  classGroups: [
    {
      classGroupId: 'g4', school: 'S', name: 'Grade 4', sortOrder: 0,
      courses: [
        { courseId: 'c-math4', classGroupId: 'g4', name: 'Math', sessionsPerWeek: 5, maxPerDay: 1, assignedTeacherId: 't1', candidateTeacherIds: [] },
        { courseId: 'c-pe', classGroupId: 'g4', classGroupIds: ['g4', 'g5'], name: 'Gym', sessionsPerWeek: 2, maxPerDay: 1, candidateTeacherIds: ['t2'], requiredRoomId: 'gym' },
      ],
    },
    {
      classGroupId: 'g5', school: 'S', name: 'Grade 5', sortOrder: 1,
      courses: [
        { courseId: 'c-math5', classGroupId: 'g5', name: 'Math', sessionsPerWeek: 5, maxPerDay: 1, durationMinutes: 50, assignedTeacherId: 't1', candidateTeacherIds: [], parallelGroup: 'Options' },
      ],
    },
  ],
  dayTemplates: [
    { dayOfWeek: 3, fillableRanges: [{ startMin: 510, endMin: 900 }] },
    { dayOfWeek: 1, fillableRanges: [{ startMin: 510, endMin: 900 }] },
    { dayOfWeek: 6, fillableRanges: [] },
  ],
  fixedBlocks: [
    { fixedBlockId: 'lunch-mon', classGroupIds: [], label: 'Lunch', dayOfWeek: 1, startMin: 685, endMin: 725 },
  ],
  periodRules: [],
})

const plannerRule = (over: Partial<PlannerRule> = {}): PlannerRule => ({
  ruleId: 'r1',
  kind: 'availability',
  strength: 'must',
  weight: null,
  target: { teacherIds: ['t1'] },
  params: { mode: 'never', windows: [{ day: 3, startMin: 510, endMin: 900 }] },
  source: { quote: '' },
  text: 'old words',
  ...over,
})

describe('plannerNamesSetup', () => {
  it("names everything the planner has, in the planner's own ids", () => {
    const s = plannerNamesSetup(config())
    expect(s.template).toBe('school')
    expect(s.defaultMinutes).toBe(40)
    expect(s.groups).toEqual([{ id: 'g4', name: 'Grade 4' }, { id: 'g5', name: 'Grade 5' }])
    expect(s.people.map((p) => p.name)).toEqual(['Test Teacher', 'Other Teacher'])
    expect(s.places).toEqual([{ id: 'gym', name: 'Gym' }])
    expect(s.activities.map((a) => a.id)).toEqual(['c-math4', 'c-pe', 'c-math5'])
    expect(s.activities[1]).toMatchObject({ groupIds: ['g4', 'g5'], peopleIds: ['t2'], placeId: 'gym', perWeek: 2 })
    expect(s.activities[2]).toMatchObject({ minutes: 50, parallelGroup: 'Options', peopleIds: ['t1'] })
  })

  it('has the open days in week order, each with its breaks', () => {
    const s = plannerNamesSetup(config())
    expect(s.days.map((d) => [d.id, d.label, d.iso])).toEqual([['1', 'Monday', 1], ['3', 'Wednesday', 3]])
    expect(s.days[0].breaks).toEqual([{ id: 'lunch-mon', label: 'Lunch', startMin: 685, endMin: 725 }])
  })

  it('offers Monday to Friday when no school hours are set, so a rule can still name a day', () => {
    const c = config()
    c.dayTemplates = []
    expect(plannerNamesSetup(c).days.map((d) => d.label)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
  })

  it('lists a combined course once, even when a group lists it too', () => {
    const c = config()
    c.classGroups[1].courses!.push({ ...c.classGroups[0].courses![1] })
    expect(plannerNamesSetup(c).activities.filter((a) => a.id === 'c-pe')).toHaveLength(1)
  })

  it('leaves out a deleted class group that a combined course still names', () => {
    const c = config()
    c.classGroups[0].courses![1].classGroupIds = ['g4', 'g5', 'g-deleted']
    expect(plannerNamesSetup(c).activities[1].groupIds).toEqual(['g4', 'g5'])
  })
})

describe('planner rules as setup rules', () => {
  it("maps the planner's targets and window days onto the setup's", () => {
    const r = toSetupRule(plannerRule({ target: { teacherIds: ['t1'], classGroupIds: ['g4'], courseIds: ['c-pe'], roomIds: ['gym'] } }))
    expect(r.id).toBe('r1')
    expect(r.target).toEqual({ peopleIds: ['t1'], groupIds: ['g4'], activityIds: ['c-pe'], placeIds: ['gym'] })
    expect(r.params.windows).toEqual([{ dayId: '3', startMin: 510, endMin: 900 }])
    expect(r.source).toEqual({ quote: '' })
  })

  it('writes the sentence from the names on screen now, not the stored words', () => {
    expect(plannerRuleSentence(plannerRule(), plannerNamesSetup(config()))).toBe('Test Teacher: not available on Wednesday')
  })

  it('round-trips to the body the backend takes', () => {
    const input = toPlannerRuleInput(toSetupRule(plannerRule()))
    expect(input).toEqual({
      kind: 'availability',
      strength: 'must',
      target: { teacherIds: ['t1'] },
      params: { mode: 'never', windows: [{ day: 3, startMin: 510, endMin: 900 }] },
      text: 'old words',
    })
  })

  it('sends a weight only for a Prefer, 10 unless set', () => {
    const prefer = toSetupRule(plannerRule({ strength: 'prefer', weight: null }))
    expect(toPlannerRuleInput(prefer).weight).toBe(10)
    expect(toPlannerRuleInput({ ...prefer, weight: 25 }).weight).toBe(25)
    expect('weight' in toPlannerRuleInput(toSetupRule(plannerRule({ weight: 40 })))).toBe(false)
  })

  it('drops empty target lists and keeps a window with no day as every day', () => {
    const s = plannerNamesSetup(config())
    const rule = { ...newRule('window', s, 'x'), target: { activityIds: ['c-math4'], peopleIds: [] } }
    const input = toPlannerRuleInput(rule)
    expect(input.target).toEqual({ courseIds: ['c-math4'] })
    expect((input.params.windows as unknown[])[0]).not.toHaveProperty('day')
    expect((input.params.windows as unknown[])[0]).not.toHaveProperty('dayId')
  })

  it('never turns a day it cannot read into every day', () => {
    const r = toSetupRule(plannerRule({ params: { mode: 'never', windows: [{ dayId: 'wed', startMin: 510, endMin: 900 }] } }))
    expect(toPlannerRuleInput(r).params.windows).toEqual([{ dayId: 'wed', startMin: 510, endMin: 900 }])
  })

  it('reads a rule with no source, text or target', () => {
    const r = toSetupRule({ ruleId: 'r9', kind: 'spread', strength: 'prefer', target: {}, params: { maxPerDay: 1 } } as PlannerRule)
    expect(r).toMatchObject({ source: { quote: '' }, text: '', target: {}, strength: 'prefer' })
    expect(ruleProblem(r, plannerNamesSetup(config()))).toBeNull()
  })

  it('keeps an assumed rule assumed', () => {
    expect(toSetupRule(plannerRule({ source: { assumed: 'Most schools do' } })).source).toEqual({ assumed: 'Most schools do' })
  })
})

describe('what a planner rule can be', () => {
  it('offers every kind but "not right after a break", which the planner keeps as hours and blocks', () => {
    expect(PLANNER_RULE_KINDS).not.toContain('avoid_after')
    expect(PLANNER_RULE_KINDS).toHaveLength(7)
  })

  it('sends a spares limit to the Teachers tab, where the planner keeps it', () => {
    const s = plannerNamesSetup(config())
    const spares = { ...newRule('load', s, 'x'), target: { peopleIds: ['t1'] }, params: { maxSparesPerDay: 2 } }
    expect(plannerRuleProblem(spares)).toBe('sparesOnTeacher')
    expect(plannerRuleProblem({ ...spares, params: { maxPerDay: 5 } })).toBeNull()
  })
})
