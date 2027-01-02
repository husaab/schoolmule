// services/types/twoStep.d.ts: two-step sign-in (a code after the password).

export type TwoStepMethod = 'email' | 'app';

/** A code was asked for. The ticket goes back with it. */
export interface CodeQuestion {
  ticket: string;
  method: TwoStepMethod;
  /** Half hidden: "n•••@school.ca". */
  email: string;
  minutes: number;
}
export interface SignInQuestion extends CodeQuestion {
  /** How long a device can be remembered. */
  rememberDays: number;
}

export interface RememberedDevice {
  id: string;
  /** "Chrome on Windows" */
  label: string;
  rememberedAt: string;
  lastUsedAt: string;
  until: string;
}

/** GET /two-step: how this account signs in. */
export interface TwoStepStatus {
  /** False for students, for somebody not let in yet, and while the server has it off. */
  available: boolean;
  /** What the person turned on themselves. */
  method: TwoStepMethod | null;
  turnedOnAt: string | null;
  /** The school asks this person for a code: by email while they have no app. */
  askedBySchool: boolean;
  /** Whether an authenticator app can be added. */
  appAvailable: boolean;
  /** Null without an app. */
  recoveryCodesLeft: number | null;
  email: string;
  rememberDays: number;
  devices: RememberedDevice[];
}

/** The new authenticator app's key. Nothing has changed until a code from it was typed. */
export interface AppSetup {
  ticket: string;
  minutes: number;
  key: string;
  /** otpauth://… opens the app on the same phone. */
  uri: string;
  /** The same as a QR code (a data: picture). */
  qr: string;
}

export interface AppAdded {
  /** Shown this once. */
  recoveryCodes: string[];
  status: TwoStepStatus;
}

/** Who a school asks for a code. */
export type SchoolAsks = 'off' | 'admins' | 'staff';
export interface SchoolSignIn {
  available: boolean;
  ask: SchoolAsks;
}
