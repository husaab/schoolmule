// Staff check-in (/api/staff-check-in). The server stamps every tap with its
// own time and decides from the request's address whether it came from the
// school network: nothing here sends a date or a time for one's own tap.
import apiClient, { ApiError, handleSessionFailure } from "./apiClient";
import { useSchoolYearStore } from "@/store/useSchoolYearStore";
import type {
  CheckInBoard,
  CheckInDay,
  CheckInSettings,
  CheckInSetup,
  DataResponse,
  PersonDay,
} from "./types/staffCheckIn";

const BASE = "/staff-check-in";

/** Which client tapped: React Native says so itself, so the app needs no patch for it. */
export const CLIENT_SOURCE: "app" | "web" =
  typeof navigator !== "undefined" && navigator.product === "ReactNative" ? "app" : "web";

const data = <T>(p: Promise<DataResponse<T>>) => p.then((r) => r.data);

// ─── Own ───────────────────────────────────────────────────────────────

export const getCheckInToday = () => data(apiClient<DataResponse<CheckInDay>>(`${BASE}/today`));

/** Check in or out. A 403 OFF_NETWORK carries the day (with the refused try) in `data`. */
export const tapCheckIn = (action: "in" | "out") =>
  data(apiClient<DataResponse<CheckInDay>>(`${BASE}/tap`, { method: "POST", body: { action, source: CLIENT_SOURCE } }));

/** Absent today, from anywhere. */
export const markAbsentToday = (note?: string | null) =>
  data(apiClient<DataResponse<CheckInDay>>(`${BASE}/absent`, { method: "POST", body: { note: note ?? null, source: CLIENT_SOURCE } }));

/** SchoolMule was opened: the server notes "seen at school" when this is the school network. */
export const pingSeenAtSchool = () => apiClient<{ status: string }>(`${BASE}/seen`, { method: "POST", body: {} });

// ─── Office (staff_attendance) ─────────────────────────────────────────

export const getCheckInBoard = (date?: string) =>
  data(apiClient<DataResponse<CheckInBoard>>(`${BASE}/board${date ? `?date=${encodeURIComponent(date)}` : ""}`));

export const getPersonCheckInDay = (userId: string, date: string) =>
  data(apiClient<DataResponse<PersonDay>>(`${BASE}/people/${encodeURIComponent(userId)}/day?date=${encodeURIComponent(date)}`));

export const addOfficeTap = (body: { userId: string; date: string; action: "in" | "out" | "absent"; time: string; reason: string }) =>
  data(apiClient<DataResponse<PersonDay>>(`${BASE}/taps`, { method: "POST", body }));

export const changeOfficeTap = (eventId: string, body: { time: string; action?: "in" | "out" | "absent"; reason: string }) =>
  data(apiClient<DataResponse<PersonDay>>(`${BASE}/taps/${encodeURIComponent(eventId)}`, { method: "PATCH", body }));

export const removeOfficeTap = (eventId: string, reason: string) =>
  data(apiClient<DataResponse<PersonDay>>(`${BASE}/taps/${encodeURIComponent(eventId)}/remove`, { method: "POST", body: { reason } }));

// Settings: every change answers with the whole settings page.
const setup = (path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown) =>
  data(apiClient<DataResponse<CheckInSetup>>(`${BASE}/setup${path}`, { method, body }));

export const getCheckInSetup = () => data(apiClient<DataResponse<CheckInSetup>>(`${BASE}/setup`));
/** Saves the network this device is on. */
export const addCurrentNetwork = (label: string) => setup("/networks", "POST", { label });
export const renameNetwork = (id: string, label: string) => setup(`/networks/${encodeURIComponent(id)}`, "PATCH", { label });
export const removeNetwork = (id: string) => setup(`/networks/${encodeURIComponent(id)}`, "DELETE");
export const addWifiFreeDay = (body: { startDate: string; endDate?: string | null; reason?: string | null }) => setup("/wifi-free-days", "POST", body);
export const updateWifiFreeDay = (id: string, body: { startDate: string; endDate?: string | null; reason?: string | null }) =>
  setup(`/wifi-free-days/${encodeURIComponent(id)}`, "PATCH", body);
export const removeWifiFreeDay = (id: string) => setup(`/wifi-free-days/${encodeURIComponent(id)}`, "DELETE");
export const saveCheckInSettings = (body: CheckInSettings) => setup("/settings", "PUT", body);
export const setExpectedTime = (userId: string, body: { rule: "fixed" | "first_class"; time?: string | null }) =>
  setup(`/expected-times/${encodeURIComponent(userId)}`, "PUT", body);
export const clearExpectedTime = (userId: string) => setup(`/expected-times/${encodeURIComponent(userId)}`, "DELETE");

// ─── The export (browser: a file download) ─────────────────────────────

export interface CheckInExportOptions {
  from?: string | null;
  to?: string | null;
  format: "xlsx" | "csv";
  sheet?: "days" | "taps";
}

export const checkInExportPath = (o: CheckInExportOptions) => {
  const params = new URLSearchParams({ format: o.format, ...(o.sheet ? { sheet: o.sheet } : {}) });
  if (o.from) params.set("from", o.from);
  if (o.to) params.set("to", o.to);
  return `${BASE}/export?${params.toString()}`;
};

/** Downloads the check-in times as Excel (both sheets) or one sheet as CSV. */
export async function downloadCheckInExport(o: CheckInExportOptions): Promise<void> {
  const failMessage = "Could not export the check-in times. Try again.";
  const token = typeof window === "undefined" ? null : localStorage.getItem("auth_token");
  const yearId = typeof window === "undefined" ? null : useSchoolYearStore.getState().selectedYearId;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (yearId) headers["X-School-Year"] = yearId;
  let res: Response;
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${checkInExportPath(o)}`, { headers });
  } catch {
    throw new ApiError(failMessage, { status: 0 });
  }
  if (!res.ok) {
    let body: { message?: string; code?: string | null } | null = null;
    try {
      body = await res.json();
    } catch {
      // Not JSON: keep our own sentence.
    }
    await handleSessionFailure(res.status, body, token);
    throw new ApiError(body?.message || failMessage, { status: res.status, code: body?.code ?? null });
  }
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `staff-check-in.${o.format}`;
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
