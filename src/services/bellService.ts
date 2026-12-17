// School bells, for staff who hold `bells` (Admin Panel → School Bells).
import apiClient from './apiClient';
import { apiUpload } from './apiUpload';
import type { DayBell } from '@/lib/bells/types';
import type {
  Bell, BellDay, BellDevice, BellInput, BellPairing, BellRingSent, BellSound, BellSoundPart, BellsPage, BellSuggestion,
} from './types/bells';

type Answer<T> = { status: string; data: T };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const call = async <T>(method: Method, path: string, body?: object): Promise<T> =>
  (await apiClient<Answer<T>, object>(`/bells${path}`, { method, body })).data;

const at = (id: string) => encodeURIComponent(id);

export const getBellsPage = () => call<BellsPage>('GET', '');

export const createBell = (bell: BellInput & { enabled?: boolean }) => call<Bell>('POST', '', bell);
export const updateBell = (id: string, changes: Partial<BellInput> & { enabled?: boolean }) => call<Bell>('PATCH', `/${at(id)}`, changes);
export const deleteBell = (id: string) => call<null>('DELETE', `/${at(id)}`);

/** Pauses every bell, or turns them back on. */
export const setBellsEnabled = (enabled: boolean) => call<{ enabled: boolean }>('PATCH', '/settings', { enabled });

/** Times in the published timetable with no bell yet. */
export const getBellSuggestions = () => call<{ name: string; bells: BellSuggestion[] }>('GET', '/timetable');
export const addBellsFromTimetable = (body: { bells: BellSuggestion[]; sound: string; ringSeconds: number | null }) =>
  call<Bell[]>('POST', '/timetable', body);

export const saveBellDay = (date: string, body: { silent: true; note?: string | null } | { silent: false; bells: DayBell[]; note?: string | null }) =>
  call<BellDay>('PUT', `/days/${at(date)}`, body);
export const deleteBellDay = (date: string) => call<null>('DELETE', `/days/${at(date)}`);

/** mp3 or wav, up to 20 MB and 10 minutes. `durationMs` is the file's length as this device measured it. */
export const uploadBellSound = async (
  file: File, name: string, part: BellSoundPart & { durationMs: number | null },
): Promise<BellSound> => {
  const form = new FormData();
  form.append('name', name);
  (['durationMs', 'startMs', 'endMs'] as const).forEach((key) => {
    if (part[key] !== null) form.append(key, String(part[key]));
  });
  form.append('file', file);
  return (await apiUpload<Answer<BellSound>>('/bells/sounds', form)).data;
};
/** Renames a sound, or changes the part that plays: only what `changes` names. */
export const updateBellSound = (id: string, changes: Partial<BellSoundPart> & { name?: string }) =>
  call<BellSound>('PATCH', `/sounds/${at(id)}`, changes);
export const deleteBellSound = (id: string) => call<null>('DELETE', `/sounds/${at(id)}`);

export const getBellDevices = () => call<BellDevice[]>('GET', '/devices');
export const createBellDevice = (name: string) => call<BellPairing>('POST', '/devices', { name });
export const newBellDeviceCode = (id: string) => call<BellPairing>('POST', `/devices/${at(id)}/code`);
export const renameBellDevice = (id: string, name: string) => call<BellDevice>('PATCH', `/devices/${at(id)}`, { name });
export const deleteBellDevice = (id: string) => call<null>('DELETE', `/devices/${at(id)}`);

/** Rings every paired device. Each has 20 seconds to answer; see its `command`. */
export const ringBellNow = (body: { sound: string; ringSeconds: number | null }) => call<BellRingSent>('POST', '/ring', body);
export const stopBellNow = () => call<BellRingSent>('POST', '/stop', {});
