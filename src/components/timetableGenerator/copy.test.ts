import { describe, expect, it } from 'vitest'
import * as copy from './copy'
import { causeBars } from '@/lib/timetable/nothingFits'
import { DEMO_MINUTES } from '@/lib/marketing/site'
import {
  AFTER, BUILDING, HOME, NOTHING_FITS, PRIVACY_LINE, RESULT, RULES, SHARE, TEMPLATE_COPY, TEMPLATE_ORDER, buildNote, countOf, thingOf,
} from './copy'

// Every string in copy.ts, including what its little functions return.
const SAMPLE_ARGS: unknown[][] = [[], [0], [1], [2], [3, 'Sample'], ['Sample'], ['Sample', 2], [2, 'Sample', 'Others']]

function strings(value: unknown, path: string, out: { path: string; text: string }[], seen = new Set<unknown>()) {
  if (typeof value === 'string') {
    out.push({ path, text: value })
  } else if (typeof value === 'function') {
    for (const args of SAMPLE_ARGS) {
      let result: unknown
      try {
        result = (value as (...a: unknown[]) => unknown)(...args)
      } catch {
        continue
      }
      strings(result, `${path}(${args.join(', ')})`, out, seen)
    }
  } else if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value)
    for (const [key, v] of Object.entries(value)) strings(v, `${path}.${key}`, out, seen)
  }
  return out
}

describe('copy', () => {
  const all = strings(copy, 'copy', [])

  it('has a lot of words to check', () => {
    expect(all.length).toBeGreaterThan(150)
  })

  it('has no em dashes, and no double hyphens standing in for one', () => {
    const bad = all.filter((s) => /\u2014|\s--\s/.test(s.text))
    expect(bad).toEqual([])
  })

  it('has no labels in capitals', () => {
    const shouting = all.filter((s) => /\b[A-Z]{4,}\b/.test(s.text) && !/\b(PDF|JPEG|HEIC)\b/.test(s.text))
    expect(shouting).toEqual([])
  })
})

