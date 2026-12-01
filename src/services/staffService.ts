// src/services/staffService.ts

import apiClient from './apiClient';
import {
  StaffListResponse,
  StaffResponse,
  StaffRequest,
  DeleteStaffResponse,
  StaffAccountsResponse,
  StaffSyncRequest,
  StaffSyncResponse,
  StaffDirectorySettingsResponse
} from './types/staff';

/**
 * Fetch all staff members for a specific school
 * GET /api/staff?school=<school>
 */
export const getStaffBySchool = async (school: string): Promise<StaffListResponse> => {
  const url = `/staff?school=${encodeURIComponent(school)}`;
  return apiClient<StaffListResponse>(url);
};

/**
 * Fetch a specific staff member by ID
 * GET /api/staff/:staffId
 */
export const getStaffById = async (staffId: string): Promise<StaffResponse> => {
  const url = `/staff/${encodeURIComponent(staffId)}`;
  return apiClient<StaffResponse>(url);
};

/**
 * Create a new staff member
 * POST /api/staff
 */
export const createStaff = async (payload: StaffRequest): Promise<StaffResponse> => {
  const url = '/staff';
  return apiClient<StaffResponse>(url, {
    method: 'POST',
    body: payload
  });
};

/**
 * Update an existing staff member
 * PATCH /api/staff/:staffId
 */
export const updateStaff = async (
  staffId: string, 
  payload: Partial<StaffRequest> & { school: string }
): Promise<StaffResponse> => {
  const url = `/staff/${encodeURIComponent(staffId)}`;
  return apiClient<StaffResponse>(url, {
    method: 'PATCH',
    body: payload
  });
};

/**
 * Who can see the directory: families and staff, or staff only (every role).
 * GET /api/staff/settings
 */
export const getStaffDirectorySettings = async (): Promise<StaffDirectorySettingsResponse> =>
  apiClient<StaffDirectorySettingsResponse>('/staff/settings');

/**
 * Let families see the directory, or keep it for staff (needs `users`).
 * PUT /api/staff/settings
 */
export const updateStaffDirectorySettings = async (visibleToFamilies: boolean): Promise<StaffDirectorySettingsResponse> =>
  apiClient<StaffDirectorySettingsResponse>('/staff/settings', { method: 'PUT', body: { visibleToFamilies } });

/**
 * The school's teacher and admin accounts, each with what a linked entry
 * would show and whether one exists (needs `users`).
 * GET /api/staff/accounts
 */
export const getStaffAccounts = async (): Promise<StaffAccountsResponse> =>
  apiClient<StaffAccountsResponse>('/staff/accounts');

/**
 * Add an entry for each account and link typed-in entries to theirs, at once.
 * POST /api/staff/sync
 */
export const syncStaff = async (payload: StaffSyncRequest): Promise<StaffSyncResponse> =>
  apiClient<StaffSyncResponse>('/staff/sync', { method: 'POST', body: payload });

export interface DeleteStaffPayload {
  school: string;
}

/**
 * Delete a staff member
 * DELETE /api/staff/:staffId
 */
export const deleteStaff = async (
  staffId: string, 
  school: string
): Promise<DeleteStaffResponse> => {
  const url = `/staff/${encodeURIComponent(staffId)}`;
  return apiClient<DeleteStaffResponse>(url, {
    method: 'DELETE',
    body: { school }
  });
};
