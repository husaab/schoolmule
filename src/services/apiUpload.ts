// services/apiUpload.ts
//
// apiClient always JSON-encodes its body, which cannot carry files. This is
// the multipart twin: same base URL, same Authorization and X-School-Year
// headers, same ApiError on a non-2xx response — but the body is a FormData
// and the browser sets Content-Type (with the boundary) itself.

import { ApiError, handleSessionFailure, noteSaved } from './apiClient';
import { refusalText } from '@/lib/readOnly';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';

const baseURL = process.env.NEXT_PUBLIC_BASE_URL;

const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
};

export async function apiUpload<T>(
  endpoint: string,
  form: FormData,
  options: { method?: 'POST' | 'PATCH' | 'PUT' } = {},
): Promise<T> {
  const token = getToken();
  const selectedYearId =
    typeof window === 'undefined' ? null : useSchoolYearStore.getState().selectedYearId;

  const response = await fetch(`${baseURL}${endpoint}`, {
    method: options.method ?? 'POST',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(selectedYearId && { 'X-School-Year': selectedYearId }),
    },
    body: form,
  });

  if (!response.ok) {
    let errorBody: { message?: string; code?: string; data?: unknown; file?: unknown } = {};
    try {
      errorBody = await response.json();
    } catch {
      // A proxy or multer failure may answer with no JSON body at all.
    }
    await handleSessionFailure(response.status, errorBody, token);
    throw new ApiError(refusalText(response.status, errorBody) || 'Something went wrong', {
      status: response.status,
      code: errorBody.code ?? null,
      // `file`: which of the files sent it is about, from 0 (list import).
      data: errorBody.data ?? (typeof errorBody.file === 'number' ? { file: errorBody.file } : null),
    });
  }

  noteSaved();
  return response.json() as Promise<T>;
}

export default apiUpload;