describe('TEMPLATE_COPY', () => {
  it('has the four templates, school first', () => {
    expect(TEMPLATE_ORDER).toEqual(['school', 'camp', 'event', 'league'])
    expect(Object.keys(TEMPLATE_COPY).sort()).toEqual(['camp', 'event', 'league', 'school'])
  })

  it('names each one as the picker shows it', () => {
    expect(TEMPLATE_ORDER.map((t) => TEMPLATE_COPY[t].title)).toEqual([
      'School timetable', 'Camp or program', 'Event or conference', 'League or tournament',
    ])
  })

  it("uses each template's own words (spec 6b)", () => {
    const labels = (t: keyof typeof TEMPLATE_COPY) => Object.values(TEMPLATE_COPY[t].labels)
    expect(labels('school')).toEqual(['Classes', 'Teachers', 'Subjects', 'Rooms', 'Days'])
    expect(labels('camp')).toEqual(['Groups', 'Leaders', 'Activities', 'Places', 'Days'])
    expect(labels('event')).toEqual(['Tracks', 'Speakers', 'Sessions', 'Rooms', 'Days'])
    expect(labels('league')).toEqual(['Teams', 'Officials', 'Games', 'Fields', 'Dates'])
  })

  it('gives every template labels, singular words and at least one example', () => {
    for (const t of TEMPLATE_ORDER) {
      const c = TEMPLATE_COPY[t]
      expect(c.id).toBe(t)
      for (const key of ['groups', 'people', 'activities', 'places', 'days'] as const) {
        expect(c.labels[key].trim()).not.toBe('')
        expect(c.one[key].trim()).not.toBe('')
      }
      expect(c.noun.trim()).not.toBe('')
      expect(c.examples.length).toBeGreaterThanOrEqual(1)
      for (const ex of c.examples) {
        expect(ex.label.trim()).not.toBe('')
        expect(ex.text.length).toBeGreaterThan(150)
        expect(ex.text.length).toBeLessThanOrEqual(8000)
      }
    }
  })

  it("offers the mockup's three school examples", () => {
    expect(TEMPLATE_COPY.school.examples.map((e) => e.label)).toEqual([
      'Small K–8 school', 'Montessori, mixed ages', 'Part-time teachers, shared rooms',
    ])
  })

  it('starts a blank form with sensible days', () => {
    expect(TEMPLATE_COPY.school.defaults.days.map((d) => d.iso)).toEqual([1, 2, 3, 4, 5])
    expect(TEMPLATE_COPY.school.defaults.days.map((d) => d.label)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
    for (const t of TEMPLATE_ORDER) {
      const d = TEMPLATE_COPY[t].defaults
      expect(d.days.length).toBeGreaterThan(0)
      expect(d.days.length).toBeLessThanOrEqual(7)
      expect(d.endMin).toBeGreaterThan(d.startMin)
      expect(d.minutes).toBeGreaterThan(0)
    }
  })
})

describe('fixed wording', () => {
  it('keeps the privacy line true: files leave SchoolMule once read (OpenAI may keep a request for 30 days)', () => {
    expect(PRIVACY_LINE).toBe("Your words and files are only used to build your timetable. Files are deleted from SchoolMule once they're read.")
    expect(PRIVACY_LINE).not.toMatch(/train/i)
  })

  it("says what a deleted workspace takes with it, and never that nothing is kept (the email's free timetables count is)", () => {
    expect(HOME.deleted).toBe('Your workspace is deleted, with your setup, everything you made and every name in it.')
    expect(HOME.deleted).not.toMatch(/nothing/i)
    expect(HOME.deleteAsk('timetable')).toBe("Delete your setup and every timetable you made here? This can't be undone.")
    expect(HOME.deleteAsk('timetable')).not.toMatch(/nothing|everything about you|all your data/i)
  })

  it('counts in plain words', () => {
    expect(countOf(1, 'class', 'classes')).toBe('1 class')
    expect(countOf(10, 'class', 'classes')).toBe('10 classes')
    expect(countOf(0, 'rule', 'rules')).toBe('0 rules')
  })

  it('says what a build uses', () => {
    expect(buildNote('public', 3)).toBe("Uses 1 of your 3 free timetables. If nothing fits, it doesn't count. Unanswered questions use my suggestion.")
    expect(buildNote('public', undefined)).toBe(buildNote('public', 3))
    expect(buildNote('public', 2)).toBe("Uses 1 of the 2 free timetables you have left. If nothing fits, it doesn't count. Unanswered questions use my suggestion.")
    expect(buildNote('public', 1)).toBe("Uses your last free timetable. If nothing fits, it doesn't count. Unanswered questions use my suggestion.")
    expect(buildNote('app', 3)).toBe('Unanswered questions use my suggestion.')
  })

  it('says so when the free timetables are used up', () => {
    expect(buildNote('public', 0)).toBe("You've used your 3 free timetables. Your timetables stay saved here for free.")
  })

  it('names no price and no per-student price: the app copies these words and shows no prices', () => {
    expect('PRICE_LABEL' in copy).toBe(false)
    const priced = strings(copy, 'copy', []).filter((s) => /\$\s?\d|\[PRICE\]|per student/i.test(s.text))
    expect(priced).toEqual([])
    expect(AFTER.from('$79')).toBe('From $79')
    expect(AFTER.perSchool).toBe('a month for the whole school, by how many students you have')
  })

  it('says a build can take up to a minute (they can take about 50 seconds)', () => {
    expect(BUILDING.live('timetable')).toBe('Making your timetable. This can take up to a minute.')
  })

  it("says what to do when a hand move isn't saved, without sending them to Undo (that takes the move back)", () => {
    expect(RESULT.saveFailed).toBe("Your last change isn't saved yet. Your next change saves the whole week, or press Try again.")
    expect(RESULT.saveFailed).not.toMatch(/undo/i)
    expect(RESULT.saveAgain).toBe('Try again')
  })

  it("names each rule row's buttons by the rule's own sentence", () => {
    const rule = 'Mr Test teaches no more than 5 lessons a day'
    expect(RULES.editRule(rule)).toBe('Edit rule: Mr Test teaches no more than 5 lessons a day')
    expect(RULES.deleteRule(rule)).toBe('Delete rule: Mr Test teaches no more than 5 lessons a day')
    expect(RULES.chipRule('Must', rule)).toBe('Must: Mr Test teaches no more than 5 lessons a day. Click to switch between Must and Prefer')
  })
})

describe('the words after Check come from the template', () => {
  const others = TEMPLATE_ORDER.filter((t) => t !== 'school')

  it('a school makes timetables; a camp, an event and a league make schedules', () => {
    expect(TEMPLATE_COPY.school.thing).toEqual({ one: 'timetable', many: 'timetables' })
    for (const t of others) {
      expect(TEMPLATE_COPY[t].thing, t).toEqual({ one: 'schedule', many: 'schedules' })
      expect(thingOf(t), t).toBe('schedule')
    }
  })

  it('share, home and the fix note say schedule for camps, events and leagues', () => {
    for (const t of others) {
      const { one, many } = TEMPLATE_COPY[t].thing
      const said = [SHARE.copied(one), SHARE.copyThis(one), HOME.title(many), HOME.loading(many), HOME.none(many), HOME.deleteAsk(one), NOTHING_FITS.fixNote(one)]
      for (const line of said) {
        expect(line, `${t}: ${line}`).not.toMatch(/timetable/i)
        expect(line, `${t}: ${line}`).toMatch(/schedule/)
      }
    }
    expect(HOME.title('timetables')).toBe('Your timetables')
    expect(SHARE.copied('timetable')).toBe('Link copied. Anyone with it can see this timetable, but not change it.')
  })

  it("Nothing fits's bars use the template's words, never lessons and periods for a camp", () => {
    for (const t of others) {
      const c = TEMPLATE_COPY[t]
      const labels = causeBars({ needed: 10, available: 6 }, { lessons: c.lesson.many, slots: c.slots }).map((b) => b.label)
      expect(labels, t).toHaveLength(2)
      for (const label of labels) expect(label, t).not.toMatch(/lesson|period/i)
    }
    const school = TEMPLATE_COPY.school
    expect(causeBars({ needed: 10, available: 6 }, { lessons: school.lesson.many, slots: school.slots }).map((b) => b.label))
      .toEqual(['Lessons needed', 'Periods free'])
  })

  it('the call offered after 3 is as long as the demo it books', () => {
    expect(AFTER.call).toBe(`Book a ${DEMO_MINUTES}-minute call`)
    expect(AFTER.call).toBe('Book a 15-minute call')
  })
})

describe('the closest timetable link', () => {
  it('says the closest when it is proved the closest, and the best found when it is not', () => {
    expect(NOTHING_FITS.closest(9, true)).toBe('See the closest timetable: everything placed except 9 lessons.')
    expect(NOTHING_FITS.closest(9, false)).toBe('See the best timetable we found: everything placed except 9 lessons.')
  })

  it('says lesson for one', () => {
    expect(NOTHING_FITS.closest(1, true)).toBe('See the closest timetable: everything placed except 1 lesson.')
    expect(NOTHING_FITS.closest(1, false, TEMPLATE_COPY.school)).toBe('See the best timetable we found: everything placed except 1 lesson.')
  })

  it("uses the template's word for a lesson, and schedule for camps, events and leagues", () => {
    expect(NOTHING_FITS.closest(3, true, TEMPLATE_COPY.event)).toBe('See the closest schedule: everything placed except 3 sessions.')
    expect(NOTHING_FITS.closest(1, false, TEMPLATE_COPY.league)).toBe('See the best schedule we found: everything placed except 1 game.')
    expect(NOTHING_FITS.closest(4, true, TEMPLATE_COPY.camp)).toBe('See the closest schedule: everything placed except 4 activities.')
  })

  it('heads the list of what it leaves out, and hides it again', () => {
    expect(NOTHING_FITS.leftOut).toBe('Left out')
    expect(NOTHING_FITS.hide).toBe('Hide')
  })
})
