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
