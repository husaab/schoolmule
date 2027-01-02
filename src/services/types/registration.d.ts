// ─── Enums ──────────────────────────────────────────────────────────

export type FormStatus = 'draft' | 'published' | 'closed';
export type FieldType = 'text' | 'email' | 'phone' | 'date' | 'select' | 'radio' | 'textarea' | 'payment' | 'file' | 'checkbox' | 'signature' | 'guardians';

// ─── Payment field ──────────────────────────────────────────────────

/** How a payment's tax is applied: added on top of the prices, or already in them. */
export type TaxMode = 'added' | 'included';

/**
 * The tax rate on one item, as the server describes it on every read.
 * `rateMilli` is thousandths of a percent: 13% is 13000, 9.975% is 9975.
 */
export interface ItemTax {
  name: string;
  rateMilli: number;
  /** Staff reads only: the school has since removed the rate (it still applies here). */
  archived?: boolean;
}

/** One priced item on a payment field. Prices are whole cents. */
export interface PaymentItem {
  id: string;
  label: string;
  /** The price as typed: before tax when tax is added, with tax in it when included. */
  amountCents: number;
  /** Always charged; an optional item is only charged when the family ticks it. */
  required: boolean;
  /** Staff reads and saves: one of the school's tax rates, or null for no tax. Families never get it. */
  taxRateId?: string | null;
  /** The rate's name and size, or null for no tax. The server ignores it on a save. */
  tax?: ItemTax | null;
}

export interface PaymentFieldConfig {
  items: PaymentItem[];
  /** The family may choose to pay at the office instead of by card. */
  allowOffline: boolean;
  /** For the school's books; never shown to families. */
  accountingCode?: string | null;
  currency?: string;
  /** One mode for the whole field. Missing means 'added'. */
  taxMode?: TaxMode;
  /** Off every price after the first child who pays, 1 to 100. Missing means nothing comes off. */
  siblingPercentOff?: number;
}

/** Where a response's payment stands. Staff without `finance` see a waived fee as 'settled'. */
export type ChargeStatus = 'unpaid' | 'partially_paid' | 'paid' | 'partially_refunded' | 'refunded' | 'waived' | 'settled';

/** The way a payment was made, as the lists show it. */
export interface LastPayment {
  kind: 'card' | 'cash' | 'cheque' | 'other';
  cardBrand: string | null;
  cardLast4: string | null;
  wallet: string | null;
}

/** The payment on one form response. */
export interface SubmissionPayment {
  chargeId: string;
  status: ChargeStatus;
  amountCents: number;
  amountPaidCents: number;
  amountRefundedCents: number;
  chosenMethod: 'card' | 'offline';
  disputeStatus: string | null;
  livemode: boolean;
  lastPayment: LastPayment | null;
}

/** The submissions list's payment filter. */
export type PaymentState = 'open' | 'paid' | 'refunded' | 'waived' | 'settled' | 'none';
export type SubmissionStatus = 'new' | 'reviewed' | 'archived';

// ─── Form ───────────────────────────────────────────────────────────

export interface RegistrationForm {
  formId: string;
  school: string;
  title: string;
  slug: string;
  description: string | null;
  bannerImagePath: string | null;
  status: FormStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  newSubmissionsCount: number;
  /** The first and last day it takes responses ('YYYY-MM-DD'); null for no such day. */
  opensOn?: string | null;
  closesOn?: string | null;
  /** How many responses may take a seat on the whole form; null for no limit. */
  seatsTotal?: number | null;
  whenFull?: WhenFull;
}

/** What a full form does: takes families on a waitlist, or takes nobody else. */
export type WhenFull = 'waitlist' | 'close';

/** How many seats are taken, for the office. `options`: the answers that have a limit. */
export interface SeatCounts {
  whenFull: WhenFull;
  total: number | null;
  taken: number;
  waiting: number;
  fieldId: string | null;
  fieldLabel: string | null;
  options: { option: string; seats: number; taken: number; waiting: number }[];
}

/** Somebody who looks after a child, as a family names them on a form. */
export interface Guardian {
  name: string;
  relation: string;
  email: string;
  phone: string;
}

export interface FormField {
  fieldId: string;
  fieldType: FieldType;
  label: string;
  placeholder: string | null;
  /** Instructions under the question; on a signature, the words being signed. */
  helpText?: string | null;
  isRequired: boolean;
  /** A tick box with no options is one box; with options, a list to tick from. */
  options: string[] | null;
  /** The price list, on a 'payment' field only. */
  payment?: PaymentFieldConfig | null;
  /** Asked for each child, on a form for a family. Never on a signature. */
  perChild?: boolean;
  /** Seats for each answer of one dropdown or choice question; an answer left out has no limit. Never sent to families. */
  seats?: Record<string, number> | null;
  sortOrder: number;
}

