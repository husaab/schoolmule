// Accepting children from a form (POST /registration/forms/:id/accept and /accept/preview).
import type { Guardian } from './registration';
import type { ParentOnFile } from './adminUser';

export type AcceptDecision = 'create' | 'update' | 'mark' | 'skip';
/** mark: only the status. ask: the office has to choose. */
export type AcceptAction = AcceptDecision | 'ask' | 'error';

export interface AcceptStudent {
  studentId: string;
  name: string | null;
  grade: string | null;
}

export interface FileLine { label: string; value: string }

export interface AcceptRow {
  submissionId: string;
  name: string;
  grade: string | null;
  /** The response's status now. */
  status: string;
  action: AcceptAction;
  reason: string;
  /** Students who may be this child. */
  matches: AcceptStudent[];
  /** The student they are already. */
  student: AcceptStudent | null;
  /** What goes on a new student's file, beside the name and grade. */
  lines: FileLine[];
  /** Blanks filled in on the file of a student who is there. */
  fills: FileLine[];
  guardians: Guardian[];
  /** A student of the current year, when the children are accepted into a later one. */
  returning: AcceptStudent | null;
  /** How many classes of their grade they would join. */
  classes: number;
  /** A student who is in classes already, and keeps those. */
  hasClasses?: boolean;
  hasHomeroom: boolean;
}

export interface AcceptOptions {
  autoEnroll: boolean;
  homeroom: boolean;
  invite: boolean;
}

export interface AcceptYear { schoolYearId: string; label: string; isActive: boolean }

export interface AcceptRequest {
  submissionIds: string[];
  schoolYearId?: string;
  decisions?: Record<string, AcceptDecision>;
  /** Which student a child is, for an 'update'. */
  matches?: Record<string, string>;
}

export interface AcceptPreview {
  /** The years somebody can be accepted into: the current one and later ones. */
  years: AcceptYear[];
  schoolYearId: string;
  /** isSuggested: nobody set the import up, so the questions were matched by their names. */
  mapping: { isSuggested: boolean; missing: string[] };
  rows: AcceptRow[];
  options: AcceptOptions;
  /** Whether this person may invite parents for that year. */
  canInvite: boolean;
}

export interface AcceptResult {
  submissionId: string;
  name: string;
  action: AcceptDecision | 'error';
  reason: string;
  studentId: string | null;
}

export interface AcceptInvite {
  email: string;
  name: string;
  hasAccount: boolean;
  blocked: ParentOnFile['blocked'];
}

export interface AcceptDone {
  results: AcceptResult[];
  /** Class lists they were added to. */
  enrolled: number;
  invite: AcceptInvite[];
}
