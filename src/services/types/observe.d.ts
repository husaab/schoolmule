// src/services/types/observe.d.ts
export type WindowKey = '1h' | '24h' | '7d' | '30d'

export interface ObserveWindow { key: WindowKey; from: string; to: string; bucket: string }

export interface ObserveUserRef { id: string; name: string; email: string | null; school: string | null; role: string | null }

export interface ObserveTiles {
  activeUsers: number; requests: number; errors: number; clientErrors: number; errorRate: number
  p95Ms: number; logins: number; failedLogins: number; onlineNow: number
}

export interface SeriesPoint { ts: string; requests: number; errors: number; clientErrors: number; activeUsers: number; p95Ms: number }

export interface FeedItem {
  ts: string; requestId: string | null; method: string; route: string; path: string; status: number
  durationMs: number; errorMessage: string | null; impersonated: boolean; user: ObserveUserRef | null
}

export interface TopFeature { feature: string; requests: number; users: number; errors: number; p95Ms: number }
export interface TopError { fingerprint: string; source: 'server' | 'client'; location: string | null; message: string; count: number; users: number; lastSeen: string }

export interface OverviewData {
  window: ObserveWindow; tiles: ObserveTiles; prev: Omit<ObserveTiles, 'onlineNow'>
  series: SeriesPoint[]; topFeatures: TopFeature[]; topErrors: TopError[]; feed: FeedItem[]
}

export interface ActivityData {
  window: ObserveWindow
  series: { ts: string; requests: number; activeUsers: number }[]
  bySchool: { school: string; users: number; requests: number }[]
  byRole: { role: string; users: number; requests: number }[]
  heatmap: { dow: number; hour: number; requests: number; users: number }[]
}

export interface ObserveUserRow {
  id: string; name: string; email: string; school: string; role: string
  lastSeenAt: string | null; lastLoginAt: string | null; onlineNow: boolean
  requests: number; errors: number; topFeature: string | null
}
export interface UsersData { window: ObserveWindow; users: ObserveUserRow[] }

export type AppPlatform = 'ios' | 'android'
export interface AppDevice { platform: AppPlatform; version: string | null; build: string | null; lastUsedAt: string; notifications: boolean }
export interface AppPerson {
  id: string; name: string; email: string; school: string; role: string
  firstUsedAt: string; lastUsedAt: string
  /** One entry per platform, the last one used first. */
  devices: AppDevice[]
}
/** Of the people in one role at one school who used SchoolMule lately, how many used the app. */
export interface AppReachRow { school: string; schoolName: string; role: string; active: number; onApp: number }
export interface AppUsersData { window: ObserveWindow; people: AppPerson[]; reachDays: number; reach: AppReachRow[] }

export interface UserDetailData {
  window: ObserveWindow
  user: { id: string; name: string; email: string; school: string; role: string; lastSeenAt: string | null; lastLoginAt: string | null; createdAt: string | null; isArchived: boolean }
  series: { ts: string; requests: number; errors: number }[]
  features: { feature: string; requests: number; errors: number }[]
  recentRequests: Omit<FeedItem, 'user'>[]
  recentErrors: { ts: string; source: 'server' | 'client'; fingerprint: string; location: string | null; message: string; requestId: string | null }[]
  logins: { ts: string; outcome: string; ip: string | null; userAgent: string | null }[]
}

export interface FeatureRow {
  feature: string; requests: number; users: number; errors: number; errorRate: number; p95Ms: number
  routes: { method: string; route: string; requests: number; errors: number; p95Ms: number }[]
}
export interface FeaturesData { window: ObserveWindow; features: FeatureRow[]; series: Record<string, string | number>[]; seriesKeys: string[] }

export interface ErrorGroup {
  fingerprint: string; source: 'server' | 'client'; location: string | null; message: string; count: number; users: number
  firstSeen: string; lastSeen: string; sampleStack: string | null; sampleRequestId: string | null
}
export interface RecentError {
  ts: string; source: 'server' | 'client'; fingerprint: string; location: string | null; message: string
  status: number | null; requestId: string | null; user: ObserveUserRef | null
}
export interface ErrorSeriesPoint { ts: string; server: number; client: number }
export interface ErrorsData { window: ObserveWindow; groups: (ErrorGroup & { spark: number[] })[]; recent: RecentError[]; series: ErrorSeriesPoint[] }

export interface ErrorRangeData {
  from: string; to: string
  errors: (RecentError & { stack: string | null })[]
  groups: { fingerprint: string; source: 'server' | 'client'; location: string | null; message: string; count: number }[]
}

export interface ErrorGroupData {
  window: ObserveWindow; group: ErrorGroup; series: { ts: string; count: number }[]
  occurrences: { ts: string; source: 'server' | 'client'; location: string | null; message: string; stack: string | null; requestId: string | null; status: number | null; user: ObserveUserRef | null }[]
  affectedUsers: { user: ObserveUserRef | null; count: number; lastSeen: string }[]
}