export interface RegistrationFormWithFields extends RegistrationForm {
  fields: FormField[];
  /** Null when nothing limits the form. */
  seatCounts?: SeatCounts | null;
}

// ─── Starting a form, and handing it out ────────────────────────────

/** A ready-made form, or one drafted from a description. Nothing is saved until somebody uses it. */
export interface FormStarter {
  /** 'family-details', 'trip-permission'…; 'described' for a draft. */
  key: string;
  name: string;
  /** One line on what it is for. */
  line: string;
  title: string;
  /** What the school should know before it uses it. Never shown to families. */
  readFirst: string;
  /** HTML, as the builder's description. */
  description: string;
  fields: Omit<FormField, 'fieldId' | 'sortOrder' | 'payment' | 'seats'>[];
  /** On a draft: the ready-made form it was made from, and what to look at first. */
  basedOn?: string | null;
  checks?: string[];
}

/** A published form's link, its QR code and a note to send with it. */
export interface FormShare {
  title: string;
  /** '/maple/family-details' */
  path: string;
  url: string;
  svg: string;
  note: string;
}

// ─── Files and signatures ───────────────────────────────────────────

/** A file a family sent. Opened through a short link asked for each time. */
export interface SubmissionFile {
  fileId: string;
  fieldId: string;
  fieldLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Pen strokes on a box of this size: each stroke is x, y, x, y… */
export interface SignatureDrawing {
  width: number;
  height: number;
  strokes: number[][];
}

/** The form as it read when it was signed. */
export interface SignedWording {
  title: string;
  schoolName: string;
  description: string | null;
  fields: { fieldId: string; type: FieldType; label: string; helpText: string | null; required: boolean; options: string[] | null }[];
}

export interface SubmissionSignature {
  signatureId: string;
  fieldId: string;
  fieldLabel: string;
  signerName: string;
  method: 'drawn' | 'typed';
  signedAt: string;
  /** Answers staff changed after it was signed. */
  changedAnswers: { fieldId: string; label: string; before: string; after: string }[];
  /** Only on one open response, not in the list. */
  drawing?: SignatureDrawing | null;
  wording?: SignedWording | null;
}

/** An answer as staff save it: text, the ticked options of a list, or the people on a guardians question. */
export type AnswerValue = string | string[] | Guardian[];

/** A signature as a family gives it. */
export interface SignatureAnswer {
  name: string;
  method: 'drawn' | 'typed';
  drawing?: SignatureDrawing;
}

/** An answer as a family sends it. */
export type PublicAnswer = AnswerValue | SignatureAnswer | { fileId: string; secret: string }[];

// ─── Submissions ────────────────────────────────────────────────────

export interface FormSubmission {
  submissionId: string;
  formId: string;
  school: string;
  /** Every answer as text (a tick list joined with commas, files as their names). */
  answers: Record<string, string>;
  /** The options ticked, for each tick list. */
  choices?: Record<string, string[]>;
  /** The people named, for each guardians question. */
  guardians?: Record<string, Guardian[]>;
  files?: SubmissionFile[];
  signatures?: SubmissionSignature[];
  /** Set once staff change an answer. */
  answersEditedAt?: string | null;
  answersEditedByName?: string | null;
  submittedAt: string;
  ipAddress: string | null;
  status: SubmissionStatus;
  // Import provenance. Null until this submission has been imported as a
  // student; `status` stays a separate human workflow field.
  importedStudentId: string | null;
  importedAt: string | null;
  importedBy: string | null;
  importedStudentName: string | null;
  /** The child it is for: picked by a signed-in parent on the form, or linked by the office. */
  studentId?: string | null;
  studentName?: string | null;
  studentGrade?: string | null;
  /** Null when the response owes nothing. */
  payment?: SubmissionPayment | null;
  /** Set when the office entered this response for a family (Record a payment); the staff member's name. */
  enteredByName?: string | null;
  /** The other children the family sent on the same form. Null for one child alone. */
  family?: SubmissionFamily | null;
}

export interface SubmissionFamily {
  /** 1 for the first child on the form. */
  position: number;
  /** The response that carries the family's one payment, when it isn't this one. */
  paidWith: string | null;
  others: { submissionId: string; name: string; status: string }[];
}

// Whether to show all submissions, only those already imported, or only those
// still waiting to be imported.
export type ImportState = 'all' | 'imported' | 'not_imported';

export interface SubmissionPagination {
  total: number;
  page: number;
  limit: number;
}

// ─── API Responses ──────────────────────────────────────────────────

export interface FormsListResponse {
  status: string;
  data: RegistrationForm[];
}

export interface FormResponse {
  status: string;
  data: RegistrationFormWithFields;
}

export interface FieldsResponse {
  status: string;
  data: FormField[];
}

export interface SubmissionsListResponse {
  status: string;
  data: FormSubmission[];
  pagination: SubmissionPagination;
}

export interface SubmissionResponse {
  status: string;
  data: FormSubmission;
}

export interface NewCountResponse {
  status: string;
  data: { count: number };
}

// ─── Public Form Response ───────────────────────────────────────────

export interface PublicFormData extends RegistrationFormWithFields {
  bannerImageUrl: string | null;
  schoolName: string;
  schoolSlug: string;
  /** On a form that takes files: the largest one, and the extensions taken. */
  uploads?: UploadRules | null;
  /** On a form with a signature: which wording this is. Sent back with the answers. */
  wordingVersion?: string | null;
  /** On a form with questions for each child: how many children fit on it. */
  children?: { max: number } | null;
  /** On a form with seats: which answers are full, never how many are left. */
  seats?: PublicSeats | null;
  /** On a form with a payment field: whether the family can pay by card right now. */
  /** `testMode`: whether this server takes payments in Stripe's test mode (null without Stripe). */
  payments?: { online: boolean; currency: string; testMode?: boolean | null } | null;
}

/** What a family is told about places on a form. */
export interface PublicSeats {
  whenFull: WhenFull;
  allFull: boolean;
  /** The question whose answers have seats, and the answers with none left. */
  fieldId: string | null;
  full: string[];
}

/** One child on a family's form, with their own answers. */
export interface PublicChild {
  answers: Record<string, PublicAnswer>;
  /** The student they are, when a signed-in parent said. */
  studentId: string | null;
  /** The optional items ticked for them, where the payment is for each child. */
  itemIds: string[];
  /** The family knows this child joins the waitlist. */
  waitlist: boolean;
}

export interface UploadRules {
  maxBytes: number;
  /** ['.pdf', '.jpg', …] */
  accept: string[];
}

/** A place for one file: where to send it, and the secret that proves it is ours. */
export interface UploadTicket {
  fileId: string;
  secret: string;
  fileName: string;
  upload: { endpoint: string; bucket: string; path: string; token: string; url: string; contentType: string };
}

/** What the family chose to pay, sent with the answers. The server prices it. */
export interface PublicPaymentChoice {
  itemIds: string[];
  method: 'card' | 'offline';
  /** 'embedded': the page pays inside itself, so the server opens no Stripe page. */
  ui?: 'embedded';
}

export interface PublicFormResponse {
  status: string;
  data: PublicFormData;
}

/** A signed-in parent's children at a public form's school. */
export interface PublicFormChildren {
  signedIn: boolean;
  children: { studentId: string; name: string; grade: string }[];
}

export interface PublicSubmitResponse {
  status: string;
  message: string;
  data: {
    submissionId: string;
    /** One for each child, in the order they were sent. */
    children?: { submissionId: string; waiting: boolean }[];
    /**
     * Null when nothing is owed. `checkoutUrl` is Stripe's page; null for paying at the office, or when Stripe couldn't open one (use payPath).
     * `totalCents` is what the family owes, with any added tax; `taxCents` is all the tax in it.
     */
    payment?: { token: string; method: 'card' | 'offline'; totalCents: number; taxCents?: number; payPath: string; checkoutUrl: string | null } | null;
  };
}

// ─── Request Bodies ─────────────────────────────────────────────────

export interface CreateFormBody {
  title: string;
  description?: string;
}

export interface UpdateFormBody {
  title: string;
  slug?: string;
  description?: string;
  /** '' or null takes the day, or the limit, away. */
  opensOn?: string | null;
  closesOn?: string | null;
  seatsTotal?: number | null;
  whenFull?: WhenFull;
}

export interface UpsertFieldsBody {
  fields: Omit<FormField, 'fieldId' | 'sortOrder'>[];
}

// One level of sort: a field UUID (or the special string 'submittedAt') + direction.
export interface SortSpec {
  fieldId: string;
  dir: 'asc' | 'desc';
}

// A per-field value filter. `values` are OR'd together; different fields are AND'd.
// Choice fields match exactly; text-ish fields match by "contains".
export interface FieldFilter {
  fieldId: string;
  values: string[];
}

export interface SubmissionFilters {
  status?: SubmissionStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
  // Ordered multi-sort (priority order). Replaces the legacy sortFieldId/sortDir.
  sorts?: SortSpec[];
  // Per-field answer-value filters.
  fieldFilters?: FieldFilter[];
  // Restricts the list to imported / not-yet-imported submissions.
  importState?: ImportState;
  // Restricts the list by where the response's payment stands.
  payment?: PaymentState;
  // Legacy single-sort params (still honored by the backend; not emitted by the UI).
  sortFieldId?: string;
  sortDir?: 'asc' | 'desc';
}
