import apiClient from './apiClient';
import type {
  StatusesResponse,
  StatusResponse,
  StatusUsageResponse,
  DeleteStatusResponse,
  StatusColor,
} from './types/registrationStatus';

/**
 * The school's submission statuses, ordered. Shared by every form, so this is
 * not scoped to a form id.
 */
export const getStatuses = () =>
  apiClient<StatusesResponse>('/registration/statuses');

/** `takesSeat`: whether a response with it takes a seat on a form that has a limit. */
export const createStatus = (label: string, color: StatusColor, takesSeat: boolean) =>
  apiClient<StatusResponse>('/registration/statuses', { method: 'POST', body: { label, color, takesSeat } });

/** The key never changes once submissions use it. `takesSeat` is for the school's own statuses; the built-in ones have theirs. */
export const updateStatus = (statusId: string, label: string, color: StatusColor, takesSeat?: boolean) =>
  apiClient<StatusResponse>(`/registration/statuses/${statusId}`, { method: 'PUT', body: { label, color, takesSeat } });

/** How many submissions use this status, so the delete dialog can warn first. */
export const getStatusUsage = (statusId: string) =>
  apiClient<StatusUsageResponse>(`/registration/statuses/${statusId}/usage`);

/**
 * Deletes a custom status. `reassignTo` (a status key) is required when the
 * status is still in use; without it the request is refused with 409.
 */
export const deleteStatus = (statusId: string, reassignTo?: string) =>
  apiClient<DeleteStatusResponse>(`/registration/statuses/${statusId}`, {
    method: 'DELETE',
    body: { reassignTo },
  });

export const reorderStatuses = (statusIds: string[]) =>
  apiClient<StatusesResponse>('/registration/statuses-order', { method: 'PUT', body: { statusIds } });
