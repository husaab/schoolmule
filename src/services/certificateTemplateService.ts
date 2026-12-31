// File: src/services/certificateTemplateService.ts
// Certificate Templates. Backend: /api/certificate-templates.

import apiClient, { ApiError, handleSessionFailure } from './apiClient';
import { refusalText } from '@/lib/readOnly';
import type {
  CertificateDesign,
  CertificatePreview,
  CertificatePreviewRequest,
  CertificateSetup,
  CertificateSuggestion,
  CertificateTemplate,
  CertificateTemplateList,
} from './types/certificateTemplate';

const BASE = '/certificate-templates';
const id = (v: string) => encodeURIComponent(v);

export const listCertificateTemplates = () => apiClient<CertificateTemplateList>(BASE);

/** What the builder needs before it opens: what the school has on file and its logo's colours. */
export const getCertificateSetup = () => apiClient<CertificateSetup>(`${BASE}/setup`);

export const getCertificateTemplate = (templateId: string) => apiClient<CertificateTemplate>(`${BASE}/${id(templateId)}`);

export const createCertificateTemplate = (payload: { name: string; design: CertificateDesign; isDefault?: boolean }) =>
  apiClient<CertificateTemplate, typeof payload>(BASE, { method: 'POST', body: payload });

/** Only what the payload names changes. */
export const updateCertificateTemplate = (
  templateId: string,
  payload: { name?: string; design?: CertificateDesign; isDefault?: boolean },
) => apiClient<CertificateTemplate, typeof payload>(`${BASE}/${id(templateId)}`, { method: 'PATCH', body: payload });

export const deleteCertificateTemplate = (templateId: string) =>
  apiClient<{ deleted: boolean; templateId: string }>(`${BASE}/${id(templateId)}`, { method: 'DELETE' });

/** The certificate as a small page to show in a frame. */
export const previewCertificate = (payload: CertificatePreviewRequest) =>
  apiClient<CertificatePreview, CertificatePreviewRequest>(`${BASE}/preview`, { method: 'POST', body: payload });

/** The real PDF of a preview, as an object URL to open in a new tab. */
export const previewCertificatePdf = async (payload: CertificatePreviewRequest): Promise<string> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/preview.pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: response.statusText }));
    await handleSessionFailure(response.status, body, token);
    throw new ApiError(refusalText(response.status, body) || 'Could not make the PDF', { status: response.status, data: body });
  }
  return URL.createObjectURL(await response.blob());
};

/** The design as loose pieces, laid out to match what it prints now. Nothing is saved. */
export const toFreeCertificateLayout = (design: CertificateDesign) =>
  apiClient<{ design: CertificateDesign }, { design: CertificateDesign }>(`${BASE}/free-layout`, { method: 'POST', body: { design } });

/** A picture of the school's own for a free layout (a border, a seal, a background): its storage path. */
export const uploadCertificatePicture = async (file: File): Promise<{ path: string }> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${BASE}/uploads`, {
    method: 'POST',
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body: form,
  });
  const body = await response.json().catch(() => ({ message: response.statusText }));
  if (!response.ok) {
    await handleSessionFailure(response.status, body, token);
    throw new ApiError(refusalText(response.status, body) || 'The picture could not be saved', { status: response.status, data: body });
  }
  return body as { path: string };
};

/** Three designs for the occasion described, built on the design the builder has open. */
export const suggestCertificateDesigns = (prompt: string, design: CertificateDesign) =>
  apiClient<{ designs: CertificateSuggestion[] }, { prompt: string; design: CertificateDesign }>(`${BASE}/suggest`, {
    method: 'POST',
    body: { prompt, design },
  });

/** The template a Student View prints with from now on (null = the school's default). */
export const setStudentViewCertificateTemplate = (viewId: string, templateId: string | null) =>
  apiClient<{ status: string; data: { viewId: string; certificateTemplateId: string | null } }, { templateId: string | null }>(
    `/student-views/${id(viewId)}/certificate-template`,
    { method: 'PUT', body: { templateId } },
  );
