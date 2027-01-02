// services/types/schoolSetup.d.ts
// A school being set up by its own admins (Get started, the sign-up page's
// share card, School Settings → School logo): /api/school-setup.

export interface SchoolSetup {
  school: {
    code: string
    name: string
    /** The end of its sign-up page's address: "maplegrove". */
    linkName: string
    /** The whole address. */
    signupUrl: string
    /** Uploaded logo; null means the built-in file or the initial. */
    logoUrl: string | null
    origin: 'founder' | 'self_serve'
    /** Null for a school the platform owner made. */
    trialEndsAt: string | null
    /** In the list everyone sees at /signup. */
    listed: boolean
  }
  steps: {
    /** The person asking has a password. */
    password: boolean
    students: number
    /** Accounts at the school besides the person asking. */
    staff: number
    /** The link, QR code or poster was copied, downloaded or printed once. */
    shared: boolean
    logo: boolean
  }
  /** False once hidden, and for a school that has no checklist. */
  open: boolean
  features: {
    /** The server can read lists dropped here (lib/listImport). */
    listImport: boolean
  }
}

export interface SignupQr {
  svg: string
  /** The address the code opens. */
  url: string
}
