import type { PublicAnswer, PublicChild, PublicFormChildren, PublicFormResponse, PublicPaymentChoice, PublicSeats, PublicSubmitResponse, UploadTicket } from './types/registration';
import type { PublicPayment } from './types/payments';

const baseURL = process.env.NEXT_PUBLIC_BASE_URL;

/**
 * Fetch a published form for public rendering (no auth required). `v=2` says
 * this page knows guardians, several children and seats. One that takes no
 * responses now throws a PublicFormError: NOT_OPEN_YET, CLOSED or FULL, with
 * the form's `title` and `schoolName`.
 */
export const getPublicForm = async (
  schoolSlug: string,
  formSlug: string
): Promise<PublicFormResponse> => {
  const response = await fetch(
    `${baseURL}/registration/public/${encodeURIComponent(schoolSlug)}/${encodeURIComponent(formSlug)}?v=2`
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({ message: 'Form not found' }));
    throw new PublicFormError(errorBody.message || 'Form not found', response.status, errorBody.code || null, errorBody.data);
  }

  return response.json();
};

/** The signed-in person's token, if any. Public forms work without one. */
const authToken = (): string | null =>
  typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

/**
 * A signed-in parent's children at the form's school, so the form can ask
 * which child it is for. Anyone else (or a failure) gets nobody.
 */
export const getPublicFormChildren = async (schoolSlug: string, formSlug: string): Promise<PublicFormChildren> => {
  const token = authToken();
  if (!token) return { signedIn: false, children: [] };
  try {
    const response = await fetch(
      `${baseURL}/registration/public/${encodeURIComponent(schoolSlug)}/${encodeURIComponent(formSlug)}/children`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) return { signedIn: false, children: [] };
    const body = await response.json();
    return body.data as PublicFormChildren;
  } catch {
    return { signedIn: false, children: [] };
  }
};

/** A form the server won't take as it is. `code`: FORM_CHANGED, FILES_GONE (`data.fileIds`), ALREADY_SENT (`data.payPath`), SEATS_CHANGED and FULL (`data.seats`, `data.waits`), BUSY… */
export class PublicFormError extends Error {
  code: string | null;
  status: number;
  data: { fileIds?: string[]; payPath?: string | null; seats?: PublicSeats | null; waits?: boolean[]; title?: string; schoolName?: string };
  constructor(message: string, status: number, code: string | null, data: PublicFormError['data'] = {}) {
    super(message);
    this.name = 'PublicFormError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/** One file of a form: its place, that it arrived, or taking it off. No sign-in: the file's secret is the key. */
const uploadRequest = async <T>(schoolSlug: string, formSlug: string, path: string, body: object): Promise<T> => {
  const response = await fetch(
    `${baseURL}/registration/public/${encodeURIComponent(schoolSlug)}/${encodeURIComponent(formSlug)}/uploads${path}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  );
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new PublicFormError(answer.message || 'The upload didn’t work', response.status, answer.code || null);
  return answer.data as T;
};

export const reserveUpload = (schoolSlug: string, formSlug: string, body: { fieldId: string; fileName: string; sizeBytes: number; mimeType: string }) =>
  uploadRequest<UploadTicket>(schoolSlug, formSlug, '', body);

export const completeUpload = (schoolSlug: string, formSlug: string, fileId: string, secret: string) =>
  uploadRequest<{ fileId: string }>(schoolSlug, formSlug, `/${encodeURIComponent(fileId)}/complete`, { secret });

export const removeUpload = (schoolSlug: string, formSlug: string, fileId: string, secret: string) =>
  uploadRequest<void>(schoolSlug, formSlug, `/${encodeURIComponent(fileId)}/remove`, { secret });

/**
 * Submit a public form (no auth required). `answers` are the family's;
 * `children` has each child's own (one on a form for one child). A signed-in
 * parent says which of their children each is for; the token goes with it.
 */
export const submitPublicForm = async (
  schoolSlug: string,
  formSlug: string,
  answers: Record<string, PublicAnswer>,
  honeypotFields: { website?: string; url?: string; homepage?: string } = {},
  payment: PublicPaymentChoice | null = null,
  children: PublicChild[] = [],
  wordingVersion: string | null = null
): Promise<PublicSubmitResponse> => {
  const token = authToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(
    `${baseURL}/registration/public/${encodeURIComponent(schoolSlug)}/${encodeURIComponent(formSlug)}/submit`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ answers, ...honeypotFields, ...(payment ? { payment } : {}), ...(children.length ? { children } : {}), ...(wordingVersion ? { wordingVersion } : {}) }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({ message: 'Submission failed' }));
    throw new PublicFormError(errorBody.message || 'Submission failed', response.status, errorBody.code || null, errorBody.data);
  }

  return response.json();
};

/** A payment error the page can act on: `code` is the server's (PAYMENTS_UNAVAILABLE, NOTHING_OWED…). */
export class PublicPaymentError extends Error {
  code: string | null;
  status: number;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.name = 'PublicPaymentError';
    this.status = status;
    this.code = code;
  }
}

const paymentRequest = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${baseURL}/registration/public/payments/${path}`, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new PublicPaymentError(body.message || 'Something went wrong', response.status, body.code || null);
  return body.data as T;
};

/**
 * A family's payment link (no sign-in; the token is the secret). Coming back
 * from Stripe, pass Stripe's session id so the payment is confirmed at once.
 * A stored sign-in goes along, so a shop order placed by this parent says
 * `order.mine` (and the page offers My orders); without one it reads the same.
 */
export const getPublicPayment = (token: string, sessionId?: string | null) => {
  const auth = authToken();
  return paymentRequest<PublicPayment>(
    `${encodeURIComponent(token)}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}`,
    auth ? { headers: { Authorization: `Bearer ${auth}` } } : undefined
  );
};

/** What opening a payment gives back: Stripe's page (`url`), or what Stripe.js needs to show the form inside ours. */
export interface StartedPayment {
  url: string | null;
  /** Embedded only: the Checkout Session's client secret, and the school's account it is on. */
  clientSecret?: string | null;
  stripeAccountId?: string | null;
  /** It turned out to be paid already. */
  paid: boolean;
}

/**
 * Opens a payment for what is still owed: Stripe's own page by default, or
 * (`ui: 'embedded'`) Stripe's form to show inside our page.
 */
export const startPublicPayment = (token: string, ui: 'hosted' | 'embedded' = 'hosted') =>
  paymentRequest<StartedPayment>(`${encodeURIComponent(token)}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ui }),
  });
