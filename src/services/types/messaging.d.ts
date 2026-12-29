/** Shared response envelope for /api/messaging endpoints */
export interface MessagingResponse<T> {
  status: 'success' | 'failed';
  data?: T;
  message?: string;
}

export type ConversationStatus = 'open' | 'resolved';
export type ConversationKind = 'assessment' | 'general';
export type SenderRole = 'PARENT' | 'TEACHER' | 'ADMIN' | 'STUDENT';

export interface LastMessage {
  senderId: string | null;
  senderName: string;
  senderRole: SenderRole;
  kind: 'message' | 'system';
  /** First 140 characters; null when the message was removed. */
  body: string | null;
  deleted: boolean;
  createdAt: string;
}

export interface ConversationItem {
  conversationId: string;
  studentId: string;
  studentName: string;
  /** null for a homeroom-anchored general thread. */
  classId: string | null;
  classSubject: string;
  assessmentId: string | null;
  /** 'general' threads have no assessment; title is the author's subject. */
  kind: ConversationKind;
  /** Set for homeroom-anchored general threads with no class row. */
  teacherId: string | null;
  /** Snapshot of the assessment name at creation, or the general subject. */
  title: string;
  status: ConversationStatus;
  lastMessageAt: string;
  createdAt: string;
  leadTeacherName: string | null;
  /** The student's own avatar (final review M7). Optional: older servers don't send it (the neutral avatar then). */
  studentAvatar?: import('./profile').AvatarSpec | null;
  /** Staff lists: the student's signed photo URL, while the school has student photos on. */
  studentPhotoUrl?: string | null;
  /**
   * Admin lists: the staff member a student-started thread is addressed to (a co-teacher, the homeroom teacher, a
   * teaching admin…), which can differ from the class lead. Optional: older servers don't send it.
   */
  addresseeName?: string | null;
  /** The lead teacher's avatar (null = the neutral avatar). */
  leadTeacherAvatar?: import('./profile').AvatarSpec | null;
  /** The lead teacher's signed photo URL (null = no photo). */
  leadTeacherPhotoUrl?: string | null;
  /** The class's term, for the staff inbox's term filter. */
  termName: string | null;
  /** Every guardian of the student (accounts and free-text rows), for the parent filter. */
  guardianNames: string[];
  unreadCount: number;
  /** The last real message came from the other side of the table. */
  needsReply: boolean;
  lastMessage: LastMessage | null;
  /** Admin lists only: a digest email for this thread failed after retries. */
  emailFailed?: boolean;
  /** Admin lists only: the reply reminders sent for this thread; null when there were none. */
  replyReminders?: ReplyReminderBadges | null;
  /** The student is in this thread (they wrote it, or it is about their work); their guardians are in it too unless it is hidden from them. */
  includesStudent: boolean;
  /** Set on a thread about one piece of classwork ("Messages about this work"); null otherwise. */
  classworkItemId: string | null;
}

export interface Attachment {
  attachmentId: string;
  messageId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Signed URL, valid for an hour from the thread fetch. */
  url: string | null;
}

export interface Message {
  messageId: string;
  senderId: string | null;
  senderName: string;
  /** The sender's avatar (null = the neutral avatar). */
  senderAvatar?: import('./profile').AvatarSpec | null;
  /** The sender's signed photo URL (null = no photo). */
  senderPhotoUrl?: string | null;
  senderRole: SenderRole;
  /** e.g. "Mother" — only for guardians. */
  senderRelation: string | null;
  kind: 'message' | 'system';
  /** null once removed. */
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  /** The viewer may still edit this message (the server applies the time limits). */
  canEdit?: boolean;
  attachments: Attachment[];
}

/** Changes to a sent message. */
export interface EditMessageInput {
  /** The whole text as it should read; may be empty while a file stays on the message. */
  body: string;
  removeAttachmentIds?: string[];
  files?: File[];
  /** Send the corrected version to the people already emailed the first one. */
  emailCorrection?: boolean;
}

/** Someone who already has a message in their inbox. */
export interface EmailedPerson {
  userId: string;
  name: string;
}

export interface Participant {
  userId: string;
  name: string;
  role: SenderRole;
  relation: string | null;
  /** Invited guardian who has not set a password yet. */
  invitePending: boolean;
  avatar?: import('./profile').AvatarSpec | null;
  photoUrl?: string | null;
}

