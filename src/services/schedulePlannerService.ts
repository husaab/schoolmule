// File: src/services/schedulePlannerService.ts
// Admin Schedule Planner API (all endpoints are school-scoped by the JWT).

import apiClient, { noteReadOnly } from './apiClient';
import { refusalText } from '@/lib/readOnly';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import type {
  ApiResponse,
  ClassGroup,
  CourseRequirement,
  DayTemplate,
  FixedBlock,
  GenerateFailureData,
  GenerateRequest,
  GenerateResult,
  PeriodRule,
  PlannerConfig,
  PlannerRoom,
  PlannerSettings,
  PlannerTeacher,
  MySchedule,
  RetimeModel,
  RetimePreview,
  RetimeRequest,
  ScheduleDraft,
  ScheduleSession,
  ScheduleSummary,
} from './types/schedulePlanner';

const BASE = '/schedule-planner';

// ─── Config & settings ────────────────────────────────────────────────────

export const getPlannerConfig = async (): Promise<ApiResponse<PlannerConfig>> =>
  apiClient<ApiResponse<PlannerConfig>>(`${BASE}/config`);

export const updatePlannerSettings = async (
  payload: Partial<PlannerSettings>
): Promise<ApiResponse<PlannerSettings>> =>
  apiClient<ApiResponse<PlannerSettings>, Partial<PlannerSettings>>(`${BASE}/settings`, {
    method: 'PATCH',
    body: payload,
  });

// ─── Teachers ─────────────────────────────────────────────────────────────

export type TeacherInput = Partial<Omit<PlannerTeacher, 'plannerTeacherId' | 'school'>>;

export const createPlannerTeacher = async (
  payload: TeacherInput
): Promise<ApiResponse<PlannerTeacher>> =>
  apiClient<ApiResponse<PlannerTeacher>, TeacherInput>(`${BASE}/teachers`, {
    method: 'POST',
    body: payload,
  });

export const updatePlannerTeacher = async (
  teacherId: string,
  payload: TeacherInput
): Promise<ApiResponse<PlannerTeacher>> =>
  apiClient<ApiResponse<PlannerTeacher>, TeacherInput>(
    `${BASE}/teachers/${encodeURIComponent(teacherId)}`,
    { method: 'PATCH', body: payload }
  );

export const deletePlannerTeacher = async (
  teacherId: string
): Promise<ApiResponse<PlannerTeacher>> =>
  apiClient<ApiResponse<PlannerTeacher>>(`${BASE}/teachers/${encodeURIComponent(teacherId)}`, {
    method: 'DELETE',
  });

// ─── Rooms ────────────────────────────────────────────────────────────────

export type RoomInput = { name?: string; capacityNote?: string | null };

export const createPlannerRoom = async (payload: RoomInput): Promise<ApiResponse<PlannerRoom>> =>
  apiClient<ApiResponse<PlannerRoom>, RoomInput>(`${BASE}/rooms`, {
    method: 'POST',
    body: payload,
  });

export const updatePlannerRoom = async (
  roomId: string,
  payload: RoomInput
): Promise<ApiResponse<PlannerRoom>> =>
  apiClient<ApiResponse<PlannerRoom>, RoomInput>(`${BASE}/rooms/${encodeURIComponent(roomId)}`, {
    method: 'PATCH',
    body: payload,
  });

export const deletePlannerRoom = async (roomId: string): Promise<ApiResponse<PlannerRoom>> =>
  apiClient<ApiResponse<PlannerRoom>>(`${BASE}/rooms/${encodeURIComponent(roomId)}`, {
    method: 'DELETE',
  });

// ─── Class groups & courses ───────────────────────────────────────────────

export type ClassGroupInput = { name?: string; grade?: string | null; sortOrder?: number };

export const createClassGroup = async (
  payload: ClassGroupInput
): Promise<ApiResponse<ClassGroup>> =>
  apiClient<ApiResponse<ClassGroup>, ClassGroupInput>(`${BASE}/class-groups`, {
    method: 'POST',
    body: payload,
  });

export const updateClassGroup = async (
  classGroupId: string,
  payload: ClassGroupInput
): Promise<ApiResponse<ClassGroup>> =>
  apiClient<ApiResponse<ClassGroup>, ClassGroupInput>(
    `${BASE}/class-groups/${encodeURIComponent(classGroupId)}`,
    { method: 'PATCH', body: payload }
  );

