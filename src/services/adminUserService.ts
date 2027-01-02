import apiClient from './apiClient';
import {
  AdminUserResponse,
  ImpersonationStart,
  InvitedUser,
  InviteUserRequest,
  ParentInviteStatus,
  ParentsOnFile,
  SchoolUser,
  SchoolUserDetails,
  UpdateSchoolUserRequest,
} from './types/adminUser';
import type { TwoStepMethod } from './types/twoStep';
import type { PreviewView } from '@/lib/previewViews';

// Admin-only. The backend scopes every call to the signed-in admin's school.

/** GET /admin/users */
export const getSchoolUsers = () =>
  apiClient<AdminUserResponse<SchoolUser[]>>('/admin/users');

/** GET /admin/users/:id — account plus classes, homeroom, staff profile, children */
export const getSchoolUserDetails = (userId: string) =>
  apiClient<AdminUserResponse<SchoolUserDetails>>(`/admin/users/${userId}`);

/** GET /admin/users/parents-on-file — who is on the students' files and has no account yet */
export const getParentsOnFile = () =>
  apiClient<AdminUserResponse<ParentsOnFile>>('/admin/users/parents-on-file');

/** POST /admin/users/invite-parents — up to ten of them: the server waits 0.6 s between two emails */
export const inviteParentsOnFile = (emails: string[]) =>
  apiClient<AdminUserResponse<{ results: { email: string; status: ParentInviteStatus }[] }>>('/admin/users/invite-parents', {
    method: 'POST',
    body: { emails },
  });

/** POST /admin/users — creates a pre-approved account and emails a set-password link */
export const inviteSchoolUser = (payload: InviteUserRequest) =>
  apiClient<AdminUserResponse<InvitedUser>>('/admin/users', {
    method: 'POST',
    body: payload,
  });

/** POST /admin/users/:id/resend-invite */
export const resendSchoolUserInvite = (userId: string) =>
  apiClient<{ status: string; message?: string }>(`/admin/users/${userId}/resend-invite`, {
    method: 'POST',
  });

/** DELETE /admin/users/:id/two-step-app — full administrators: their phone is gone, they go back to emailed codes */
export const removeTwoStepApp = (userId: string) =>
  apiClient<AdminUserResponse<{ twoStep: TwoStepMethod | null }>>(`/admin/users/${userId}/two-step-app`, { method: 'DELETE' });

/** PATCH /admin/users/:id */
export const updateSchoolUser = (userId: string, payload: UpdateSchoolUserRequest) =>
  apiClient<AdminUserResponse<SchoolUser>>(`/admin/users/${userId}`, {
    method: 'PATCH',
    body: payload,
  });

/** POST /admin/users/:id/archive — keeps records, hides from staff lists, revokes access */
export const archiveSchoolUser = (userId: string) =>
  apiClient<AdminUserResponse<SchoolUser>>(`/admin/users/${userId}/archive`, {
    method: 'POST',
  });

/** POST /admin/users/:id/unarchive */
export const unarchiveSchoolUser = (userId: string) =>
  apiClient<AdminUserResponse<SchoolUser>>(`/admin/users/${userId}/unarchive`, {
    method: 'POST',
  });

/** DELETE /admin/users/:id */
export const deleteSchoolUser = (userId: string) =>
  apiClient<{ status: string; message?: string }>(`/admin/users/${userId}`, {
    method: 'DELETE',
  });

/**
 * POST /admin/users/:id/impersonate — "View as". Returns a read-only preview
 * token for a teacher or parent; see services/impersonation.ts for how it is
 * swapped in. `view` opens a dual-role teacher in their parent portal instead
 * of the teacher portal; omitted, the preview starts in their database role.
 *
 * `adminToken` sends the call as the admin while a preview is already running:
 * the stored session token is then the read-only preview token, which the
 * server refuses on every POST, so the parked admin token has to be used instead.
 */
export const impersonateSchoolUser = (userId: string, view?: PreviewView, adminToken?: string) =>
  apiClient<AdminUserResponse<ImpersonationStart>, { view?: PreviewView }>(`/admin/users/${userId}/impersonate`, {
    method: 'POST',
    body: view ? { view } : {},
    ...(adminToken && { headers: { Authorization: `Bearer ${adminToken}` } }),
  });
