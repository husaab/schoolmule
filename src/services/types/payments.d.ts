// Finance → Payments: a school's Stripe connection, and the ledger.

import type { ChargeStatus, LastPayment, TaxMode } from './registration';
import type { OrderStatus, PublicOrder } from './shop';

/** Where the school stands. See payments_stripe_connect_migration.sql. */
export type PaymentAccountStatus = 'onboarding' | 'pending' | 'active' | 'restricted' | 'disconnected';

/** Stripe's own word for one capability (card payments, payouts). */
export type StripeCapabilityStatus = 'active' | 'pending' | 'restricted' | 'unsupported';

export interface PaymentAccount {
  connected: boolean;
  status: PaymentAccountStatus;
  canTakePayments: boolean;
  stripeAccountId: string;
  livemode: boolean;
  cardPaymentsStatus: StripeCapabilityStatus | null;
  payoutsStatus: StripeCapabilityStatus | null;
  /** How many items Stripe is waiting on the school for right now. */
  requirementsDue: number;
  requirementsPastDue: boolean;
  displayName: string | null;
  currency: string;
  activatedAt: string | null;
  lastSyncedAt: string | null;
  /** The last check with Stripe failed; the figures may be out of date. */
  syncFailed: boolean;
  connectedAt: string;
  disconnectedAt: string | null;
}

export interface PaymentsConnection {
  /** False until the SchoolMule server itself has a Stripe key. */
  configured: boolean;
  /** 'test' means no real money moves. */
  mode: 'test' | 'live' | null;
  account: PaymentAccount | null;
}

// ─── Tax (Finance → Payments → Settings) ────────────────────────────

/** One of the school's tax rates. `rateMilli` is thousandths of a percent: 13% is 13000. */
export interface TaxRate {
  taxRateId: string;
  name: string;
  rateMilli: number;
  /** Removed: hidden from pickers, but forms and requests that name it keep it. */
  archived: boolean;
}

/** A live rate, as the form builder gets them (GET /registration/payment-availability). */
export type LiveTaxRate = Pick<TaxRate, 'taxRateId' | 'name' | 'rateMilli'>;

/** GET /payments/settings: live rates first by name, then removed ones. */
export interface PaymentSettings {
  /** Shown on receipts, e.g. a GST/HST number. */
  taxNumber: string | null;
  taxRates: TaxRate[];
}

/** One rate's share of a charge's tax, for one mode. */
export interface ChargeTax {
  name: string;
  rateMilli: number;
  cents: number;
  /** Already in the prices (true), or added on top (false). */
  included: boolean;
}

// ─── The ledger: what is owed and what happened ─────────────────────

export interface ChargeLine {
  lineId: string;
  itemId: string | null;
  label: string;
  /** The price as typed: before tax when tax is added, with tax in it when included. */
  amountCents: number;
  /** The line's tax either way; 0 when untaxed. The name and rate are the line's own copy. */
  taxCents: number;
  taxName: string | null;
  taxRateMilli: number | null;
  taxIncluded: boolean;
  /** 1 for forms and requests; a shop line can be more ("2 × Polo shirt, navy · Youth M"). */
  quantity: number;
  /** A shop line's price for one; null for forms and requests. `amountCents` is the whole line. */
  unitAmountCents: number | null;
  /** A shop line's photo (the cover's thumbnail at the time), else null. */
  imageUrl: string | null;
}

export type ChargePaymentKind = 'card' | 'cash' | 'cheque' | 'other' | 'waiver' | 'refund';

export interface ChargePayment {
  paymentId: string;
  kind: ChargePaymentKind;
  amountCents: number;
  status: 'pending' | 'succeeded' | 'failed' | 'voided';
  cardBrand: string | null;
  cardLast4: string | null;
  wallet: string | null;
  stripeFeeCents: number | null;
  /** The office's note (a cheque number, why a fee was waived). */
  note: string | null;
  recordedByName: string | null;
  createdAt: string;
  voidedAt: string | null;
}

export type ChargeSource = 'form_submission' | 'request' | 'shop_order';

