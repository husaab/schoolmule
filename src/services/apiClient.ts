// services/apiClient.ts
import { isReadOnlyRefusal, refusalText, saysSchoolIsPaused } from '@/lib/readOnly';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import { useUserStore } from '@/store/useUserStore';

const baseURL = process.env.NEXT_PUBLIC_BASE_URL;

// Get token function (avoid circular import)
const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
};

/**
 * What apiClient throws on a non-2xx response. It is still an Error whose
 * message is the server's `message` (so existing `err.message` callers are
 * unchanged), with the HTTP status, the server's `code` and its `data`
 * attached for callers that need to tell failures apart.
 */
export class ApiError extends Error {
  status: number;
  code: string | null;
  data: unknown;

  constructor(message: string, opts: { status: number; code?: string | null; data?: unknown }) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.code = opts.code ?? null;
    this.data = opts.data ?? null;
  }
}

export const isApiError = (err: unknown): err is ApiError => err instanceof ApiError;

type ErrorBody = { code?: string | null; message?: string } | null | undefined;

// verifyUserMiddleware's 403 for a JWT minted before the account was approved.
// The message fallback covers a backend deployed without `code`; remove it
// once the backend carrying ACCOUNT_NOT_VERIFIED is live.
const isAccountNotVerified = (status: number, body: ErrorBody): boolean =>
  status === 403 &&
  (body?.code === 'ACCOUNT_NOT_VERIFIED' || /not fully verified/i.test(body?.message ?? ''));

// The school's account is paused: every signed-in request is refused.
const isSchoolSuspended = (status: number, body: ErrorBody): boolean => status === 403 && body?.code === 'SCHOOL_SUSPENDED';

/**
 * Shared by every fetch wrapper: signs the user out when the response says
 * the session is dead (401) or stale (403 ACCOUNT_NOT_VERIFIED), or the school
 * is paused (403 SCHOOL_SUSPENDED). Every handler is idempotent and
 * preview-aware; see services/sessionExpiry.ts. A read-only school (402
 * SCHOOL_READ_ONLY) signs nobody out: services/schoolReadOnly.ts says so.
 */
export const handleSessionFailure = async (status: number, body: ErrorBody, sentToken: string | null): Promise<void> => {
  if (typeof window === 'undefined') return;
  if (status === 401) {
    const { handleUnauthorized } = await import('./sessionExpiry');
    await handleUnauthorized(sentToken);
  } else if (isAccountNotVerified(status, body)) {
    const { handleAccountNotVerified } = await import('./sessionExpiry');
    await handleAccountNotVerified(sentToken);
  } else if (isSchoolSuspended(status, body)) {
    const { handleSchoolSuspended } = await import('./sessionExpiry');
    await handleSchoolSuspended(sentToken);
  } else if (isReadOnlyRefusal(status, body)) {
    const { handleSchoolReadOnly } = await import('./schoolReadOnly');
    void handleSchoolReadOnly(sentToken);
  }
};

/**
 * For a request made with plain fetch: when the school is read-only, say so as
 * apiClient does. Any other answer is left alone, and the body stays unread.
 */
export const noteReadOnly = async (response: Response, sentToken: string | null): Promise<void> => {
  if (response.status === 402) await handleSessionFailure(402, await response.clone().json().catch(() => null), sentToken);
};

/**
 * A save went through. When the session still says the school is read-only, it
 * may have a plan by now: the session is read again (once, however many saves),
 * so the line above an open page goes away.
 */
export const noteSaved = (): void => {
  if (typeof window === 'undefined' || useUserStore.getState().user.schoolBilling?.state !== 'read_only') return;
  void import('./schoolReadOnly').then(({ handleSavedWhileReadOnly }) => handleSavedWhileReadOnly());
};

/** What a refusal says beside its message: how long to wait (asked too soon), or the new amounts (a plan's price changed). */
const besideMessage = ({ retryAfterSeconds, preview }: { retryAfterSeconds?: unknown; preview?: unknown }): object | null =>
  typeof retryAfterSeconds === 'number' ? { retryAfterSeconds } : preview ? { preview } : null;

