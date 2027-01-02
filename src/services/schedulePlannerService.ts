// File: src/services/schedulePlannerService.ts
// Admin Schedule Planner API (all endpoints are school-scoped by the JWT).

import apiClient, { noteReadOnly } from './apiClient';
import { READ_ONLY_MESSAGE, isReadOnlyRefusal, refusalText } from '@/lib/readOnly';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import type {
  ApiResponse,
  ClassGroup,
  CourseRequirement,
  DayTemplate,
  FixedBlock,
  GenerateExplanation,
  GenerateFailureData,
  GenerateRequest,
  GenerateResult,
  PeriodRule,
  PlannerConfig,
  PlannerRule,
  PlannerRuleInput,
  PlannerRoom,
  PlannerSettings,
  PlannerTeacher,
  MySchedule,
  RetimeModel,
  RetimePreview,
  RetimeRequest,
  ScheduleCandidate,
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

// ─── Rules (Must and Prefer, of the new kinds) ────────────────────────────
// The older teach/keep-free rules stay under /period-rules above.

export const listPlannerRules = async (): Promise<ApiResponse<PlannerRule[]>> =>
  apiClient<ApiResponse<PlannerRule[]>>(`${BASE}/rules`);

/** A body the backend can't use is a 400 with a plain message, thrown as an ApiError. */
export const createPlannerRule = async (payload: PlannerRuleInput): Promise<ApiResponse<PlannerRule>> =>
  apiClient<ApiResponse<PlannerRule>, PlannerRuleInput>(`${BASE}/rules`, {
    method: 'POST',
    body: payload,
  });

export const updatePlannerRule = async (
  ruleId: string,
  payload: PlannerRuleInput
): Promise<ApiResponse<PlannerRule>> =>
  apiClient<ApiResponse<PlannerRule>, PlannerRuleInput>(`${BASE}/rules/${encodeURIComponent(ruleId)}`, {
    method: 'PATCH',
    body: payload,
  });

export const deletePlannerRule = async (ruleId: string): Promise<ApiResponse<unknown>> =>
  apiClient<ApiResponse<unknown>>(`${BASE}/rules/${encodeURIComponent(ruleId)}`, {
    method: 'DELETE',
  });

// ─── Generate & schedules ─────────────────────────────────────────────────

/**
 * Why a generate gave no timetable. Each is said in plain words, never as the
 * raw error: busy (503) and internal can be tried again; needsCpsat can't until
 * the new scheduler is switched on; infeasible may carry an explanation;
 * readOnly (402 SCHOOL_READ_ONLY) can't until the school has a plan again.
 */
export type GenerateFailureKind = 'infeasible' | 'busy' | 'needsCpsat' | 'internal' | 'rateLimited' | 'readOnly' | 'error';

export type GenerateOutcome =
  | { ok: true; result: GenerateResult }
  | {
      ok: false;
      kind: GenerateFailureKind;
      /** The HTTP status; 0 when the request never got an answer. */
      status: number;
      message: string;
      failure: GenerateFailureData | null;
      explanation?: GenerateExplanation;
    };

/** What a failed generate says when the backend's own words can't be shown. */
export const GENERATE_MESSAGES: Record<GenerateFailureKind, string> = {
  infeasible: 'No timetable fits the current setup.',
  busy: 'The scheduler is busy. Try again in a minute.',
  needsCpsat: "This timetable needs the new scheduler. It isn't switched on yet.",
  internal: 'Something went wrong building this timetable. Try again, or change a rule.',
  rateLimited: 'Too many timetables at once. Wait a minute and try again.',
  readOnly: READ_ONLY_MESSAGE,
  error: "The timetable couldn't be made. Check your connection and try again.",
};

type Loose = Record<string, unknown>;
const isLoose = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const textOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const codesOf = (data: Loose | null): string[] =>
  Array.isArray(data?.diagnostics)
    ? (data.diagnostics as unknown[]).map((d) => (isLoose(d) ? textOf(d.code) : '')).filter(Boolean)
    : [];

const explanationOf = (v: unknown): GenerateExplanation | undefined =>
  isLoose(v) && Array.isArray(v.causes) && Array.isArray(v.fixes) ? (v as unknown as GenerateExplanation) : undefined;

/** A failed generate's answer as one plain outcome. */
export function readGenerateFailure(status: number, body: unknown): Extract<GenerateOutcome, { ok: false }> {
  const b = isLoose(body) ? body : {};
  const data = isLoose(b.data) ? b.data : null;
  const refusal = b as { code?: string | null; message?: string };
  // A read-only school's words are the same everywhere (lib/readOnly.ts).
  const own = textOf(refusalText(status, refusal));
  const fail = (kind: GenerateFailureKind, message: string, failure: GenerateFailureData | null = null) =>
    ({ ok: false as const, kind, status, message, failure });

  if (isReadOnlyRefusal(status, refusal)) return fail('readOnly', GENERATE_MESSAGES.readOnly);

  const needsCpsat = [b.code, b.error, data?.code, data?.phase].includes('NEEDS_CPSAT') || codesOf(data).includes('NEEDS_CPSAT');
  if (needsCpsat) return fail('needsCpsat', GENERATE_MESSAGES.needsCpsat);
  if (status === 503) return fail('busy', own || GENERATE_MESSAGES.busy);
  if (status === 429) return fail('rateLimited', own || GENERATE_MESSAGES.rateLimited);
  if (status === 422) {
    const failure = (data as unknown as GenerateFailureData | null) ?? null;
    if (data?.phase === 'internal' || codesOf(data).includes('SOLVER_ORACLE_MISMATCH')) {
      return fail('internal', GENERATE_MESSAGES.internal, failure);
    }
    const explanation = explanationOf(data?.explanation) ?? explanationOf(b.explanation);
    return { ...fail('infeasible', own || GENERATE_MESSAGES.infeasible, failure), ...(explanation ? { explanation } : {}) };
  }
  // A 4xx carries the backend's words for people ("Add at least one teacher"); a 5xx may not.
  return fail('error', status > 0 && status < 500 && own ? own : GENERATE_MESSAGES.error);
}

/** The options as candidates; a newer backend may call them `options`. */
function readGenerateResult(data: unknown): GenerateResult {
  const d = isLoose(data) ? data : {};
  const list = (Array.isArray(d.candidates) ? d.candidates : Array.isArray(d.options) ? d.options : []) as ScheduleCandidate[];
  const candidates = list.map((c, i) => ({ ...c, candidateIndex: typeof c.candidateIndex === 'number' ? c.candidateIndex : i }));
  return { ...(d as unknown as GenerateResult), candidates };
}

/**
 * POST /generate — custom fetch (not apiClient) so that 422 infeasibility
 * responses keep their full diagnostics payload instead of collapsing to a
 * single error message. Must mirror apiClient's X-School-Year header, or the
 * backend falls back to the ACTIVE year and generates against different
 * planner data than the rest of the UI is showing. Never throws: a network
 * failure or a page that isn't JSON is an `error` outcome.
 */
export const generateSchedules = async (payload: GenerateRequest): Promise<GenerateOutcome> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const selectedYearId =
    typeof window === 'undefined' ? null : useSchoolYearStore.getState().selectedYearId;
  let res: Response;
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(selectedYearId ? { 'X-School-Year': selectedYearId } : {}),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return readGenerateFailure(0, null);
  }
  await noteReadOnly(res, token);
  const body: unknown = await res.json().catch(() => null);
  if (res.ok && isLoose(body)) {
    return { ok: true, result: readGenerateResult(body.data) };
  }
  return readGenerateFailure(res.ok ? 0 : res.status, body);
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
