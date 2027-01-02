import apiClient from './apiClient';
import {
  GeneralAttendanceRequest,
  ClassAttendanceRequest,
  AttendanceResponse,
  GetAttendanceResponse,
  AbsenceFilters,
  AbsenceList,
  AttendanceReason,
  AbsenceReport,
  AbsenceSettings,
  ReportDraft,
} from './types/attendance';

/**
 * POST /attendance/general
 * body: { attendanceDate, entries, school }
 */
export const submitGeneralAttendance = async (
  payload: GeneralAttendanceRequest
): Promise<AttendanceResponse> => {
  return apiClient<AttendanceResponse>(`/attendance/general`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
};

/**
 * POST /attendance/class
 */
export const submitClassAttendance = async (
  payload: ClassAttendanceRequest
): Promise<AttendanceResponse> => {
  return apiClient<AttendanceResponse>(`/attendance/class`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
};

/**
 * GET /attendance/general?date=...&school=...
 */
export const getGeneralAttendanceByDate = async (
  date: string,
  school: string
): Promise<GetAttendanceResponse> => {
  const qs = `?date=${encodeURIComponent(date)}&school=${encodeURIComponent(school)}`;
  return apiClient<GetAttendanceResponse>(`/attendance/general${qs}`);
};

/**
 * GET /attendance/class/:classId?date=YYYY-MM-DD
 */
export const getClassAttendanceByDate = async (
  classId: string,
  date: string
): Promise<GetAttendanceResponse> => {
  return apiClient<GetAttendanceResponse>(
    `/attendance/class/${encodeURIComponent(classId)}?date=${encodeURIComponent(date)}`
  );
};

// ── Absences over a range ───────────────────────────────────────────────────

const absenceQuery = (filters: AbsenceFilters, page?: number): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (page && page > 1) params.set('page', String(page));
  return params.toString();
};

/** GET /attendance/general/absences: absences and lates, newest first, with counts of all that match. */
export const getAbsences = (filters: AbsenceFilters, page = 1): Promise<AbsenceList> =>
  apiClient<AbsenceList>(`/attendance/general/absences?${absenceQuery(filters, page)}`);

/** Saves every absence and late that matches as a CSV file. */
export const downloadAbsences = async (filters: AbsenceFilters): Promise<void> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/attendance/general/absences.csv?${absenceQuery(filters)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('The absences could not be exported.');
  const url = window.URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `absences_${filters.from}_to_${filters.to}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
};

// ── The school's reasons (every change answers the whole list) ──────────────

const reasonsCall = async (path = '', method = 'GET', body?: unknown): Promise<AttendanceReason[]> =>
  (await apiClient<{ data: AttendanceReason[] }>(`/attendance/reasons${path}`, { method, ...(body !== undefined && { body }) } as Parameters<typeof apiClient>[1])).data;

export const getAttendanceReasons = () => reasonsCall();
export const createAttendanceReason = (reason: { label: string; excused: boolean }) => reasonsCall('', 'POST', reason);
export const updateAttendanceReason = (id: string, patch: { label?: string; excused?: boolean; retired?: boolean }) => reasonsCall(`/${id}`, 'PATCH', patch);
export const orderAttendanceReasons = (reasonIds: string[]) => reasonsCall('/order', 'PUT', { reasonIds });
export const deleteAttendanceReason = (id: string) => reasonsCall(`/${id}`, 'DELETE');

// ── What families report, and the school's switches ──────────────────────────

const data = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> =>
  (await apiClient<{ data: T }>(`/attendance${path}`, { method, ...(body !== undefined && { body }) } as Parameters<typeof apiClient>[1])).data;

export const getAbsenceSettings = () => data<AbsenceSettings>('/settings');
export const saveAbsenceSettings = (patch: Partial<AbsenceSettings>) => data<AbsenceSettings>('/settings', 'PUT', patch);

/** Every report that covers any of these days, the whole school's. */
export const getAbsenceReports = (from: string, to: string = from) => data<AbsenceReport[]>(`/general/reports?from=${from}&to=${to}`);
/** The same for one class on one day. */
export const getClassAbsenceReports = (classId: string, date: string) => data<AbsenceReport[]>(`/class/${encodeURIComponent(classId)}/reports?date=${date}`);
/** The office writes one down for a family. */
export const createAbsenceReport = (studentIds: string[], report: ReportDraft) => data<AbsenceReport[]>('/general/reports', 'POST', { studentIds, ...report });
export const updateAbsenceReport = (reportId: string, report: ReportDraft) => data<AbsenceReport>(`/general/reports/${reportId}`, 'PATCH', report);
export const deleteAbsenceReport = (reportId: string) => data<{ reportId: string }>(`/general/reports/${reportId}`, 'DELETE');
