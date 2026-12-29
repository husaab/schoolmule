// Every word the timetable generator's Describe and Check screens show. Plain and short, no em dashes
// (copy.test.ts checks), and the mockup's wording where it has some.
//
// TEMPLATE_COPY is the local copy of each template's words, examples and blank-form defaults. The
// backend's GET /api/timetable/templates will own these; when it lands, its values only override these.

import type { TemplateDefaults } from '@/lib/timetable/blank'
import type { WeekProblem } from '@/lib/timetable/edits'
import type { RuleKind, RuleProblem, TargetKey } from '@/lib/timetable/rules'
import type { TimetableSetup } from '@/lib/timetable/types'
import { plural } from '@/lib/timetable/text'

export type Template = TimetableSetup['template']

export interface TemplateWords {
  groups: string
  people: string
  activities: string
  places: string
  days: string
}

export interface TemplateCopy {
  id: Template
  /** On the "What are you scheduling?" picker. */
  title: string
  /** "Your school, in your own words", "Read my school". */
  noun: string
  heading: string
  lead: string
  /** The template's words for each list (spec 6b). */
  labels: TemplateWords
  /** One of each, in a sentence: "class", "teacher". */
  one: TemplateWords
  /** The add buttons: "Add a class", "Add an official". */
  add: TemplateWords
  lesson: { one: string; many: string; title: string }
  /** What a slot in the day is called: "40-minute periods". */
  slots: string
  filesTitle: string
  engine: string
  build: string
  building: string
  examples: { id: string; label: string; text: string }[]
  defaults: TemplateDefaults
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const WEEKDAY_NAMES = WEEKDAYS

const weekdays = (from: number, to: number) => WEEKDAYS.slice(from - 1, to).map((label, i) => ({ label, iso: from + i }))

export const TEMPLATE_ORDER: Template[] = ['school', 'camp', 'event', 'league']

export const TEMPLATE_COPY: Record<Template, TemplateCopy> = {
  school: {
    id: 'school',
    title: 'School timetable',
    noun: 'school',
    heading: 'Describe your school week. Get a timetable in seconds.',
    lead: "Write it the way you'd explain it to a new office manager: classes, teachers, subjects, breaks and your rules. We turn it into a timetable where nothing clashes, ready to print.",
    labels: { groups: 'Classes', people: 'Teachers', activities: 'Subjects', places: 'Rooms', days: 'Days' },
    one: { groups: 'class', people: 'teacher', activities: 'subject', places: 'room', days: 'day' },
    add: { groups: 'Add a class', people: 'Add a teacher', activities: 'Add a lesson', places: 'Add a room', days: 'Add a day' },
    lesson: { one: 'lesson', many: 'lessons', title: 'Lessons each week' },
    slots: 'periods',
    filesTitle: "Add files: last year's timetable, a staff list, a bell schedule",
    engine: 'AI only reads your words. A scheduling engine places every lesson, so teachers, classes and rooms never double-book.',
    build: 'Make my timetable',
    building: 'Making your timetable',
    examples: [
      {
        id: 'k8',
        label: 'Small K–8 school',
        text: "We're a small school, JK to Grade 8, one class per grade, about 140 students. School runs Monday to Thursday 8:30 to 3:00 with 40-minute periods. Recess is 9:50 to 10:05, lunch is 12:05 to 12:45, and we pray Dhuhr together right after lunch for 15 minutes. On Fridays we finish at 12:05 for Jummah.\n\nEach grade has a homeroom teacher who teaches English, Math, Science and Social Studies. Br. Yusuf and Sr. Maryam share Quran and Islamic Studies for every class: Quran 4 times a week, Islamic Studies twice. Quran should be in the morning. Ms. Chen teaches French to Grades 1 to 8, 3 times a week. Mr. Patel does gym twice a week for every class, and Grades 7 and 8 have gym together. Mr. Patel doesn't work Wednesdays.\n\nTry not to put Math right after lunch. Nobody should have more than 3 periods in a row.",
      },
      {
        id: 'montessori',
        label: 'Montessori, mixed ages',
        text: "Montessori school with three mixed-age rooms: Casa (ages 3 to 6), Lower Elementary (6 to 9) and Upper Elementary (9 to 12). The day is 8:45 to 3:15, and every morning has a 3-hour work cycle that nothing should interrupt. Lunch and outdoor time is 11:45 to 12:45.\n\nSpecialists come in the afternoons: Madame Roy teaches French to all three rooms 3 times a week, Mr. Okafor does music twice a week, and Ms. Lind does gym twice a week but only on Tuesdays and Thursdays. Casa doesn't do French on Fridays.",
      },
      {
        id: 'part-time',
        label: 'Part-time teachers, shared rooms',
        text: 'Grades 1 to 6, one class each, Monday to Friday 8:30 to 3:10. Six periods of 50 minutes, recess 10:10 to 10:25, lunch 12:05 to 12:50.\n\nMs. Ahmed teaches Arabic to every class 3 times a week, but she only works Monday to Thursday. Mr. Grant teaches Science to Grades 4 to 6 three times a week and needs the lab. Art and Music share one room. Grades 5 and 6 split into boys and girls for gym at the same time, with Mr. Ali and Ms. Sara.',
      },
    ],
    defaults: { minutes: 40, startMin: 510, endMin: 900, days: weekdays(1, 5) },
  },
  camp: {
    id: 'camp',
    title: 'Camp or program',
    noun: 'camp',
    heading: 'Describe your camp week. Get a schedule in seconds.',
    lead: "Write it the way you'd explain it to a new leader: groups, leaders, activities, places and your rules. We turn it into a schedule where nothing clashes, ready to print.",
    labels: { groups: 'Groups', people: 'Leaders', activities: 'Activities', places: 'Places', days: 'Days' },
    one: { groups: 'group', people: 'leader', activities: 'activity', places: 'place', days: 'day' },
    add: { groups: 'Add a group', people: 'Add a leader', activities: 'Add an activity', places: 'Add a place', days: 'Add a day' },
    lesson: { one: 'activity', many: 'activities', title: 'Activities each week' },
    slots: 'blocks',
    filesTitle: "Add files: last year's schedule, a staff list, a list of activities",
    engine: 'AI only reads your words. A scheduling engine places every activity, so leaders, groups and places never double-book.',
    build: 'Make my schedule',
    building: 'Making your schedule',
    examples: [
      {
        id: 'day-camp',
        label: 'Summer day camp',
        text: 'Summer day camp, Monday to Friday 9:00 to 4:00, with hour-long blocks. Four groups: Otters, Foxes, Hawks and Bears, about 15 kids each. Lunch is 12:00 to 1:00 for everyone.\n\nActivities are swimming, archery, arts and crafts, canoeing and a nature walk. Each group does swimming every day and each other activity twice a week. Swimming is at the pool, archery at the range and canoeing at the dock, and only one group fits in each place at a time. Sam runs archery, Priya runs arts and crafts, Leo and Ava take swimming, and Noor leads the nature walk.\n\nNo group should swim right after lunch. Try to keep canoeing in the morning.',
      },
    ],
    defaults: { minutes: 60, startMin: 540, endMin: 960, days: weekdays(1, 5) },
  },
  event: {
    id: 'event',
    title: 'Event or conference',
    noun: 'event',
    heading: 'Describe your event. Get a schedule in seconds.',
    lead: "Write it the way you'd explain it to a new volunteer: tracks, speakers, sessions, rooms and your rules. We turn it into a schedule where nothing clashes, ready to print.",
    labels: { groups: 'Tracks', people: 'Speakers', activities: 'Sessions', places: 'Rooms', days: 'Days' },
    one: { groups: 'track', people: 'speaker', activities: 'session', places: 'room', days: 'day' },
    add: { groups: 'Add a track', people: 'Add a speaker', activities: 'Add a session', places: 'Add a room', days: 'Add a day' },
    lesson: { one: 'session', many: 'sessions', title: 'Sessions' },
    slots: 'slots',
    filesTitle: 'Add files: the program, a speaker list, a room plan',
    engine: 'AI only reads your words. A scheduling engine places every session, so speakers, tracks and rooms never double-book.',
    build: 'Make my schedule',
    building: 'Making your schedule',
    examples: [
      {
        id: 'conference',
        label: 'Two-day conference',
        text: "Two-day teachers' conference, Friday and Saturday, 9:00 to 5:00, with 45-minute sessions and lunch from 12:00 to 1:00. Three rooms: the Main Hall, Room A and Room B. Two tracks: Teaching and Leadership.\n\nA keynote opens each day at 9:00 in the Main Hall, for both tracks. Each track has 6 sessions a day after that. Dr. Lee gives two talks and is only there on Friday. Ms. Diaz and Mr. Novak each give three. No speaker should have two talks in a row, and the Leadership track should stay in Room B if possible.",
      },
    ],
    defaults: { minutes: 45, startMin: 540, endMin: 1020, days: [{ label: 'Day 1', iso: 1 }, { label: 'Day 2', iso: 2 }] },
  },
  league: {
    id: 'league',
    title: 'League or tournament',
    noun: 'league',
    heading: 'Describe your league. Get a game schedule in seconds.',
    lead: "Write it the way you'd explain it to a new coach: teams, fields, game days and your rules. We turn it into a schedule where nothing clashes, ready to print.",
    labels: { groups: 'Teams', people: 'Officials', activities: 'Games', places: 'Fields', days: 'Dates' },
    one: { groups: 'team', people: 'official', activities: 'game', places: 'field', days: 'date' },
    add: { groups: 'Add a team', people: 'Add an official', activities: 'Add a game', places: 'Add a field', days: 'Add a date' },
    lesson: { one: 'game', many: 'games', title: 'Games' },
    slots: 'slots',
    filesTitle: "Add files: a team list, a field list, last season's schedule",
    engine: 'AI only reads your words. A scheduling engine places every game, so officials, teams and fields never double-book.',
    build: 'Make my schedule',
    building: 'Making your schedule',
    examples: [
      {
        id: 'youth-soccer',
        label: 'Youth soccer league',
        text: 'Youth soccer league with 6 teams: Lions, Tigers, Eagles, Sharks, Wolves and Bulls. Every team plays every other team once. Games are 60 minutes on two fields, North Field and South Field, on Saturday and Sunday from 9:00 to 3:00.\n\nA team plays at most once a day. Alex and Jordan referee, and each can do up to 4 games a day. The Lions can only play on Saturday.',
      },
    ],
    defaults: { minutes: 60, startMin: 540, endMin: 900, days: [{ label: 'Saturday', iso: 1 }, { label: 'Sunday', iso: 2 }] },
  },
}

/** "1 class", "10 classes". */
export const countOf = (n: number, one: string, many: string) => plural(n, one, many)

/** Approved wording (spec 3): it makes no claim about training until the account's data settings are confirmed. */
export const PRIVACY_LINE = "Your words and files are only used to build your timetable. Files are deleted once they're read."

export const ERRORS = {
  generic: "That didn't work. Check your connection and try again.",
}

// ─── Describe ─────────────────────────────────────────────────────────────

export const MAX_TEXT = 8000
export const MAX_FILES = 3
export const MAX_FILE_MB = 10

export const DESCRIBE = {
  picker: 'What are you scheduling?',
  box: (noun: string) => `Your ${noun}, in your own words`,
  boxHint: 'Lists, sentences or cells copied from a spreadsheet all work',
  filesSub: 'PDF or photo, up to 3 files. We read them, then delete them.',
  chooseFiles: 'Choose files',
  removeFile: (name: string) => `Remove ${name}`,
  fileSize: (bytes: number) => `· ${(bytes / 1024 / 1024).toFixed(1)} MB`,
  examples: 'Try an example:',
  footer: (words: number) => `${countOf(words, 'word', 'words')} · You'll check everything before anything is built`,
  chars: (n: number) => `${n.toLocaleString('en-CA')} of 8,000 characters`,
  blank: 'Start from a blank form',
  read: (noun: string) => `Read my ${noun}`,
  reading: 'Reading',
  steps: [
    { title: 'Paste how your week works', text: "Half a page is plenty. Leave out what you don't know yet." },
    { title: 'Check what we understood', text: 'Every rule shows the sentence it came from. Fix anything in plain words.' },
    { title: 'Pick from 3 timetables', text: 'Drag lessons to adjust. We warn you the moment something clashes.' },
  ],
  empty: 'Paste a few lines about your week first, or add a file.',
  tooLong: "Paste up to 8,000 characters. Leave out what you don't need yet.",
  tooManyFiles: 'Up to 3 files at a time.',
  fileTooBig: (name: string) => `${name} is over 10 MB. Try a smaller copy.`,
  fileType: (name: string) => `${name} isn't a PDF or a photo.`,
}

// ─── Check ────────────────────────────────────────────────────────────────

export const CHECK = {
  title: "Here's what I understood",
  lead: 'Check it over. Click anything to change it, or type a change in plain words. Nothing is built until you say so.',
  back: 'Your words',
  nothing: 'Nothing to check yet. Go back and describe your week.',
  needsLessons: (lessonOne: string) => `Add at least one ${lessonOne} first.`,
  save: 'Save',
  cancel: 'Cancel',
  edit: (name: string) => `Edit ${name}`,
  deleteNamed: (name: string) => `Delete ${name}`,
  nameLabel: 'Name',
  deleted: (name: string) => `Deleted ${name}.`,
  undo: 'Undo',
  nameNeeded: 'Give it a name.',
  wholeNumber: 'Use a whole number, or leave it blank.',
  noLimit: 'Leave blank for no limit.',
  optional: '(optional)',
}

const freeRuns = (runsLeft: number | undefined) =>
  runsLeft === undefined || runsLeft >= 3 ? 'Uses 1 of your 3 free timetables.'
    : runsLeft === 1 ? 'Uses your last free timetable.'
      : `Uses 1 of the ${runsLeft} free timetables you have left.`

/** The line under "Make my timetable". */
export function buildNote(mode: 'public' | 'app', runsLeft?: number): string {
  if (mode === 'app') return 'Unanswered questions use my suggestion.'
  return `${freeRuns(runsLeft)} If nothing fits, it doesn't count. Unanswered questions use my suggestion.`
}

export const WEEK = {
  title: 'The week',
  meta: (minutes: number, slots: string, count: number) => `${minutes}-minute ${slots} · ${count} a week`,
  noHours: 'No hours yet',
  edit: 'Edit the week',
  save: 'Save the week',
  length: (lessonOne: string) => `Length of a ${lessonOne}, in minutes`,
  dayName: 'Name',
  weekday: 'Weekday',
  hours: 'Hours',
  from: 'From',
  to: 'To',
  addHours: 'Add more hours',
  removeHours: 'Remove these hours',
  breaks: 'Breaks',
  noBreaks: 'No breaks',
  breakName: 'Break name',
  addBreak: 'Add a break',
  newBreak: 'Break',
  newDay: (n: number) => `Day ${n}`,
  removeDay: (label: string) => `Remove ${label}`,
  removeBreak: (label: string) => `Remove ${label}`,
  lengthNeeded: 'Use a whole number of minutes, 5 or more, for the length.',
  problems: {
    noDays: 'Keep at least one day.',
    tooManyDays: 'Up to 7 days for now.',
    noLabel: 'Give every day and break a name.',
    badRange: "Each day's hours need an end after the start.",
    badBreak: 'Each break needs an end after the start.',
    sameDay: 'Each weekday can only be in the week once.',
    sameName: 'Two days have the same name. Give each day its own.',
  } satisfies Record<WeekProblem, string>,
}

export const PEOPLE = {
  title: (labels: TemplateWords) => `${labels.groups} and ${labels.people.toLowerCase()}`,
  none: (word: string) => `No ${word.toLowerCase()} yet.`,
  noLessons: (lessonMany: string) => `No ${lessonMany} yet`,
  name: 'Name',
  role: 'Role',
  maxPerDay: 'Most a day',
  maxPerWeek: 'Most a week',
  maxDaysPerWeek: 'Most days a week',
  deletedGroup: (name: string, lessonMany: string) => `Deleted ${name}, with its own ${lessonMany} and rules.`,
  deletedPerson: (name: string, lessonMany: string) => `Deleted ${name}. Their ${lessonMany} stay, with nobody taking them yet.`,
  limits: 'Limits',
  editPerson: (name: string) => `Edit ${name}`,
}

export const LESSONS = {
  total: 'Total',
  emptyCell: '–',
  suggested: 'Dashed: my suggestion, waiting on a question.',
  suggestedCell: (label: string) => `${label}, my suggestion, waiting on a question`,
  together: 'together',
  split: 'split',
  empty: (lessonMany: string) => `No ${lessonMany} yet. Add one here, or type it in the Change anything box.`,
  cellLabel: (name: string, group: string) => `${name} for ${group}`,
  addCell: (name: string, group: string) => `Add ${name} for ${group}`,
  which: 'Which one?',
  name: 'Name',
  perWeek: 'A week',
  minutes: 'Minutes each',
  minutesHint: (minutes: number) => `Leave blank for ${minutes}. Twice that makes a double.`,
  maxPerDay: 'Most in a day',
  place: (one: string) => one.charAt(0).toUpperCase() + one.slice(1),
  placeAny: 'Any',
  togetherHint: 'Pick more than one to have them together.',
  anyOf: 'Pick more than one if any of them can take it.',
  splitLabel: 'Split class',
  splitHint: "Lessons with the same word here run at the same time, like boys' and girls' gym.",
  needsGroup: (one: string) => `Pick at least one ${one}.`,
  perWeekNeeded: 'Use a whole number of 1 or more.',
  pairings: (one: string, perPair: number, minutes: number, lessonOne: string) =>
    `Every ${one} plays every other ${one} ${perPair === 1 ? 'once' : `${perPair} times`}, ${minutes} minutes a ${lessonOne}.`,
}

export const RULES = {
  title: 'Your rules',
  meta: (n: number) => `Click Must or Prefer to switch · ${countOf(n, 'rule', 'rules')}`,
  legendMust: 'Must: never broken',
  legendPrefer: 'Prefer: kept when possible',
  legendAssumed: 'Assumed: not in your text',
  legendAsk: 'Answer: a question is waiting on it',
  must: 'Must',
  prefer: 'Prefer',
  alwaysKept: 'Always kept',
  ask: 'Answer',
  askAria: 'A question is waiting on this rule. Go to the question',
  chipAria: (label: string) => `${label}: click to switch between Must and Prefer`,
  alwaysAria: "Always kept: a spares limit can't be switched to Prefer",
  edit: 'Edit this rule',
  remove: 'Remove this rule',
  removed: 'Removed a rule.',
  add: 'Add a rule',
  none: 'No rules yet. Add one, or type it in the Change anything box.',
  kind: 'Kind of rule',
  kinds: {
    window: 'When lessons can happen',
    availability: 'When someone is free',
    spread: 'Spread over the week',
    consecutive: 'How many in a row',
    load: 'Most a day or a week',
    same_time: 'Same time each day',
    order: 'One before another',
    avoid_after: 'Not right after a break',
  } satisfies Record<RuleKind, string>,
  strength: 'How strict',
  alwaysKeptHint: 'A spares limit is always kept.',
  everyone: 'Pick none to mean everyone.',
  everyLesson: 'Pick none to mean every lesson.',
  orderSecond: 'Lessons that come second',
  orderFirst: 'Lessons that come first',
  windowOnly: 'Only',
  windowNever: 'Never',
  availableOnly: 'Only available',
  availableNever: 'Not available',
  times: 'Times',
  everyDay: 'Every day',
  day: 'Day',
  from: 'From',
  to: 'To',
  addTime: 'Add a time',
  removeTime: 'Remove this time',
  spreadMaxPerDay: 'Most in a day',
  spreadRepeats: 'Days that can have more than one',
  spreadApart: 'Not on days in a row',
  maxInRow: 'Most in a row',
  gap: 'Minutes of gap that start a new run',
  gapHint: 'Leave blank for 10.',
  loadMaxPerDay: 'Most a day',
  loadMaxPerWeek: 'Most a week',
  loadMaxDays: 'Most days a week',
  loadSpares: 'Most spares a day',
  sparesHint: 'Spares count for teachers only.',
  sameTimeHint: 'Every lesson picked starts at the same time on the days it happens.',
  breakLabel: 'Break',
  breakOption: (label: string, span: string) => `${label}, ${span}`,
  mode: 'Only or never',
  noBreaks: 'Add a break to the week first.',
  save: 'Save rule',
  problems: {
    needsActivity: 'Pick at least one lesson.',
    needsBefore: 'Pick the lessons that come first.',
    needsBreak: 'Pick a break.',
    needsWindow: 'Add at least one time.',
    badWindow: 'Each time needs an end after the start.',
    needsLimit: 'Set at least one limit.',
    badNumber: 'Use whole numbers, and 1 or more for most in a row.',
  } satisfies Record<RuleProblem, string>,
}

/** The editor's target pickers, in the template's words. */
export const targetLabel = (key: TargetKey, labels: TemplateWords) =>
  ({ activityIds: labels.activities, peopleIds: labels.people, groupIds: labels.groups, placeIds: labels.places })[key]

export const QUESTIONS = {
  title: (left: number, retired = 0) =>
    left > 0 ? `${countOf(left, 'question', 'questions')} before I build` : retired > 0 ? 'No questions left' : 'All questions answered',
  locked: 'To change this answer now, edit the cards.',
  retired: 'This question no longer matches your setup.',
}

export const QUICK = {
  fits: 'Quick check: it can fit',
  doesNotFit: "Quick check: something doesn't fit",
  checking: 'Checking again',
  stale: "Worked out before your changes. It's checked again when you build.",
}

export const CHANGE = {
  label: 'Change anything',
  hint: "Type it like you'd say it. I'll update the cards and show what changed.",
  placeholder: 'For example: no gym on Fridays',
  submit: 'Update',
  working: 'Updating',
  undo: 'Undo',
  moved: 'Your setup changed while I was working. Send it again?',
  sendAgain: 'Send again',
  undone: 'Undone. The cards are back to how they were.',
  empty: 'Type a change first.',
}

export const NOTES = {
  assumed: 'I assumed',
  unhandled: "I couldn't use these yet",
  quote: (text: string) => `"${text}"`,
}
