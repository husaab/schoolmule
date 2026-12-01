// Paying inside the SchoolMule app. The app shows the slim page
// /pay/<token>/app in a WebView inside its own payment screen, and the page
// tells the app what is happening by posting one of these messages
// (window.ReactNativeWebView.postMessage, as JSON):
//
//   ready         Stripe's form is on screen (`height`: the page's height then)
//   unavailable   the form can't show here (`reason`); the app opens Stripe's own page
//   nothing_owed  nothing is left to pay; the app reads the payment again
//   cancelled     a shop order whose time ran out (`message`: why)
//   error         anything else (`message`: the server's sentence)
//
// Once paid, Stripe sends the page to /pay/<token>?session_id=…: the app
// stops that load and reads the payment again. The web builds these
// messages (PayInAppPage) and the app reads them with the same file.

import type { PublicPayment } from '@/services/types/payments'
import { cancelledSentence } from '@/lib/shopCart'
import { canPayHere, publishableKeyMode } from '@/lib/stripeEmbedded'

export const PAY_MESSAGE_SOURCE = 'schoolmule-pay'

/** Why Stripe's form can't show inside the app: no key, a key for the other mode, or Stripe's script failed. */
export type PayUnavailableReason = 'no_key' | 'wrong_mode' | 'stripe_failed'

type Source = { source: typeof PAY_MESSAGE_SOURCE }
export type PayMessage = Source & (
  | { status: 'ready'; height?: number }
  | { status: 'unavailable'; reason: PayUnavailableReason }
  | { status: 'nothing_owed' }
  | { status: 'cancelled'; message: string }
  | { status: 'error'; message: string; code?: string | null }
)
export type PayStatus = PayMessage['status']

/** The longest sentence a message carries (the app shows it). */
export const PAY_MESSAGE_MAX = 300

const SETTLED = new Set(['paid', 'partially_refunded', 'refunded', 'settled'])
const UNAVAILABLE_REASONS: readonly PayUnavailableReason[] = ['no_key', 'wrong_mode', 'stripe_failed']
const SOMETHING_WRONG = 'Something went wrong. Please try again.'

/** The page made for the app, for this payment link. */
export const payInAppPath = (token: string): string => `/pay/${encodeURIComponent(token)}/app`

const sentence = (text: unknown, fallback: string): string => {
  const clean = typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : ''
  return (clean || fallback).slice(0, PAY_MESSAGE_MAX)
}

export const payMessage = {
  ready: (height?: number | null): PayMessage => (
    typeof height === 'number' && Number.isFinite(height) && height > 0
      ? { source: PAY_MESSAGE_SOURCE, status: 'ready', height: Math.ceil(height) }
      : { source: PAY_MESSAGE_SOURCE, status: 'ready' }
  ),
  unavailable: (reason: PayUnavailableReason): PayMessage => ({ source: PAY_MESSAGE_SOURCE, status: 'unavailable', reason }),
  nothingOwed: (): PayMessage => ({ source: PAY_MESSAGE_SOURCE, status: 'nothing_owed' }),
  cancelled: (message: string): PayMessage => ({ source: PAY_MESSAGE_SOURCE, status: 'cancelled', message: sentence(message, 'This order was cancelled.') }),
  error: (message: string | null | undefined, code?: string | null): PayMessage => ({
    source: PAY_MESSAGE_SOURCE, status: 'error', message: sentence(message, SOMETHING_WRONG), ...(code ? { code } : {}),
  }),
}

/** Why Stripe's form can't show with this key for a payment in this mode, or null when it can. */
export function whyNotHere(key: string | null | undefined, testMode: boolean | null | undefined): PayUnavailableReason | null {
  if (canPayHere(key, testMode)) return null
  return publishableKeyMode(key) ? 'wrong_mode' : 'no_key'
}

/**
 * What the page says about a payment before showing Stripe's form, or null
 * when the form can show: a cancelled shop order, something settled, a school
 * that can't take cards right now, or a form that can't open here.
 */
export function payInAppState(
  payment: Pick<PublicPayment, 'status' | 'canPayOnline' | 'allowOffline' | 'testMode' | 'order'>,
  key: string | null | undefined,
): PayMessage | null {
  const order = payment.order ?? null
  if (order && (order.status === 'cancelled' || payment.status === 'cancelled')) return payMessage.cancelled(cancelledSentence(order).text)
  if (SETTLED.has(payment.status)) return payMessage.nothingOwed()
  if (!payment.canPayOnline) {
    return payMessage.error(payment.allowOffline
      ? 'Online payment isn’t available right now. Please pay at the office.'
      : 'Online payment isn’t available right now. Please contact the school.')
  }
  const why = whyNotHere(key, payment.testMode)
  return why ? payMessage.unavailable(why) : null
}

/** What the page says when the server refuses to open or read the payment (its code and sentence). */
export function payRefusal(err: { code?: string | null; message?: string } | null | undefined): PayMessage {
  if (err?.code === 'ORDER_CANCELLED') return payMessage.cancelled(err.message ?? '')
  if (err?.code === 'NOTHING_OWED') return payMessage.nothingOwed()
  return payMessage.error(err?.message, err?.code ?? null)
}

/** A message from the page (the WebView's `data`), or null for anything else. */
export function readPayMessage(data: unknown): PayMessage | null {
  let raw: unknown = data
  if (typeof data === 'string') {
    try {
      raw = JSON.parse(data)
    } catch {
      return null
    }
  }
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.source !== PAY_MESSAGE_SOURCE) return null
  switch (m.status) {
    case 'ready':
      return payMessage.ready(typeof m.height === 'number' ? m.height : null)
    case 'unavailable':
      return payMessage.unavailable(UNAVAILABLE_REASONS.includes(m.reason as PayUnavailableReason) ? m.reason as PayUnavailableReason : 'stripe_failed')
    case 'nothing_owed':
      return payMessage.nothingOwed()
    case 'cancelled':
      return payMessage.cancelled(typeof m.message === 'string' ? m.message : '')
    case 'error':
      return payMessage.error(typeof m.message === 'string' ? m.message : null, typeof m.code === 'string' ? m.code.slice(0, 40) : null)
    default:
      return null
  }
}
