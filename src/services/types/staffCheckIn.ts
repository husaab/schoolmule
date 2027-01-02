// Staff check-in (/api/staff-check-in). Times are ISO instants; dates are
// 'YYYY-MM-DD' Toronto days; 'HH:MM' times are 24-hour.

export type CheckInAction = 'in' | 'out' | 'absent'
export type CheckInStatus = 'none' | 'in' | 'out' | 'absent'
/** school: on a saved network · waived: a day the Wi-Fi isn't needed · refused · not_checked */
export type TapNetwork = 'school' | 'waived' | 'refused' | 'not_checked'
export type TapState = 'counted' | 'refused' | 'replaced' | 'removed'

export interface CheckInTap {
  id: string
  action: CheckInAction
  at: string
  state: TapState
  network: TapNetwork
  source: 'app' | 'web' | 'office'
  note: string | null
  /** An office row: who added it and why (replaces: the tap it changed). */
  office: { by: string | null; reason: string; replaces: string | null } | null
  /** Set when the office changed or removed this tap. */
  fixedBy: { by: string | null; reason: string; removed: boolean } | null
}

export interface DaySummary {
  status: CheckInStatus
  openIn: boolean
  checkedInAt: string | null
  checkedOutAt: string | null
  minutesAtSchool: number | null
  missingCheckOut: boolean
  minutesLate: number | null
  refusedCount: number
  corrected: boolean
  absentNote: string | null
  taps: CheckInTap[]
}

export type ExpectedRule = 'person_fixed' | 'person_first_class' | 'school_fixed' | 'school_first_class' | 'school_start' | 'none'

export interface ExpectedTime {
  time: string | null
  label: string | null
  rule: ExpectedRule
  ruleLabel: string
}

export interface WifiFree {
  startDate: string
  endDate: string
  reason: string | null
}

export interface SeenAtSchool {
  firstSeen: string
  lastSeen: string
}

/** GET /today: everything the check-in card and the dashboard prompt show. */
export interface CheckInDay {
  date: string
  serverNow: string
  /** The school checks its network (it has saved one). */
  networkCheck: boolean
  onSchoolNetwork: boolean | null
  wifiFree: WifiFree | null
  /** The school takes no check-in for now (it is read-only): ask nobody for one. */
  unavailable?: boolean
  /** Would a tap from this device be taken? */
  canTapHere: boolean
  schoolDay: boolean
  scheduled: boolean
  expected: ExpectedTime
  summary: DaySummary
  seen: SeenAtSchool | null
  nextAction: 'in' | 'out'
  canMarkAbsent: boolean
}

export interface BoardPerson {
  userId: string
  name: string
  firstName: string | null
  lastName: string | null
  scheduled: boolean
  expected: ExpectedTime
  summary: DaySummary
  seen: SeenAtSchool | null
  payStatus: 'PRESENT' | 'ABSENT' | null
}

export interface CheckInBoard {
  date: string
  today: string
  networkCheck: boolean
  wifiFree: WifiFree | null
  schoolDay: boolean
  people: BoardPerson[]
}

export interface PersonDay {
  date: string
  today: string
  person: BoardPerson
}

export type SchoolExpectedRule = 'school_start' | 'fixed' | 'first_class'

export interface CheckInSettings {
  expectedRule: SchoolExpectedRule
  expectedTime: string | null
  graceMinutes: number
  morningReminder: boolean
  leavingReminderTime: string | null
}

export interface CheckInNetwork {
  id: string
  label: string
  address: string
  family: 'v4' | 'v6'
  createdAt: string
}

export interface WifiFreeDay extends WifiFree {
  id: string
}

export interface CheckInSetup {
  today: string
  networks: CheckInNetwork[]
  /** The device asking: can its network be saved, and is it already? */
  device: { address: string | null; usable: boolean; savedAs: string | null }
  settings: CheckInSettings
  /** The pay schedule's school start time, 'HH:MM'. */
  workDayStart: string | null
  wifiFreeDays: WifiFreeDay[]
  people: { userId: string; name: string; override: { rule: 'fixed' | 'first_class'; time: string | null } | null }[]
}

export interface DataResponse<T> {
  status: string
  data: T
}
