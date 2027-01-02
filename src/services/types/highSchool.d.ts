// High school grades (9 to 12): what the session and School Settings know.

export type SecondaryGrade = '9' | '10' | '11' | '12'

/** In the session, for a school that switched high school on. */
export interface SessionHighSchool {
  topGrade: SecondaryGrade
  /** SchoolMule confirmed that it can grant Ontario credits today. */
  credits: boolean
}

export interface CreditPeriod {
  grantedOn: string
  endedOn: string | null
}

export interface HighSchoolSettings {
  enabled: boolean
  topGrade: SecondaryGrade | null
  ministrySchoolNumber: string | null
  boardName: string | null
  boardNumber: string | null
  credits: { granted: boolean; requestedAt: string | null; periods: CreditPeriod[] }
}

export interface HighSchoolSettingsInput {
  enabled: boolean
  topGrade: SecondaryGrade
  ministrySchoolNumber: string
  boardName: string
  boardNumber: string
}

/** Observe → Schools. Null there for a school that never touched the switch. */
export interface ObserveHighSchool {
  enabled: boolean
  topGrade: SecondaryGrade | null
  ministrySchoolNumber: string | null
  boardName: string | null
  creditRequestedAt: string | null
  periods: (CreditPeriod & { authorityId: string; note: string | null; confirmedAt: string })[]
}