/** Staff-only context strip for general threads. */
export interface StudentContext {
  studentId: string;
  name: string;
  /** The student's own avatar (M7); optional, older servers don't send it. */
  studentAvatar?: import('./profile').AvatarSpec | null;
  studentPhotoUrl?: string | null;
  grade: string | number | null;
  homeroomTeacherName: string | null;
  attendancePct: number | null;
}

export type InviteStatus = 'invited' | 'linked' | 'skipped' | 'failed';
export interface InviteResult {
  linkId: string;
  name: string;
  status: InviteStatus;
  /** With `failed`: INVITES_FULL when the school's invites for the day are used up. */
  code?: string;
  message?: string;
}

export interface AssessmentContext {
  assessmentId: string;
  name: string;
  date: string | null;
  weightPoints: number | null;
  maxScore: number | null;
  /** Hidden (null) from parents until the assessment is published. */
  score: number | null;
  pct: number | null;
  isPublished: boolean;
  parentComment: string | null;
  /** Staff only. */
  classAvgPct: number | null;
  /** RBAC: graded, but this viewer doesn't see marks (office staff without class access). */
  marksHidden?: boolean;
  /** A real mark on a different version of the assessment; no class average beside it. */
  modified?: boolean;
  modifiedLabel?: string | null;
}

export interface Thread {
  conversation: ConversationItem;
  context: AssessmentContext | null;
  /** Present for staff on general threads. */
  student: StudentContext | null;
  participants: Participant[];
  messages: Message[];
  lastReadAt: string | null;
  muted: boolean;
  /** Returned on create/reply when guardians were invited or linked. */
  invites?: InviteResult[];
}

/** A teacher the student may write to (GET /student/conversations/targets). */
export interface StudentTargetTeacher {
  userId: string;
  name: string;
  avatar: import('./profile').AvatarSpec | null;
  /** Signed photo URL (null = no photo). */
  photoUrl?: string | null;
  /** The student's classes this person teaches (none for a homeroom teacher with no class). */
  classes: { classId: string; subject: string }[];
}

/** The people a student's new thread reaches: their teachers, and always their guardians. */
export interface StudentMessageTargets {
  teachers: StudentTargetTeacher[];
  /** Linked guardian accounts: the people who will be in every thread. */
  guardians: { name: string; relation: string | null; avatar?: import('./profile').AvatarSpec | null; photoUrl?: string | null }[];
}

/** The student's own number for the Messages badge. */
export interface StudentUnreadSummary {
  unreadConversations: number;
  unreadMessages: number;
}

export interface UnreadSummary {
  unreadConversations: number;
  unreadMessages: number;
  needsReply: number;
  /** What the badge counts: unread threads, plus (staff) open threads waiting on a reply even once read. */
  attentionConversations: number;
  /** Visible announcements the caller has not opened (never their own). */
  unreadAnnouncements: number;
}

export interface ThreadStub {
  conversationId: string;
  studentId: string;
  classId: string;
  assessmentId: string | null;
  status: ConversationStatus;
  unreadCount: number;
}

export interface ParentTargetAssessment {
  assessmentId: string;
  name: string;
  date: string | null;
  conversationId: string | null;
}

export interface ParentTargetClass {
  classId: string;
  subject: string;
  /** The class's lead teacher, who a General message about the class goes to. */
  teacherId: string | null;
  teacherName: string | null;
  assessments: ParentTargetAssessment[];
}

export interface ParentTargetTeacher {
  userId: string;
  name: string;
  /** "Homeroom", the class subject, or an admin's staff title ("Principal"). */
  via: string;
  /** The account's role. An ADMIN can be one of the child's teachers (an admin who also teaches). */
  role: 'TEACHER' | 'ADMIN';
  /**
   * Listed for their title only (Principal), not because they teach the child:
   * the "School office" group. Absent from an older backend: read as role === 'ADMIN'.
   */
  office?: boolean;
}

/** The term new threads may be started about (the school's active term in the selected year). */
export interface CurrentTerm {
  termId: string;
  name: string;
}

export interface ParentTargets {
  /** null = no term is active, so every class of the year is offered. */
  currentTerm: CurrentTerm | null;
  /** Only current-term classes (all classes of the year when no term is active). */
  classes: ParentTargetClass[];
  /** Teachers of current-term classes, the homeroom teacher and titled admins. */
  teachers: ParentTargetTeacher[];
}

