export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT';

export interface AttendanceEntry {
  studentId: string;
  status: AttendanceStatus;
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
