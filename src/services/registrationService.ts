import apiClient, { noteReadOnly } from './apiClient';
import { refusalText } from '@/lib/readOnly';
import type {
  AnswerValue,
  FormsListResponse,
  FormResponse,
  FieldsResponse,
  SubmissionsListResponse,
  SubmissionResponse,
  NewCountResponse,
  CreateFormBody,
  UpdateFormBody,
  FormField,
  FormShare,
  FormStarter,
  RegistrationForm,
  SubmissionFilters,
} from './types/registration';
import type { ApiEnvelope } from './types/finance';
import type { Charge, LiveTaxRate, OfficePaymentInput } from './types/payments';

// ─── Forms ──────────────────────────────────────────────────────────

export const getForms = () =>
  apiClient<FormsListResponse>('/registration/forms');

export const getForm = (formId: string) =>
  apiClient<FormResponse>(`/registration/forms/${formId}`);

export const createForm = (body: CreateFormBody) =>
  apiClient<FormResponse>('/registration/forms', { method: 'POST', body });

export const updateForm = (formId: string, body: UpdateFormBody) =>
  apiClient<FormResponse>(`/registration/forms/${formId}`, { method: 'PUT', body });

export const deleteForm = (formId: string) =>
  apiClient<{ status: string; message: string }>(`/registration/forms/${formId}`, { method: 'DELETE' });

export const updateFormStatus = (formId: string, status: string) =>
  apiClient<FormResponse>(`/registration/forms/${formId}/status`, { method: 'PATCH', body: { status } });

// ─── Banner ─────────────────────────────────────────────────────────

export const uploadBanner = async (formId: string, file: File): Promise<FormResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const baseURL = process.env.NEXT_PUBLIC_BASE_URL;

  const response = await fetch(`${baseURL}/registration/forms/${formId}/banner`, {
    method: 'POST',
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body: formData,
  });

  if (!response.ok) {
    await noteReadOnly(response, token);
    const errorBody = await response.json();
    throw new Error(refusalText(response.status, errorBody) || 'Upload failed');
  }

  return response.json();
};

export const deleteBanner = (formId: string) =>
  apiClient<FormResponse>(`/registration/forms/${formId}/banner`, { method: 'DELETE' });

// ─── Fields ─────────────────────────────────────────────────────────

export const upsertFields = (formId: string, fields: Partial<FormField>[]) =>
  apiClient<FieldsResponse>(`/registration/forms/${formId}/fields`, {
    method: 'PUT',
    body: { fields },
  });

// ─── Starting a form, and handing it out ────────────────────────────

/** The ready-made forms, with the school's own grades in them. */
export const getFormTemplates = async (): Promise<FormStarter[]> =>
  (await apiClient<{ status: string; data: FormStarter[] }>('/registration/form-templates')).data;

/** A draft from a few words, written by AI. Nothing is saved. */
export const describeForm = async (description: string): Promise<FormStarter> =>
  (await apiClient<{ status: string; data: FormStarter }>('/registration/form-drafts', { method: 'POST', body: { description } })).data;

/** Saves a starter as the school's own draft. Without its questions it would be an empty form, so that one is taken away again. */
export const startForm = async (starter: Pick<FormStarter, 'title' | 'description' | 'fields'>): Promise<RegistrationForm> => {
  const { data: form } = await createForm({ title: starter.title, description: starter.description || undefined });
  try {
    await upsertFields(form.formId, starter.fields);
  } catch (error) {
    await deleteForm(form.formId).catch(() => {});
    throw error;
  }
  return form;
};

/** A published form's link, QR code and note. */
export const getFormShare = async (formId: string): Promise<FormShare> =>
  (await apiClient<{ status: string; data: FormShare }>(`/registration/forms/${encodeURIComponent(formId)}/share`)).data;

// ─── Submissions ────────────────────────────────────────────────────

// Serializes the multi-sort + per-field-value filters into query params shared
// by the list and export endpoints:
//   sort=fieldId:dir,fieldId:dir
//   fieldFilters=<URL-encoded JSON array of { fieldId, values }>
const serializeSortAndFilters = (params: URLSearchParams, filters: SubmissionFilters) => {
  if (filters.sorts && filters.sorts.length > 0) {
    params.set('sort', filters.sorts.map((s) => `${s.fieldId}:${s.dir}`).join(','));
  }
  const active = (filters.fieldFilters || []).filter((f) => f.values.length > 0);
  if (active.length > 0) {
    params.set('fieldFilters', JSON.stringify(active));
  }
  // 'all' is the default, so only the narrowing values are worth sending.
  if (filters.importState && filters.importState !== 'all') {
    params.set('importState', filters.importState);
  }
  if (filters.payment) params.set('payment', filters.payment);
};