export interface StaffTargetGuardian {
  /** Null for someone read straight from the student file. */
  linkId: string | null;
  name: string | null;
  relation: string | null;
  email: string | null;
  hasAccount: boolean;
  invitePending: boolean;
  invitedAt: string | null;
  /** True for a typed-in guardian not yet invited. Everyone else is changed by the office. */
  canEdit?: boolean;
}

export interface GuardianInput {
  name: string;
  email: string;
  relation: string;
}

export interface StaffTargetAssessment {
  assessmentId: string;
  name: string;
  date: string | null;
  isPublished: boolean;
}

export interface StaffTargets {
  currentTerm: CurrentTerm | null;
  /** Class-scoped picker: false when the class belongs to a past term (teachers cannot start threads about it; admins can). */
  inCurrentTerm?: boolean;
  /** Class-scoped picker: the class itself, so the picker can name it. */
  class?: { classId: string; subject: string | null; grade: string | null; termName: string | null };
  /** Roster mode adds grade + the ids of the roster classes the student is in. */
  students: { studentId: string; name: string; grade?: string | null; classIds?: string[]; guardians: StaffTargetGuardian[] }[];
  /** Class-scoped picker (gradebook): the assessments of that one class. */
  assessments?: StaffTargetAssessment[];
  /** Student-scoped picker (Students page) or roster mode: classes the caller teaches (current term only in roster mode). */
  classes?: { classId: string; subject: string; grade?: string | null; teacherName?: string | null; assessments?: StaffTargetAssessment[] }[];
}

export interface ListFilters {
  status?: 'open' | 'resolved' | 'all';
  /** messages.all holders: 'mine' = only the threads they teach, are addressed to or wrote in. */
  scope?: 'mine' | 'school';
  unread?: boolean;
  classId?: string;
  studentId?: string;
  q?: string;
  limit?: number;
}

interface NewConversationBase {
  studentId: string;
  body: string;
  files?: File[];
  /** Staff only: invite guardians who have an email but no account (default true). */
  invite?: boolean;
  /** Staff only: include the full message in the invite email (default true). */
  includePreview?: boolean;
}
export interface NewAssessmentConversationInput extends NewConversationBase {
  classId: string;
  assessmentId: string;
}
export interface NewGeneralConversationInput extends NewConversationBase {
  teacherId: string;
  title: string;
  /** Optional: the class (subject) the thread is about. */
  classId?: string;
  /** "Ask about this": the announcement this thread is about (parents only). */
  announcementId?: string;
}
export type NewConversationInput = NewAssessmentConversationInput | NewGeneralConversationInput;

export interface NewMessageInput {
  body: string;
  files?: File[];
  invite?: boolean;
  includePreview?: boolean;
}

export type ConversationListResponse = MessagingResponse<ConversationItem[]>;
export type ThreadResponse = MessagingResponse<Thread>;
export type UnreadSummaryResponse = MessagingResponse<UnreadSummary>;
export type ThreadStubsResponse = MessagingResponse<ThreadStub[]>;
export type ParentTargetsResponse = MessagingResponse<ParentTargets>;
export type ResendInviteResponse = MessagingResponse<{ linkId: string; status: InviteStatus }>;
export type StaffTargetsResponse = MessagingResponse<StaffTargets>;
export type GuardiansResponse = MessagingResponse<{ guardians: StaffTargetGuardian[] }>;
export type EditMessageResponse = MessagingResponse<{ messageId: string; body: string; editedAt: string; correctionsQueued: number }>;
export type EditContextResponse = MessagingResponse<{ emailedTo: EmailedPerson[] }>;
export type DeleteMessageResponse = MessagingResponse<{ messageId: string; deletedAt: string }>;
export type MarkReadResponse = MessagingResponse<{ lastReadAt: string | null }>;
export type SetStatusResponse = MessagingResponse<{ status: ConversationStatus }>;
export type SetMutedResponse = MessagingResponse<{ muted: boolean }>;
export type AttachmentUrlResponse = MessagingResponse<{ url: string; fileName: string; mimeType: string }>;

/**
 * Reply reminders sent for a conversation (backend services/replyReminders):
 * teacher reminders sent (0-2), when everyone with All messages access was
 * told, when the parent got their one nudge.
 */
export interface ReplyReminderBadges {
  reminders: number;
  officeToldAt: string | null;
  nudgedAt: string | null;
}