export interface LoginsData {
  window: ObserveWindow
  tiles: { logins: number; failedLogins: number; uniqueUsers: number }
  series: { ts: string; success: number; failed: number }[]
  recent: { ts: string; email: string; outcome: string; ip: string | null; userAgent: string | null; user: ObserveUserRef | null }[]
  failedByEmail: { email: string; attempts: number; lastAt: string; outcomes: string[] }[]
}

export interface MetricPoint { ts: string; value: number }
export interface InfraData {
  window: ObserveWindow; available: boolean; reason?: string; service?: string
  cpu?: MetricPoint[]; memoryGb?: MetricPoint[]; networkRxGb?: MetricPoint[]; networkTxGb?: MetricPoint[]
  deployments?: { id: string; status: string; createdAt: string; commitMessage: string | null; commitAuthor: string | null; branch: string | null }[]
}

export type CadencePattern = 'timer' | 'duplicate' | 'burst' | null
export interface ScannerCadence {
  /** Median seconds between consecutive requests from the same user; null with fewer than two. */
  medianGapS: number | null
  /** Share of same-user gaps under the burst threshold (duplicate fetches). */
  burstShare: number
  gaps: number
  pattern: CadencePattern
}
export interface ScannerRoute extends ScannerCadence {
  method: string; route: string; requests: number; users: number; status304Share: number; p95Ms: number
}
export interface ScannerSuspect extends ScannerCadence {
  user: ObserveUserRef | null; method: string; route: string; requests: number; status304Share: number
}
export interface ScannerData {
  window: ObserveWindow
  thresholds: { burstGapS: number; suspectMinRequests: number; suspectMaxMedianGapS: number }
  totals: { requests: number; users: number; routes: number }
  routes: ScannerRoute[]
  suspects: ScannerSuspect[]
}
export interface ScannerSeriesData { window: ObserveWindow; bucket: string; series: { ts: string; requests: number }[] }

export interface HealthData { ok: boolean; uptime_s: number; db: 'ok' | 'down'; buffer: { pending: number; dropped: number; flushes: number; failures: number } }

export interface ObserveResponse<T> { status: 'success'; data: T }

// ─── Alerts (/observe/alerts) ───────────────────────────────────────────
export type AlertTier = 'critical' | 'warning' | 'info'
export interface AlertIncidentRule {
  id: string; name: string; tier: AlertTier; firstAt: string; lastAt: string; peak: number; summary: string
}
export interface AlertNotification {
  ts: string; channel: 'email' | 'push'
  kind: 'opened' | 'escalated' | 'reminder' | 'reopened' | 'recovered' | 'summary' | 'test'
  ok: boolean; recipients: number; subject: string | null; error: string | null
}
export interface AlertIncident {
  id: string; status: 'open' | 'resolved'; tier: AlertTier; title: string
  openedAt: string; lastTripAt: string; resolvedAt: string | null; durationMs: number
  reopenCount: number; notifiedAt: string | null
  /** A warning or notice waiting for 7 am (quiet hours). */
  held: boolean
  rules: AlertIncidentRule[]
  stats: { failedRequests: number; loggedErrors: number; peopleAffected: number; peakErrors5m: number; topErrors: { fingerprint: string; message: string; count: number }[] }
  emails?: number; pushes?: number
  notifications?: AlertNotification[]
}
export interface AlertCheck { ok: boolean; error: string | null; consecutiveFails?: number }
export interface AlertStatusData {
  /** ALERTS_ENABLED on this server, and whether the worker is running. */
  enabled: boolean; running: boolean; lastTickAt: string | null; tickMs: number
  quietHours: boolean; db: AlertCheck | null; selfCheck: AlertCheck | null
  emailsLastHour: number; emailCap: number; recipients: number; pushDevices: number
  firing: AlertIncident | null; rulesMuted: number; rulesWatching: number
}
export interface AlertIncidentsData { window: { key: WindowKey; from: string; to: string }; incidents: AlertIncident[]; otherSends: AlertNotification[] }
export interface AlertRuleParam { key: string; label: string; unit: string; default: number; min: number; max: number; value: number }
export interface AlertRule {
  id: string; name: string; tier: AlertTier; description: string; source: string; window: string
  /** Critical rules: tune or mute (24 h at most), never off or watch-only. */
  locked: boolean
  /** Watched by Railway, not by SchoolMule. */
  external: boolean
  defaultMode: 'live' | 'watch'
  params: AlertRuleParam[]
  enabled: boolean; mode: 'live' | 'watch'; mutedUntil: string | null; customized: boolean
  current: { tripped: boolean | null; value: number | null; summary: string } | null
  lastTrip: { at: string; mode: 'live' | 'watch' | 'muted'; value: number | null; summary: string | null } | null
  trips7d: { live: number; watch: number; muted: number }
}
export interface AlertRulePatch { params?: Record<string, number>; enabled?: boolean; mode?: 'live' | 'watch'; mutedUntil?: string | null }
export interface AlertTestResult {
  email: { ok: boolean; recipients?: number; error?: string } | null
  push: { ok: boolean; sent: number; devices: number; error?: string } | null
}
