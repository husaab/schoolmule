// services/twoStepService.ts: two-step sign-in, for somebody signed in
// (Settings) and for the school (School Settings). The sign-in's own code is
// in authService. Every change needs a code first: ask(), then the change with
// the ticket and what was typed.
import apiClient from './apiClient';
import type { AppAdded, AppSetup, CodeQuestion, SchoolAsks, SchoolSignIn, TwoStepStatus } from './types/twoStep';

type Answer<T> = { status: string; data: T };
type Proof = { ticket: string; code: string };

export const getTwoStep = () => apiClient<Answer<TwoStepStatus>>('/two-step');

export const askForCode = () => apiClient<Answer<CodeQuestion>>('/two-step/ask', { method: 'POST', body: {} });
export const resendCode = (ticket: string) =>
  apiClient<Answer<{ email: string; minutes: number }>>('/two-step/resend', { method: 'POST', body: { ticket } });

/** Codes by email from now on (also instead of an authenticator app). */
export const turnOnEmailCodes = (proof: Proof) => apiClient<Answer<TwoStepStatus>>('/two-step', { method: 'PUT', body: proof });
export const turnOffTwoStep = (proof: Proof) => apiClient<Answer<TwoStepStatus>>('/two-step/off', { method: 'POST', body: proof });

export const startApp = (proof: Proof) => apiClient<Answer<AppSetup>>('/two-step/app', { method: 'POST', body: proof });
/** `proof` is the setup's ticket and a code from the new app. */
export const confirmApp = (proof: Proof) => apiClient<Answer<AppAdded>>('/two-step/app/confirm', { method: 'POST', body: proof });
export const newRecoveryCodes = (proof: Proof) => apiClient<Answer<AppAdded>>('/two-step/recovery-codes', { method: 'POST', body: proof });

export const forgetDevice = (id: string) => apiClient<Answer<TwoStepStatus>>(`/two-step/devices/${id}`, { method: 'DELETE' });
export const forgetAllDevices = () => apiClient<Answer<TwoStepStatus>>('/two-step/devices', { method: 'DELETE' });

// Full administrators
export const getSchoolSignIn = () => apiClient<Answer<SchoolSignIn>>('/two-step/school');
export const saveSchoolSignIn = (ask: SchoolAsks) => apiClient<Answer<SchoolSignIn>>('/two-step/school', { method: 'PUT', body: { ask } });
