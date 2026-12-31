import apiClient from './apiClient';
import type { LoginResponse } from './types/auth';

type PasswordResetResponse = { success: boolean; message: string };

/** An account with no password yet, and its school. From an invitation, the school it joins (lib/passwordReset resetPageKind). */
export interface InviteDetails {
  schoolName: string;
  schoolCode: string;
  /** A logo uploaded in Observe → Schools; null means the built-in file or the initial. */
  schoolLogoUrl: string | null;
  email: string;
  firstName: string | null;
  role: 'ADMIN' | 'TEACHER' | 'PARENT';
}

type ValidateResetTokenResponse = PasswordResetResponse & {
  data?: { passwordRule?: 'student' | 'standard'; invite?: InviteDetails };
};

/** An invitation signs them straight in: `data` is the session, as a login's. */
type ResetPasswordResponse = PasswordResetResponse & { data?: LoginResponse['data'] };

/**
 * Request password reset by email
 */
export const requestPasswordReset = async (
  email: string
): Promise<PasswordResetResponse> => {
  return apiClient<PasswordResetResponse>(`/auth/request-password-reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: { email },
  });
};

/**
 * Validate the password reset token; a live link names its password rule
 */
export const validateResetToken = async (
  token: string
): Promise<ValidateResetTokenResponse> => {
  return apiClient<ValidateResetTokenResponse>(
    `/auth/validate-reset-token?token=${encodeURIComponent(token)}`
  );
};

/**
 * Submit a new password using a valid reset token
 */
export const resetPassword = async (
  token: string,
  newPassword: string
): Promise<ResetPasswordResponse> => {
  return apiClient<ResetPasswordResponse>(`/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: { token, newPassword },
  });
};
