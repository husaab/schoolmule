export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT';

export interface AttendanceEntry {
  studentId: string;
  status: AttendanceStatus;
  /** Absent and Late only. Left out of a save, the server keeps what it has while the mark is the same. */
  reasonId?: string | null;
  /** For staff only: families and students never see it. */
  note?: string | null;
}

/** One of the school's reasons for an absence or a late. Retired: shown on old days, not offered. */
export interface AttendanceReason {
  reasonId: string;
  label: string;
  excused: boolean;
  retired: boolean;
  /** On saved attendance, so it can be retired but not deleted. */
  inUse: boolean;
}

/** One absence or late, as the Absences page lists it. `excused` is null with no reason. */
export interface AbsenceRow {
  studentId: string;
  name: string;
  grade: string | number | null;
  date: string;
  status: 'ABSENT' | 'LATE';
  reasonId: string | null;
  reason: string | null;
  excused: boolean | null;
  note: string | null;
  /** While the mark has no reason: what the family reported for that day. */
  reported?: { reasonId: string | null; reason: string | null; excused: boolean | null; note: string | null } | null;
}

export interface AbsenceSummary {
  total: number;
  absent: number;
  late: number;
  excused: number;
  unexcused: number;
  noReason: number;
}

export interface AbsenceFilters {
  from: string;
  to: string;
  status?: string;
  reasonId?: string;
  /** 'excused', 'unexcused' or 'none' (no reason given). */
  excused?: string;
  grade?: string;
  q?: string;
}

export interface AbsenceList {
  data: AbsenceRow[];
  summary: AbsenceSummary;
  pagination: { page: number; limit: number; total: number };
}

export interface GeneralAttendanceRequest {
  attendanceDate: string; // yyyy-mm-dd
  entries: AttendanceEntry[];
  /** Students whose mark for the day is removed (they go back to unmarked). */
  cleared?: string[];
  school: string;
}

export interface ClassAttendanceRequest extends GeneralAttendanceRequest {
  classId: string;
}

export interface AttendanceResponse {
  status: string;
  message?: string;
}

/**
 * Where a class mark came from: 'general' when a save on General Attendance
 * copied it into the class, 'class' when the teacher marked it in the class.
 */
export type AttendanceSource = 'general' | 'class';

/** A saved mark as the server lists it. Class marks say where they came from. */
export interface SavedAttendanceEntry extends AttendanceEntry {
  source?: AttendanceSource;
}

export interface GetAttendanceResponse {
  status: string;
  data: SavedAttendanceEntry[];
}

// ── What families report ──

/** Away, arriving late, or picked up early. */
export type ReportKind = 'absent' | 'late' | 'early';

/** A report as it is written. Days are yyyy-mm-dd, the time is HH:MM. */
export interface ReportDraft {
  kind: ReportKind;
  from: string;
  to: string;
  time: string | null;
  reasonId: string | null;
  note: string | null;
}

interface ReportBase extends ReportDraft {
  reportId: string;
  studentId: string;
  studentName: string;
  reason: string | null;
  /** Written down by the office, e.g. after a phone call. */
  byStaff: boolean;
  createdAt: string;
}

/** A report as staff see it. */
export interface AbsenceReport extends ReportBase {
  grade: string | null;
  excused: boolean | null;
  /** Who wrote it; null when the account is gone. */
  by: string | null;
}

/** A report as a guardian sees it: another person's has no note and can't be changed. */
export interface FamilyReport extends ReportBase {
  mine: boolean;
}

/** What the parent portal needs to report an absence. `enabled` is the school's own switch. */
export interface FamilyReports {
  enabled: boolean;
  /** Today where the school is. */
  today: string;
  reasons: { reasonId: string; label: string }[];
  reports: FamilyReport[];
}

/** A school's switches, all off until it turns them on. */
export interface AbsenceSettings {
  /** Parents can report an absence. */
  familiesReport: boolean;
  /** Parents are told when their child is marked absent. */
  notifyAbsent: boolean;
  /** Also when marked late. Only together with notifyAbsent. */
  notifyLate: boolean;
  /** Parents see when the office signed their child in or out. */
  familiesSeeTimes: boolean;
}

// ── Coming in and going out ──

/** A time in a child's day, HH:MM where the school is. */
export interface SignInTime {
  direction: 'in' | 'out';
  time: string;
}

export interface SignInDraft extends SignInTime {
  day: string;
  /** Who came for the child; only when they left. */
  collectedBy: string | null;
  reasonId: string | null;
  note: string | null;
}

/** An entry in the office's log. */
export interface SignIn extends SignInDraft {
  entryId: string;
  studentId: string;
  studentName: string;
  grade: string | null;
  reason: string | null;
  excused: boolean | null;
  /** Who wrote it down; null when the account is gone. */
  by: string | null;
  createdAt: string;
}

/** What the dialog needs about one child. */
export interface SignInStudent {
  /** The guardians on file, by name only. */
  collectors: { name: string; relation: string | null }[];
  /** The child's mark on General Attendance that day. */
  status: AttendanceStatus | null;
}