export const getSubmissions = (formId: string, filters: SubmissionFilters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  serializeSortAndFilters(params, filters);
  const qs = params.toString();
  return apiClient<SubmissionsListResponse>(`/registration/forms/${formId}/submissions${qs ? `?${qs}` : ''}`);
};

export const getSubmission = (formId: string, submissionId: string) =>
  apiClient<SubmissionResponse>(`/registration/forms/${formId}/submissions/${submissionId}`);

export const updateSubmissionStatus = (submissionId: string, status: string) =>
  apiClient<SubmissionResponse>(`/registration/submissions/${submissionId}/status`, {
    method: 'PATCH',
    body: { status },
  });

export const updateSubmissionAnswers = (submissionId: string, answers: Record<string, AnswerValue>) =>
  apiClient<SubmissionResponse>(`/registration/submissions/${submissionId}/answers`, {
    method: 'PATCH',
    body: { answers },
  });

/** `family`: every child the family sent on the same form, not only this one. */
export const deleteSubmission = (submissionId: string, family = false) =>
  apiClient<{ status: string; message: string }>(`/registration/submissions/${submissionId}${family ? '?family=1' : ''}`, {
    method: 'DELETE',
  });

/** A response by its id alone, e.g. the one a student was imported from. */
export const getSubmissionById = (submissionId: string) =>
  apiClient<SubmissionResponse>(`/registration/submissions/${encodeURIComponent(submissionId)}`);

/** A link to one of a response's files. It works for five minutes, so ask each time. */
export const getSubmissionFileUrl = async (submissionId: string, fileId: string): Promise<string> => {
  const res = await apiClient<{ status: string; data: { url: string } }>(
    `/registration/submissions/${encodeURIComponent(submissionId)}/files/${encodeURIComponent(fileId)}`);
  return res.data.url;
};

/** Every file of a response, as one zip. */
export const downloadSubmissionFiles = async (submissionId: string, name: string) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/registration/submissions/${encodeURIComponent(submissionId)}/files.zip`, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (!response.ok) throw new Error('The files couldn’t be downloaded. Please try again.');
  const url = window.URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.URL.revokeObjectURL(url);
};

// ─── CSV Export ─────────────────────────────────────────────────────

export const exportSubmissions = async (formId: string, filters: SubmissionFilters = {}) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const baseURL = process.env.NEXT_PUBLIC_BASE_URL;

  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  serializeSortAndFilters(params, filters);
  const qs = params.toString();

  const response = await fetch(
    `${baseURL}/registration/forms/${formId}/submissions/export${qs ? `?${qs}` : ''}`,
    { headers: { ...(token && { Authorization: `Bearer ${token}` }) } }
  );

  if (!response.ok) throw new Error('Export failed');

  // Use the server-supplied filename from the Content-Disposition header
  // so the download uses the form's title (e.g. "Al_Haadi_Academy_..._submissions.csv")
  // instead of the form's UUID.
  const disposition = response.headers.get('Content-Disposition') || '';
  const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  const filename = filenameMatch?.[1] ? decodeURIComponent(filenameMatch[1]) : `submissions_${formId}.csv`;

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
};

// ─── Payments ───────────────────────────────────────────────────────

/** Whether the school can take card payments now, and its live tax rates, for the builder's payment field. */
export const getPaymentAvailability = () =>
  apiClient<{
    status: string;
    data: { configured: boolean; mode: 'test' | 'live' | null; online: boolean; accountStatus: string | null; taxRates?: LiveTaxRate[] };
  }>('/registration/payment-availability');

/**
 * Cash, cheque or another payment for a student who never submitted the form
 * (finance permission): the office's response, its charge and the payment in
 * one go. Refused with 409 ALREADY_ON_FORM (`data.chargeId`) when the student
 * already has a payment on this form.
 */
export const recordOfficePayment = (formId: string, body: OfficePaymentInput) =>
  apiClient<ApiEnvelope<Charge>, OfficePaymentInput>(`/registration/forms/${encodeURIComponent(formId)}/office-payments`, {
    method: 'POST',
    body,
  });

// ─── Badge Count ────────────────────────────────────────────────────

export const getNewSubmissionCount = () =>
  apiClient<NewCountResponse>('/registration/new-count');