export interface Charge {
  chargeId: string;
  /** A form response, a payment request the office sent, or a shop order. */
  sourceType: ChargeSource;
  /** A shop order's number (1001…); null for forms and requests. */
  orderNumber?: number | null;
  /** A shop order's public token, for the family's order page (/pay/<token>). Null otherwise. */
  publicToken?: string | null;
  /** A shop order's id, for "Open order" (/admin-panel/shop/orders/<id>). Null otherwise. */
  shopOrderId?: string | null;
  /** Where a shop order stands (slice 3); null otherwise. */
  orderStatus?: OrderStatus | null;
  submissionId: string | null;
  formId: string | null;
  formTitle: string | null;
  requestId: string | null;
  requestTitle: string | null;
  /** A request's due date, "YYYY-MM-DD". */
  dueDate: string | null;
  /** The child it is for: picked by a signed-in parent, linked by the office, or the request's student. */
  studentId: string | null;
  studentName: string | null;
  studentGrade: string | null;
  description: string;
  payerEmail: string | null;
  currency: string;
  /** What the family owes, with any added tax. */
  amountCents: number;
  /** All the charge's tax, added and included; 0 when untaxed. */
  taxCents: number;
  /** One entry per rate and mode, largest first; empty when untaxed. Always in the detail; lists may leave it out. */
  taxSummary?: ChargeTax[];
  amountPaidCents: number;
  amountRefundedCents: number;
  balanceCents: number;
  status: ChargeStatus;
  chosenMethod: 'card' | 'offline';
  paidAt: string | null;
  disputeStatus: string | null;
  accountingCode: string | null;
  linkSentAt: string | null;
  createdAt: string;
  /** In lists. */
  lastPayment?: LastPayment | null;
  stripeFeeCents?: number;
  /** In the detail. */
  lines?: ChargeLine[];
  payments?: ChargePayment[];
  refundableCents?: number;
}

export interface PaymentsSummary {
  collectedThisMonthCents: number;
  /** The tax inside what was collected this month, less refunds. */
  taxCollectedThisMonthCents: number;
  refundedThisMonthCents: number;
  outstandingCents: number;
  outstandingCount: number;
  openDisputes: number;
}

export type ChargeListStatus = 'open' | 'unpaid' | 'partially_paid' | 'paid' | 'partially_refunded' | 'refunded' | 'waived';

/** The ledger's source filter, as the list and the CSV take it (`?source=`). */
export type ChargeListSource = 'form' | 'request' | 'shop';

export interface ChargeListFilters {
  status?: ChargeListStatus | null;
  formId?: string | null;
  requestId?: string | null;
  studentId?: string | null;
  /** Forms, payment requests or the shop only. */
  source?: ChargeListSource | null;
  /** Only payments with tax, or only those without. */
  tax?: 'taxed' | 'untaxed' | null;
  q?: string | null;
  page?: number;
  limit?: number;
}

export interface Payout {
  payoutId: string;
  amountCents: number;
  currency: string;
  status: 'paid' | 'pending' | 'in_transit' | 'canceled' | 'failed';
  arrivalDate: string | null;
  createdAt: string | null;
  automatic: boolean;
  failureMessage: string | null;
}

export interface PayoutsData {
  payouts: Payout[];
  balance: { availableCents: number; pendingCents: number } | null;
}

export type OfflineKind = 'cash' | 'cheque' | 'other';

/**
 * POST /registration/forms/:formId/office-payments: cash for a student who
 * never submitted the form. Makes the response, its charge and the payment.
 */
export interface OfficePaymentInput {
  studentId: string;
  /** The optional items paid for; required items always count. */
  itemIds?: string[];
  kind: OfflineKind;
  /** Null (or left out) means the whole amount owed. */
  amountCents?: number | null;
  note?: string | null;
  /** Email a receipt to the student's guardians (the default). */
  sendReceipt?: boolean;
}

/** What a family's payment link shows (/pay/<token>). */
export interface PublicPayment {
  schoolName: string | null;
  sourceType: ChargeSource;
  /** The form's title, or the request's; a shop order's charge description. */
  formTitle: string;
  /** The form's page; for a shop order, the shop's. */
  formPath: string | null;
  /** A shop order; null for forms and requests. */
  order?: PublicOrder | null;
  /** A request's own words for the family. */
  requestDescription: string | null;
  dueDate: string | null;
  studentName: string | null;
  /** Whether paying at the office is fine. */
  allowOffline: boolean;
  currency: string;
  lines: ChargeLine[];
  /** What the family owes, with any added tax. */
  amountCents: number;
  /** `amountCents` less the added tax. */
  subtotalCents: number;
  taxCents: number;
  /** One entry per rate and mode, largest first; empty when untaxed. */
  taxSummary: ChargeTax[];
  /** The school's tax number, for the receipt. */
  taxNumber: string | null;
  amountPaidCents: number;
  amountRefundedCents: number;
  balanceCents: number;
  /** 'cancelled' only for a shop order that wasn't paid in time (its charge is gone; nothing was charged). */
  status: ChargeStatus | 'cancelled';
  paidAt: string | null;
  chosenMethod: 'card' | 'offline';
  canPayOnline: boolean;
  card: { brand: string | null; last4: string | null; wallet: string | null } | null;
  reference: string;
  testMode: boolean;
}