interface ApiClientOptions<T = unknown> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: T;
  headers?: HeadersInit;
  /** Let the request outlive the page (a save sent from pagehide). */
  keepalive?: boolean;
  /** Statuses that are an answer here, not something gone wrong (a feature that is off): thrown, never reported. */
  expected?: readonly number[];
  /** Stops waiting for the answer. The server may still finish the work. */
  signal?: AbortSignal;
}

async function apiClient<T, B = unknown>(
    endpoint: string,
        { method = 'GET', body, headers = {}, keepalive, expected = [], signal }: ApiClientOptions<B> = {}
): Promise<T> {
    const token = getToken();

    const selectedYearId =
        typeof window === 'undefined' ? null : useSchoolYearStore.getState().selectedYearId;

    const config: RequestInit = {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: `Bearer ${token}` }),
            ...(selectedYearId && { 'X-School-Year': selectedYearId }),
            ...headers,
        },
        // Remove credentials since we're using JWT tokens instead of cookies
        ...(keepalive && { keepalive: true }),
        ...(signal && { signal }),
    };

    if (body) {
        config.body = JSON.stringify(body);
    }

    const response = await fetch(`${baseURL}${endpoint}`, config);
    if (!response.ok) {
        // A proxy or crash page is HTML, not JSON: keep the status, not a SyntaxError.
        let errorBody: { code?: string | null; message?: string; data?: unknown; retryAfterSeconds?: unknown; preview?: unknown } = {};
        try {
            errorBody = await response.json();
        } catch {
            errorBody = { message: response.statusText || `Request failed (${response.status})` };
        }

        // A refused sign-in is a verdict on the credentials, not on any
        // session already in storage; never let a wrong password sign
        // someone out. Starting a school (/start) has no session to lose.
        if (!['/auth/login', '/auth/register', '/auth/google', '/auth/email-link', '/auth/two-step', '/auth/student-qr', '/auth/student-invite', '/public/school-signup/'].some((p) => endpoint.startsWith(p))) {
            await handleSessionFailure(response.status, errorBody, token);
        }

        // Writes attempted during an admin "view as" preview. The server
        // refuses them all; say so in one consistent, friendly way.
        if (response.status === 403 && errorBody.code === 'IMPERSONATION_READ_ONLY' && typeof window !== 'undefined') {
            const { useNotificationStore } = await import('@/store/useNotificationStore');
            useNotificationStore.getState().showNotification(
                "You're in a read-only preview — exit it to make changes",
                'error'
            );
        }

        // The caller's role doesn't cover this (or no longer does: an admin
        // may have just changed it). One toast, and the session is re-read so
        // the menus and the router catch up. A 401 SESSION_REVOKED (archived
        // account) already signed out above, like any 401.
        if (response.status === 403 && errorBody.code === 'PERMISSION_DENIED' && typeof window !== 'undefined') {
            const { handlePermissionDenied } = await import('./permissionDenied');
            void handlePermissionDenied();
        }

        // Session failures are expected flow, not errors worth a report.
        if (response.status !== 401 && !expected.includes(response.status) && errorBody.code !== 'ACCOUNT_NOT_VERIFIED' && errorBody.code !== 'SCHOOL_SUSPENDED' && !saysSchoolIsPaused(errorBody.code) && typeof window !== 'undefined') {
            const { reportClientEvent } = await import('./clientErrors');
            reportClientEvent({
                kind: 'api_failure',
                message: `${method} ${endpoint.split('?')[0]} → ${response.status}: ${errorBody.message || 'Something went wrong'}`,
                requestId: response.headers.get('X-Request-Id'),
                status: response.status,
            });
        }

        throw new ApiError(refusalText(response.status, errorBody) || 'Something went wrong', {
            status: response.status,
            code: errorBody.code ?? null,
            data: errorBody.data ?? besideMessage(errorBody),
        });
    }

    if (method !== 'GET') noteSaved();
    return response.json() as Promise<T>;
}

export default apiClient;
