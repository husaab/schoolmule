// Finance → Tuition → Statements (backend: services/tuitionStatements.js).

export type StatementStatus = 'owing' | 'paid' | 'credit'
export type StatementScope = 'all' | 'owing' | 'paid' | 'picked'

export interface StatementPeriod {
  from: string
  to: string
  label: string
  short: string
}

export interface StatementTerm {
  termId: string
  name: string
  from: string
  to: string
}

export interface StatementSettings {
  contactEmail: string | null
  subject: string
  body: string
  footerNote: string
  isDefault: { contactEmail: boolean; subject: boolean; body: boolean; footerNote: boolean }
  defaults: { contactEmail: string | null; subject: string; body: string; footerNote: string }
  placeholders: string[]
  lastPeriod: unknown
  updatedAt: string | null
}

export interface StatementSync {
  connected: boolean
  status: string | null
  lastSuccessAt: string | null
  pendingSync: boolean
  /** Connected, and the last successful sync is more than a day old. */
  stale: boolean
}

export interface StatementSetup {
  year: { schoolYearId: string; label: string; months: string[] }
  terms: StatementTerm[]
  today: string
  currentMonth: string
  timeZone: string
  schoolName: string
  lastPeriod: { from: string; to: string; includeEarlier: boolean } | null
  settings: StatementSettings
  sync: StatementSync
}

export type StatementFlag =
  | { code: 'UNLINKED' }
  | { code: 'NOTHING_BILLED' }
  | { code: 'NO_EMAIL' }
  | { code: 'CREDIT_AND_BALANCE'; credit: number }
  | { code: 'ALREADY_SENT'; sentAt: string }
  | { code: 'EARLIER_BALANCE'; amount: number; before: string }
  | { code: 'NO_ACTIVE_STUDENTS' }

export interface StatementRow {
  familyId: string
  name: string
  students: { name: string; grade: string }[]
  recipients: string[]
  status: StatementStatus
  included: boolean
  sendable: boolean
  reason: 'UNLINKED' | 'NOTHING_BILLED' | null
  owing: number
  billed: number
  paid: number
  credit: number
  earlierBalance: number
  isSubsidy: boolean
  flags: StatementFlag[]
  attention: boolean
  hash: string
}

export interface StatementTotals {
  families: number
  owingCount: number
  totalOwing: number
  paidCount: number
  creditCount: number
  attentionCount: number
  excludedCount: number
  sendableCount: number
  addresses: number
}

export interface StatementReview {
  period: StatementPeriod
  includeEarlier: boolean
  asOf: string | null
  today: string
  sync: StatementSync
  totals: StatementTotals
  rows: StatementRow[]
}

export interface StatementPeriodInput {
  from: string
  to: string
  includeEarlier?: boolean
}

export interface StatementWords {
  subject?: string
  body?: string
}

export interface StatementEmailPreview {
  familyId: string
  to: string[]
  subject: string
  text: string
  html: string
  fileName: string
  hash: string
}

export interface SendStatementsInput extends StatementPeriodInput, StatementWords {
  families: { familyId: string; hash: string }[]
  scope: StatementScope
  saveAsDefault?: boolean
}

export type StatementDeliveryStatus = 'pending' | 'sent' | 'failed' | 'skipped'

export interface StatementRecipientDelivery {
  outboxId: string
  email: string
  status: StatementDeliveryStatus
  error: string | null
  reason: string | null
  sentAt: string | null
  queuedAt: string
}

export interface StatementFamilyDelivery {
  itemId: string
  familyId: string
  familyName: string
  statementStatus: StatementStatus
  owing: number
  status: StatementDeliveryStatus
  reason: string | null
  recipients: StatementRecipientDelivery[]
}

export interface StatementRunSummary {
  runId: string
  from: string
  to: string
  periodLabel: string
  includeEarlier: boolean
  scope: StatementScope
  asOf: string | null
  familyCount: number
  owingCount: number
  paidCount: number
  totalOwing: number
  createdBy: string | null
  createdByName: string | null
  createdAt: string
  cancelledAt: string | null
  counts: Record<StatementDeliveryStatus, number>
}

export interface StatementRunDelivery extends StatementRunSummary {
  families: StatementFamilyDelivery[]
}

export interface StatementSettingsInput {
  contactEmail?: string | null
  subject?: string
  body?: string
  footerNote?: string
}

/** 409 STALE: the families whose statement changed since the review. */
export interface StaleStatementsData {
  families: { familyId: string; name: string }[]
}