// ─── Payment requests: the office asks families to pay ──────────────

export interface PaymentRequestStats {
  students: number;
  settled: number;
  open: number;
  expectedCents: number;
  collectedCents: number;
  outstandingCents: number;
  waivedCents: number;
}

export interface PaymentRequest {
  requestId: string;
  title: string;
  description: string | null;
  currency: string;
  /** The price as typed, per student (before tax when tax is added). */
  amountCents: number;
  /** The request's tax rate, or null for none. The name and size are the rate's own, even once removed. */
  taxRateId: string | null;
  taxName: string | null;
  taxRateMilli: number | null;
  /** The rate has been removed from Settings since. */
  taxArchived: boolean;
  taxMode: TaxMode;
  taxPerStudentCents: number;
  /** What each family owes: the amount, with the tax when it is added. */
  totalPerStudentCents: number;
  /** "YYYY-MM-DD" */
  dueDate: string | null;
  allowOffline: boolean;
  accountingCode: string | null;
  createdAt: string;
  createdByName: string | null;
  stats: PaymentRequestStats;
}

export interface PaymentRequestCharge extends Charge {
  /** Where the request's emails went. */
  guardianEmails: string[];
}

export interface PaymentRequestDetail extends PaymentRequest {
  charges: PaymentRequestCharge[];
  /** After an action: what it did. */
  result?: { added?: number; removed?: boolean; reminded?: number; open?: number };
}

/** Who a request goes to: whole grades, whole classes, picked students. */
export interface PaymentRequestTarget {
  grades?: string[];
  classIds?: string[];
  studentIds?: string[];
}

export interface PaymentRequestInput {
  title: string;
  description: string | null;
  amountCents: number;
  dueDate: string | null;
  allowOffline: boolean;
  accountingCode: string | null;
  /** Changing either counts as changing the amount (refused once anyone has paid). */
  taxRateId?: string | null;
  taxMode?: TaxMode;
}

export interface RosterStudent {
  studentId: string;
  name: string;
  grade: string;
  classIds: string[];
  /** Someone to email: a parent account, or a mother's or father's email. */
  hasGuardianEmail: boolean;
}

export interface RosterClass {
  classId: string;
  name: string;
  grade: string;
  teacherName: string;
  studentCount: number;
}

export interface PaymentsRoster {
  students: RosterStudent[];
  classes: RosterClass[];
}

export interface StudentMatch {
  studentId: string;
  name: string;
  grade: string;
}

// ─── The overview ────────────────────────────────────────────────────

export interface PaymentsMonth {
  /** "YYYY-MM" */
  month: string;
  cardCents: number;
  officeCents: number;
  refundedCents: number;
  stripeFeeCents: number;
}

export interface PaymentsCollection {
  /** 'shop': the school shop's orders, one collection. */
  source: 'form' | 'request' | 'shop';
  id: string;
  title: string;
  slug?: string;
  dueDate: string | null;
  createdAt: string;
  stats: {
    count: number;
    settled: number;
    open: number;
    expectedCents: number;
    collectedCents: number;
    outstandingCents: number;
    waivedCents: number;
  };
}

export interface PaymentsActivity {
  paymentId: string;
  chargeId: string;
  kind: ChargePaymentKind;
  status: ChargePayment['status'];
  amountCents: number;
  createdAt: string;
  title: string;
  sourceType: ChargeSource;
  studentName: string | null;
  payerEmail: string | null;
  paidWith: string | null;
}

export interface PaymentsOverview {
  summary: PaymentsSummary;
  months: PaymentsMonth[];
  collections: PaymentsCollection[];
  activity: PaymentsActivity[];
}

// ─── The parent portal's Payments page ───────────────────────────────

export interface ParentPaymentEntry {
  chargeId: string;
  title: string;
  sourceType: ChargeSource;
  studentName: string | null;
  currency: string;
  amountCents: number;
  amountPaidCents: number;
  amountRefundedCents: number;
  balanceCents: number;
  status: ChargeStatus;
  dueDate: string | null;
  paidAt: string | null;
  createdAt: string;
  canPayOnline: boolean;
  /** The family's own payment page. */
  payPath: string;
}

export interface ParentPayments {
  owing: ParentPaymentEntry[];
  history: ParentPaymentEntry[];
  totalOwingCents: number;
  canPayOnline: boolean;
}
