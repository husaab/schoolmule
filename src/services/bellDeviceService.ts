// What the bell screen asks the server. It has its own token and no signed-in
// user, so it never goes through apiClient: an expired staff session on the
// same device must not stop the bells, and a refused token here must not sign
// anyone out.
import { BellDeviceRevoked } from '@/lib/bells/runner';
import type { SyncAnswer } from '@/lib/bells/types';

const baseURL = process.env.NEXT_PUBLIC_BASE_URL;
const TIMEOUT_MS = 15_000;

/** Where the device keeps its token. */
export const BELL_TOKEN_KEY = 'sm.bell.token';

const post = async <T>(path: string, body: object, token?: string): Promise<T> => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${baseURL}/bells/device${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
    const answer = (await res.json().catch(() => ({}))) as { data?: T; code?: string; message?: string };
    if (res.status === 401 && answer.code === 'BELL_DEVICE_REVOKED') throw new BellDeviceRevoked();
    if (!res.ok || answer.data === undefined) throw new Error(answer.message || 'Something went wrong. Try again.');
    return answer.data;
  } finally {
    clearTimeout(timer);
  }
};

export type BellPairingAnswer = { token: string; deviceId: string; name: string; schoolName: string };

/** Swaps the code from School Bells for this device's token. */
export const pairBellDevice = (code: string, platform: 'web' | 'ios' | 'android', appVersion: string) =>
  post<BellPairingAnswer>('/pair', { code, platform, appVersion });

export const syncBellDevice = (token: string, body: object) => post<SyncAnswer>('/sync', body, token);

/** Removes this device from the school's list. */
export const unpairBellDevice = (token: string) => post<null>('/unpair', {}, token);