export const deleteClassGroup = async (classGroupId: string): Promise<ApiResponse<ClassGroup>> =>
  apiClient<ApiResponse<ClassGroup>>(`${BASE}/class-groups/${encodeURIComponent(classGroupId)}`, {
    method: 'DELETE',
  });

export type CourseInput = Partial<Omit<CourseRequirement, 'courseId' | 'classGroupId'>>;

export const createCourse = async (
  classGroupId: string,
  payload: CourseInput
): Promise<ApiResponse<CourseRequirement>> =>
  apiClient<ApiResponse<CourseRequirement>, CourseInput>(
    `${BASE}/class-groups/${encodeURIComponent(classGroupId)}/courses`,
    { method: 'POST', body: payload }
  );

export const updateCourse = async (
  courseId: string,
  payload: CourseInput
): Promise<ApiResponse<CourseRequirement>> =>
  apiClient<ApiResponse<CourseRequirement>, CourseInput>(
    `${BASE}/courses/${encodeURIComponent(courseId)}`,
    { method: 'PATCH', body: payload }
  );

export const deleteCourse = async (courseId: string): Promise<ApiResponse<CourseRequirement>> =>
  apiClient<ApiResponse<CourseRequirement>>(`${BASE}/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });

// ─── Day templates & fixed blocks ─────────────────────────────────────────

export const replaceDayTemplates = async (
  days: DayTemplate[]
): Promise<ApiResponse<DayTemplate[]>> =>
  apiClient<ApiResponse<DayTemplate[]>, { days: DayTemplate[] }>(`${BASE}/day-templates`, {
    method: 'PUT',
    body: { days },
  });

export type FixedBlockInput = Partial<Omit<FixedBlock, 'fixedBlockId'>>;

export const createFixedBlock = async (
  payload: FixedBlockInput
): Promise<ApiResponse<FixedBlock>> =>
  apiClient<ApiResponse<FixedBlock>, FixedBlockInput>(`${BASE}/fixed-blocks`, {
    method: 'POST',
    body: payload,
  });

export const updateFixedBlock = async (
  fixedBlockId: string,
  payload: FixedBlockInput
): Promise<ApiResponse<FixedBlock>> =>
  apiClient<ApiResponse<FixedBlock>, FixedBlockInput>(
    `${BASE}/fixed-blocks/${encodeURIComponent(fixedBlockId)}`,
    { method: 'PATCH', body: payload }
  );

export const deleteFixedBlock = async (fixedBlockId: string): Promise<ApiResponse<FixedBlock>> =>
  apiClient<ApiResponse<FixedBlock>>(`${BASE}/fixed-blocks/${encodeURIComponent(fixedBlockId)}`, {
    method: 'DELETE',
  });

// ─── Period rules ─────────────────────────────────────────────────────────

export type PeriodRuleInput = Partial<Omit<PeriodRule, 'ruleId'>>;

export const createPeriodRule = async (payload: PeriodRuleInput): Promise<ApiResponse<PeriodRule>> =>
  apiClient<ApiResponse<PeriodRule>, PeriodRuleInput>(`${BASE}/period-rules`, {
    method: 'POST',
    body: payload,
  });

export const updatePeriodRule = async (
  ruleId: string,
  payload: PeriodRuleInput
): Promise<ApiResponse<PeriodRule>> =>
  apiClient<ApiResponse<PeriodRule>, PeriodRuleInput>(
    `${BASE}/period-rules/${encodeURIComponent(ruleId)}`,
    { method: 'PATCH', body: payload }
  );

export const deletePeriodRule = async (ruleId: string): Promise<ApiResponse<PeriodRule>> =>
  apiClient<ApiResponse<PeriodRule>>(`${BASE}/period-rules/${encodeURIComponent(ruleId)}`, {
    method: 'DELETE',
  });

// ─── Generate & schedules ─────────────────────────────────────────────────

export type GenerateOutcome =
  | { ok: true; result: GenerateResult }
  | { ok: false; message: string; failure: GenerateFailureData | null };

/**
 * POST /generate — custom fetch (not apiClient) so that 422 infeasibility
 * responses keep their full diagnostics payload instead of collapsing to a
 * single error message. Must mirror apiClient's X-School-Year header, or the
 * backend falls back to the ACTIVE year and generates against different
 * planner data than the rest of the UI is showing.
 */
export const generateSchedules = async (payload: GenerateRequest): Promise<GenerateOutcome> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const selectedYearId =
    typeof window === 'undefined' ? null : useSchoolYearStore.getState().selectedYearId;
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(selectedYearId ? { 'X-School-Year': selectedYearId } : {}),
    },
    body: JSON.stringify(payload),
  });
  await noteReadOnly(res, token);
  const body = await res.json();
  if (res.ok) {
    return { ok: true, result: body.data as GenerateResult };
  }
  return {
    ok: false,
    message: refusalText(res.status, body) || 'Failed to generate schedules',
    failure: res.status === 422 ? (body.data as GenerateFailureData) : null,
  };
};

export const listSchedules = async (): Promise<ApiResponse<ScheduleSummary[]>> =>
  apiClient<ApiResponse<ScheduleSummary[]>>(`${BASE}/schedules`);

export const getSchedule = async (scheduleId: string): Promise<ApiResponse<ScheduleDraft>> =>
  apiClient<ApiResponse<ScheduleDraft>>(`${BASE}/schedules/${encodeURIComponent(scheduleId)}`);

export type SaveScheduleInput = {
  name: string;
  sessions: ScheduleSession[];
  diagnostics?: unknown;
  configSnapshot?: unknown;
};

export const saveSchedule = async (
  payload: SaveScheduleInput
): Promise<ApiResponse<ScheduleDraft>> =>
  apiClient<ApiResponse<ScheduleDraft>, SaveScheduleInput>(`${BASE}/schedules`, {
    method: 'POST',
    body: payload,
  });

export const updateSchedule = async (
  scheduleId: string,
  payload: Partial<SaveScheduleInput>
): Promise<ApiResponse<ScheduleDraft>> =>
  apiClient<ApiResponse<ScheduleDraft>, Partial<SaveScheduleInput>>(
    `${BASE}/schedules/${encodeURIComponent(scheduleId)}`,
    { method: 'PATCH', body: payload }
  );

export const deleteSchedule = async (scheduleId: string): Promise<ApiResponse<ScheduleSummary>> =>
  apiClient<ApiResponse<ScheduleSummary>>(`${BASE}/schedules/${encodeURIComponent(scheduleId)}`, {
    method: 'DELETE',
  });

export const publishSchedule = async (scheduleId: string): Promise<ApiResponse<ScheduleDraft>> =>
  apiClient<ApiResponse<ScheduleDraft>>(
    `${BASE}/schedules/${encodeURIComponent(scheduleId)}/publish`,
    { method: 'POST' }
  );

// ─── Copy with new times + go-live dates ──────────────────────────────────

/** GET /schedules/:id/retime — the schedule's bells, ready to edit. */
export const getRetimeModel = async (scheduleId: string): Promise<ApiResponse<RetimeModel>> =>
  apiClient<ApiResponse<RetimeModel>>(`${BASE}/schedules/${encodeURIComponent(scheduleId)}/retime`);

/** POST /schedules/:id/retime with dryRun — what would move, and new problems. Writes nothing. */
export const previewRetime = async (
  scheduleId: string,
  payload: Omit<RetimeRequest, 'dryRun' | 'name' | 'goLiveOn'>
): Promise<ApiResponse<RetimePreview>> =>
  apiClient<ApiResponse<RetimePreview>, RetimeRequest>(
    `${BASE}/schedules/${encodeURIComponent(scheduleId)}/retime`,
    { method: 'POST', body: { ...payload, dryRun: true } }
  );

/** POST /schedules/:id/retime — save the copy as a new draft (optionally going live on a date). */
export const createRetimedSchedule = async (
  scheduleId: string,
  payload: Omit<RetimeRequest, 'dryRun'>
): Promise<ApiResponse<{ schedule: ScheduleDraft; preview: RetimePreview }>> =>
  apiClient<ApiResponse<{ schedule: ScheduleDraft; preview: RetimePreview }>, RetimeRequest>(
    `${BASE}/schedules/${encodeURIComponent(scheduleId)}/retime`,
    { method: 'POST', body: { ...payload, dryRun: false } }
  );

/** PUT /schedules/:id/go-live — set, move or retry (yyyy-mm-dd), or remove (null). */
export const setScheduleGoLive = async (
  scheduleId: string,
  goLiveOn: string | null
): Promise<ApiResponse<ScheduleSummary>> =>
  apiClient<ApiResponse<ScheduleSummary>, { goLiveOn: string | null }>(
    `${BASE}/schedules/${encodeURIComponent(scheduleId)}/go-live`,
    { method: 'PUT', body: { goLiveOn } }
  );

export type SchedulePdfView = 'class' | 'teacher' | 'day';

/** Download formats. A multi-page PNG export arrives as a .zip of images. */
export type ScheduleExportFormat = 'pdf' | 'png' | 'docx';

export interface SchedulePdfFilter {
  teacherId?: string;
  classGroupId?: string;
}

export const getSchedulePdfUrl = (
  scheduleId: string,
  view?: SchedulePdfView,
  filter?: SchedulePdfFilter,
  format: ScheduleExportFormat = 'pdf'
): string => {
  const params = new URLSearchParams();
  if (view === 'teacher' || view === 'day') params.set('view', view);
  if (format !== 'pdf') params.set('format', format);
  if (filter?.teacherId) params.set('teacherId', filter.teacherId);
  if (filter?.classGroupId) params.set('classGroupId', filter.classGroupId);
  const qs = params.toString();
  return `${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/schedules/${encodeURIComponent(
    scheduleId
  )}/pdf${qs ? `?${qs}` : ''}`;
};

/**
 * Fetches a binary export. Must mirror apiClient's X-School-Year header — the
 * backend falls back to the ACTIVE year when it is absent, so a download taken
 * while viewing a past year would silently contain the current year's
 * schedule instead of the one on screen.
 */
const fetchWithAuth = async (url: string, errorMessage: string): Promise<Blob> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const yearId = useSchoolYearStore.getState().selectedYearId;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (yearId) headers['X-School-Year'] = yearId;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(errorMessage);
  return res.blob();
};

const EXTENSION_BY_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'application/zip': 'zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

/**
 * PDFs open in a new tab like before; images, zips and Word files can't be
 * viewed inline, so they download. The extension follows what the server sent
 * (a multi-page PNG export is a zip).
 */
const deliverBlob = (blob: Blob, fileBase: string): void => {
  const url = URL.createObjectURL(blob);
  if (blob.type === 'application/pdf') {
    window.open(url, '_blank');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileBase.replace(/[^\w.-]+/g, '_')}.${EXTENSION_BY_TYPE[blob.type] ?? 'bin'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

const FORMAT_LABEL: Record<ScheduleExportFormat, string> = { pdf: 'PDF', png: 'image', docx: 'Word document' };

/** Exports a schedule (admin planner) in the chosen format and view. */
export const exportSchedule = async (
  scheduleId: string,
  format: ScheduleExportFormat,
  view?: SchedulePdfView,
  filter?: SchedulePdfFilter,
  fileBase = 'schedule'
): Promise<void> => {
  const blob = await fetchWithAuth(
    getSchedulePdfUrl(scheduleId, view, filter, format),
    `Failed to export ${FORMAT_LABEL[format]}`
  );
  deliverBlob(blob, fileBase);
};

// ─── Teacher widget ───────────────────────────────────────────────────────

export const getMySchedule = async (): Promise<ApiResponse<MySchedule>> =>
  apiClient<ApiResponse<MySchedule>>(`${BASE}/my-schedule`);

/** Staff (admins and teachers): the published timetable with every teacher's sessions. */
export const getSchoolSchedule = async (): Promise<ApiResponse<MySchedule>> =>
  apiClient<ApiResponse<MySchedule>>(`${BASE}/school-schedule`);

/** The logged-in teacher's own weekly schedule as a PDF (new tab), PNG or Word file. */
export const exportMySchedule = async (format: ScheduleExportFormat = 'pdf'): Promise<void> => {
  const qs = format === 'pdf' ? '' : `?format=${format}`;
  const blob = await fetchWithAuth(
    `${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/my-schedule/pdf${qs}`,
    `Failed to export ${FORMAT_LABEL[format]}`
  );
  deliverBlob(blob, 'my-schedule');
};

/** Downloads the logged-in teacher's schedule as an .ics calendar file. */
export const downloadMyScheduleIcs = async (): Promise<void> => {
  const blob = await fetchWithAuth(
    `${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/my-schedule/ics`,
    'Failed to export calendar'
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'my-schedule.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};
