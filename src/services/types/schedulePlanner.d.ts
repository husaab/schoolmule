// src/services/types/schedulePlanner.d.ts

/** Time window in minutes-from-midnight; day is ISO weekday (1 = Monday) */
export interface TimeWindow {
  day: number;
  startMin: number;
  endMin: number;
  label?: string;
}

export interface TimeRange {
  startMin: number;
  endMin: number;
}

export interface PlannerSettings {
  defaultDurationMinutes: number;
  snapMinutes: number;
}

export interface PlannerTeacher {
  plannerTeacherId: string;
  school: string;
  userId?: string | null;
  staffId?: string | null;
  displayName: string;
  isFullTime: boolean;
  maxWeeklyMinutes?: number | null;
  /** Contiguous free minutes required on any day this teacher teaches */
  dailySpareMinutes?: number | null;
  /** Cap on distinct working days per week (null = unlimited) */
  maxDaysPerWeek?: number | null;
  /** Max free period-slots BETWEEN the first and last session of a day (null = unlimited) */
  maxSparesPerDay?: number | null;
  /** Prefer no two consecutive spare slots. Soft: the solver trades it away if it must */
  avoidAdjacentSpares?: boolean | null;
  allowedDays: number[];
  excludedWindows: TimeWindow[];
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlannerRoom {
  roomId: string;
  school: string;
  name: string;
  capacityNote?: string | null;
}

export interface CourseRequirement {
  courseId: string;
  classGroupId: string;
  name: string;
  sessionsPerWeek: number;
  durationMinutes?: number | null;
  maxPerDay: number;
  /** Max days per week that may hold 2+ sessions of this course (null = unlimited) */
  maxRepeatDays?: number | null;
  assignedTeacherId?: string | null;
  candidateTeacherIds: string[];
  requiredRoomId?: string | null;
  /**
   * The class groups one session of this course is for. More than one is a
   * combined lesson (every group at once). The first is the owning group, the
   * same as classGroupId. Absent on older answers: just classGroupId.
   */
  classGroupIds?: string[];
  /**
   * Split lessons: courses with the same name here run at the same time and may
   * overlap within a group ("Band" and "Choir" for Grade 7). Null for none.
   */
  parallelGroup?: string | null;
}

export interface ClassGroup {
  classGroupId: string;
  school: string;
  name: string;
  grade?: string | null;
  sortOrder: number;
  courses?: CourseRequirement[];
}

export interface DayTemplate {
  dayTemplateId?: string;
  dayOfWeek: number;
  fillableRanges: TimeRange[];
}

export interface FixedBlock {
  fixedBlockId: string;
  /** Class groups this block applies to; empty = whole school */
  classGroupIds: string[];
  label: string;
  dayOfWeek: number;
  startMin: number;
  endMin: number;
}

/**
 * Window-based scheduling rule the generator enforces:
 * - teach: class group's sessions inside the window are taught by the teacher
 *   on at least minPerWeek days (homeroom mornings)
 * - free: teacher keeps at least minPerWeek period-slots free inside the
 *   window across the week (ESL pull-outs)
 */
export interface PeriodRule {
  ruleId: string;
  teacherId: string;
  classGroupId?: string | null;
  kind: 'teach' | 'free';
  startMin: number;
  endMin: number;
  minPerWeek: number;
}

/** The kinds of planner rule (the setup's kinds; see src/lib/timetable/types.ts). */
export type PlannerRuleKind =
  | 'window'
  | 'availability'
  | 'spread'
  | 'consecutive'
  | 'load'
  | 'same_time'
  | 'order'
  | 'avoid_after';

/** Who or what a planner rule is about, in the planner's own ids. Empty or absent means everyone. */
export interface PlannerRuleTarget {
  teacherIds?: string[];
  classGroupIds?: string[];
  courseIds?: string[];
  roomIds?: string[];
}

/**
 * A Must or Prefer rule of the new kinds (GET/POST/PATCH/DELETE /rules). The
 * params are the setup's for each kind, with a window's day as an ISO weekday
 * (`day`, 1 = Monday) and lesson ids as course ids.
 */
export interface PlannerRule {
  ruleId: string;
  kind: PlannerRuleKind;
  strength: 'must' | 'prefer';
  /** Prefer only; 10 when absent. */
  weight?: number | null;
  target: PlannerRuleTarget;
  params: Record<string, unknown>;
  source?: { quote: string; file?: string; page?: number } | { assumed: string } | null;
  text?: string | null;
}

export interface PlannerRuleInput {
  kind: PlannerRuleKind;
  strength: 'must' | 'prefer';
  weight?: number;
  target: PlannerRuleTarget;
  params: Record<string, unknown>;
  text?: string;
}

export interface PlannerConfig {
  settings: PlannerSettings;
  teachers: PlannerTeacher[];
  rooms: PlannerRoom[];
  classGroups: ClassGroup[];
  dayTemplates: DayTemplate[];
  fixedBlocks: FixedBlock[];
  periodRules: PeriodRule[];
}

/** One placed session in a generated candidate or saved schedule */
export interface ScheduleSession {
  courseId: string;
  sessionIndex: number;
  classGroupId: string;
  courseName: string;
  day: number;
  startMin: number;
  endMin: number;
  teacherId: string;
  roomId?: string | null;
  pinned: boolean;
}

/** How many Prefer rules an option keeps, and the ones it missed. */
export interface CandidatePreferences {
  kept: number;
  total: number;
  missed: { ruleId: string; text?: string; count: number }[];
}

export interface ScheduleCandidate {
  candidateIndex: number;
  /** What sets this option apart, such as "Fewest gaps". */
  title?: string;
  sessions: ScheduleSession[];
  metrics?: {
    teacherLoadStdDev: number;
    avgGapMinutesPerClass: number;
    preferences?: CandidatePreferences;
  };
}

export interface SolverDiagnostic {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface GenerateMeta {
  requested: number;
  returned: number;
  elapsedMs: number;
  timedOut: boolean;
  seed: number;
  warnings: SolverDiagnostic[];
}

export interface GenerateResult {
  candidates: ScheduleCandidate[];
  meta: GenerateMeta;
}

/** A setup change in JSON-pointer steps (src/lib/timetable/types.ts SetupPatch). */
export type PlannerSetupPatch = { op: 'add' | 'replace' | 'remove'; path: string; value?: unknown }[];

/** Why nothing fits, and fixes the backend checked before offering them. */
export interface GenerateExplanation {
  causes: {
    text: string;
    numbers?: { needed: number; available: number; neededLabel?: string; availableLabel?: string };
  }[];
  fixes: { id: string; title: string; detail: string; patch: PlannerSetupPatch }[];
  /**
   * The setup document the explanation was worked out against. A fix's patch points into it by
   * position, so it is moved onto the planner's setup as it is now (rebasePatch) before it is applied.
   * Missing from an older backend.
   */
  base?: unknown;
}

export interface GenerateFailureData {
  /** 'internal': the answers failed the final check (SOLVER_ORACLE_MISMATCH). */
  phase: 'preSolve' | 'search' | 'internal';
  diagnostics: SolverDiagnostic[];
  partial: {
    placedSessions: ScheduleSession[];
    unplaced: { courseId: string; courseName: string; sessionIndex: number; classGroupId: string }[];
  } | null;
  explanation?: GenerateExplanation;
}

export interface PinnedSessionInput {
  courseId: string;
  sessionIndex: number;
  day: number;
  startMin: number;
  teacherId: string;
  roomId?: string | null;
}

export interface GenerateRequest {
  numCandidates?: number;
  timeBudgetMs?: number;
  seed?: number;
  pinnedSessions?: PinnedSessionInput[];
  /** Warm-start the solver from this saved schedule — returns variations of it in seconds. */
  baseScheduleId?: string;
}

export type GoLiveStatus = 'pending' | 'running' | 'done' | 'failed';

export interface ScheduleSummary {
  scheduleId: string;
  school: string;
  name: string;
  status: 'draft' | 'published';
  shareToken: string;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /** The schedule this one was copied from with new times */
  sourceScheduleId?: string | null;
  /** Carries its own breaks + school hours (a copy with new times, or a schedule that was live and got replaced) */
  hasOwnBellTimes?: boolean;
  /** yyyy-mm-dd it publishes itself (America/Toronto) */
  goLiveOn?: string | null;
  goLiveStatus?: GoLiveStatus | null;
  goLiveError?: string | null;
  /** yyyy-mm-dd it went live / last day it was live */
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

/** The breaks and school hours a schedule was made for. */
export interface BellTimes {
  fixedBlocks: Omit<FixedBlock, 'fixedBlockId'>[];
  dayTemplates: DayTemplate[];
}

export interface ScheduleDraft extends ScheduleSummary {
  sessions: ScheduleSession[];
  diagnostics?: SolverDiagnostic[] | null;
  configSnapshot?: Record<string, unknown> | null;
  /** Own bell times; null = the year's live config */
  bellTimes?: BellTimes | null;
}

// ─── Copy with new times ─────────────────────────────────────────────────

/** One editable line of a bell schedule: a period (classes move with it) or a break. */
export interface RetimeRow {
  rowId: string;
  kind: 'period' | 'break';
  label: string;
  startMin: number;
  endMin: number;
  days: number[];
  /** Breaks: the class groups it applies to (empty = whole school) */
  classGroupIds?: string[];
  /** Periods: how many classes meet in it */
  sessionCount?: number;
}

/** Grades that share period times, e.g. "Grades 1–4 · JK · SK". */
export interface RetimeBell {
  bellId: string;
  label: string;
  classGroupIds: string[];
  rows: RetimeRow[];
}

export interface RetimeHours {
  rowId: string;
  startMin: number;
  endMin: number;
  days: number[];
}

export interface RetimeModel {
  schedule: ScheduleSummary;
  bells: RetimeBell[];
  hours: RetimeHours[];
  /** Blocks such as "JK not in session" that follow the bell times automatically */
  adjustableBlocks: number;
}

export interface RetimeEdits {
  rows?: { rowId: string; startMin?: number; endMin?: number; removed?: boolean }[];
  added?: { label: string; startMin: number; endMin: number; classGroupIds: string[]; days?: number[] }[];
  hours?: { rowId: string; startMin: number; endMin: number }[];
}

export type RetimeWarningCode =
  | 'TEACHER_CLASH'
  | 'CLASS_CLASH'
  | 'ROOM_CLASH'
  | 'IN_BREAK'
  | 'OUTSIDE_HOURS'
  | 'TEACHER_UNAVAILABLE';

export interface RetimePreview {
  totals: { sessions: number; moved: number };
  movedByRow: Record<string, number>;
  adjustedBlocks: { label: string; days: number[]; from: TimeRange; to: TimeRange }[];
  unmatchedBlocks: { label: string; days: number[]; startMin: number; endMin: number }[];
  unmapped: { classGroupName: string | null; courseName: string; dayOfWeek: number; startMin: number; endMin: number }[];
  /** Only problems the new times create, not ones the schedule already had */
  warnings: { code: RetimeWarningCode; dayOfWeek: number; message: string }[];
}

export interface RetimeRequest {
  edits: RetimeEdits;
  name?: string;
  goLiveOn?: string | null;
  dryRun?: boolean;
}

/** Materialized session (published schedule; used by widget + public page) */
export interface PublishedSession {
  /**
   * This row's own id. The class views (/school-schedule, the share link) send
   * a combined lesson once per class, each copy with its own sessionId.
   */
  sessionId: string;
  /**
   * The published lesson behind the row, the same on every copy of a combined
   * lesson. Rows from before combined lessons have none: the row is the lesson
   * (lib/combinedLessons.ts).
   */
  lessonId?: string;
  scheduleId: string;
  /** The row's class: on a combined lesson's copy, the class that copy is for. */
  classGroupId?: string | null;
  classGroupName: string;
  /** Every class the lesson is for, the lesson's own first; one for an ordinary lesson. */
  classGroupIds?: string[];
  /** Their names, in the same order. */
  classGroupNames?: string[];
  courseName: string;
  plannerTeacherId?: string | null;
  teacherUserId?: string | null;
  teacherName: string;
  roomName?: string | null;
  dayOfWeek: number;
  startMin: number;
  endMin: number;
}

/** A day the school is closed (holiday, PA day) from the school calendar. */
export interface ScheduleClosure {
  title: string;
  category: string;
  /** yyyy-mm-dd, inclusive */
  startDate: string;
  /** yyyy-mm-dd, inclusive */
  endDate: string;
}

/** Everything a teacher needs to render their own published timetable. */
export interface MySchedule {
  sessions: PublishedSession[];
  /** Breaks snapshotted at publish time (Snack, Lunch, Salat) */
  fixedBlocks: FixedBlock[];
  dayTemplates: DayTemplate[];
  schedule: { scheduleId: string; name: string; publishedAt: string; effectiveFrom?: string | null } | null;
  /** Monday of the current week, yyyy-mm-dd */
  weekStart: string;
  /** School closures overlapping the current week */
  closures: ScheduleClosure[];
}

export interface PublicSchedule {
  schoolName: string;
  scheduleName: string;
  publishedAt: string;
  sessions: PublishedSession[];
}

export interface ApiResponse<T> {
  status: 'success' | 'failed';
  data: T;
  message?: string;
}
