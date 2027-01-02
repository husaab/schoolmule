import apiClient from './apiClient';
import {
  ParentSummaryResponse,
  ChildGradesResponse,
  ChildAttendanceResponse,
  ChildFeedbackResponse,
  ParentCalendarResponse,
  RecentPublicationsResponse,
  MarkPublicationsSeenResponse,
  ChildWeeklySummaryResponse,
  ParentPortalResponse,
  SentReportCard,
} from './types/parentPortal';
import type { FamilyRecord } from './types/highSchool';
import type { FamilyReport, FamilyReports, ReportDraft } from './types/attendance';

/**
 * Fetch the parent overview summary (all linked children, one call)
 * GET /parent-portal/summary
 */
export const getParentSummary = async (termId?: string): Promise<ParentSummaryResponse> => {
  const query = termId ? `?termId=${encodeURIComponent(termId)}` : '';
  return apiClient<ParentSummaryResponse>(`/parent-portal/summary${query}`);
};

/**
 * Fetch grades for one linked child. One engine only: blank cells carry no
 * weight, flagged-missing cells count as 0, excused cells never count.
 * GET /parent-portal/students/:studentId/grades
 */
export const getChildGrades = async (
  studentId: string,
  termId?: string
): Promise<ChildGradesResponse> => {
  const params = new URLSearchParams();
  if (termId) params.set('termId', termId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiClient<ChildGradesResponse>(
    `/parent-portal/students/${encodeURIComponent(studentId)}/grades${query}`
  );
};

/**
 * Fetch day-by-day attendance for one linked child (defaults to the active term)
 * GET /parent-portal/students/:studentId/attendance
 */
export const getChildAttendance = async (
  studentId: string,
  opts?: { from?: string; to?: string; termId?: string }
): Promise<ChildAttendanceResponse> => {
  const params = new URLSearchParams();
  if (opts?.from) params.set('from', opts.from);
  if (opts?.to) params.set('to', opts.to);
  if (opts?.termId) params.set('termId', opts.termId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiClient<ChildAttendanceResponse>(
    `/parent-portal/students/${encodeURIComponent(studentId)}/attendance${query}`
  );
};

/**
 * Fetch teacher feedback + progress reports for one linked child
 * GET /parent-portal/students/:studentId/feedback
 */
export const getChildFeedback = async (studentId: string): Promise<ChildFeedbackResponse> => {
  return apiClient<ChildFeedbackResponse>(
    `/parent-portal/students/${encodeURIComponent(studentId)}/feedback`
  );
};

/**
 * A Grade 9 to 12 child's courses, credits and progress toward the diploma;
 * null when there is none, or the school doesn't show it.
 * GET /parent-portal/students/:studentId/high-school
 */
export const getChildHighSchool = async (studentId: string): Promise<FamilyRecord | null> =>
  (await apiClient<ParentPortalResponse<FamilyRecord | null>>(`/parent-portal/students/${encodeURIComponent(studentId)}/high-school`)).data ?? null;

/**
 * Every report card sent to the family for a child in Grades 9 to 12, newest first
 * GET /parent-portal/students/:studentId/report-cards
 */
export const getChildReportCards = async (studentId: string): Promise<SentReportCard[]> =>
  (await apiClient<ParentPortalResponse<SentReportCard[]>>(`/parent-portal/students/${encodeURIComponent(studentId)}/report-cards`)).data ?? [];

/**
 * Fetch the school calendar (school comes from the JWT server-side)
 * GET /parent-portal/calendar
 */
export const getParentCalendar = async (
  opts: { academicYear?: string; from?: string; to?: string } = {}
): Promise<ParentCalendarResponse> => {
  const params = new URLSearchParams();
  if (opts.academicYear) params.set('academicYear', opts.academicYear);
  if (opts.from) params.set('from', opts.from);
  if (opts.to) params.set('to', opts.to);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiClient<ParentCalendarResponse>(`/parent-portal/calendar${query}`);
};

/**
 * Newest published marks across every linked child, for the dashboard feed.
 * GET /parent-portal/recent-publications
 */
export const getRecentPublications = async (limit = 8): Promise<RecentPublicationsResponse> => {
  return apiClient<RecentPublicationsResponse>(
    `/parent-portal/recent-publications?limit=${encodeURIComponent(String(limit))}`
  );
};

/**
 * Clear the NEW badges for every linked child.
 * POST /parent-portal/recent-publications/seen
 */
export const markPublicationsSeen = async (): Promise<MarkPublicationsSeenResponse> => {
  return apiClient<MarkPublicationsSeenResponse>('/parent-portal/recent-publications/seen', {
    method: 'POST',
  });
};

/**
 * AI-written summary of one child's past week. Always resolves; check
 * `unavailable` rather than relying on it to throw.
 * GET /parent-portal/students/:studentId/weekly-summary
 */
export const getChildWeeklySummary = async (
  studentId: string,
  termId?: string
): Promise<ChildWeeklySummaryResponse> => {
  const query = termId ? `?termId=${encodeURIComponent(termId)}` : '';
  return apiClient<ChildWeeklySummaryResponse>(
    `/parent-portal/students/${encodeURIComponent(studentId)}/weekly-summary${query}`
  );
};

// ── Telling the school about an absence ──

const reports = async <T>(path = '', method = 'GET', body?: unknown): Promise<T> =>
  (await apiClient<{ data: T }>(`/parent-portal/absence-reports${path}`, { method, ...(body !== undefined && { body }) } as Parameters<typeof apiClient>[1])).data;

export const getMyAbsenceReports = () => reports<FamilyReports>();
export const reportAbsence = (studentIds: string[], report: ReportDraft) => reports<FamilyReport[]>('', 'POST', { studentIds, ...report });
export const changeMyAbsenceReport = (reportId: string, report: ReportDraft) => reports<FamilyReport>(`/${reportId}`, 'PATCH', report);
export const cancelMyAbsenceReport = (reportId: string) => reports<{ reportId: string }>(`/${reportId}`, 'DELETE');
