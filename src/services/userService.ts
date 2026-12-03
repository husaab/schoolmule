import { UserResponse, AllUsersResponse } from './types/user';
import apiClient from './apiClient';
/**
 * Update a user's password.
 * @param id The user's id.
 * @param passwordData An object containing the old password and the new password.
 * @returns A promise resolving to the user response.
 */
export const updatePassword = async (
  id: string,
  // No oldPassword when they have none yet (joined with Google or Apple).
  passwordData: { oldPassword?: string; newPassword: string }
): Promise<{ status: string; message: string; data?: { hasPassword: boolean } }> => {
  return apiClient(`/users/${id}/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: passwordData,
  });
};

export const updateUser = async (
  id: string,
  updateData: { username: string, email: string, school: string, role: string }
): Promise<UserResponse> => {
  return apiClient<UserResponse>(`/users/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: updateData,
  });
};

export const deleteUserAccount = async (userId: string) => {
  return apiClient(`/auth/delete-user`, {
    method: 'DELETE',
    body: { userId },
  });
};


/**
 * Fetch all users in a given school
 * GET /api/users/school/:school
 */
export const getUsersBySchool = async (
  school: string
): Promise<AllUsersResponse> => {
  return apiClient<AllUsersResponse>(`/users/school/${encodeURIComponent(school)}`);
};
