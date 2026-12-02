import { describe, it, expect } from 'vitest'
import { PAY_MESSAGE_MAX, payInAppPath, payInAppState, payMessage, payRefusal, readPayMessage, whyNotHere } from './payInApp'

const payment = (over: Record<string, unknown> = {}) => ({
  status: 'unpaid', canPayOnline: true, allowOffline: false, testMode: true, order: null, ...over,
}) as Parameters<typeof payInAppState>[0]
const order = (over: Record<string, unknown> = {}) => ({ status: 'awaiting_payment', cancelReason: null, ...over }) as never

describe('the app’s payment page', () => {
  it('lives under the payment link', () => {
    expect(payInAppPath('tok-1042')).toBe('/pay/tok-1042/app')
    expect(payInAppPath('a b/c')).toBe('/pay/a%20b%2Fc/app')
  })

  it('shows Stripe’s form only for something owed, payable by card, with a key for the server’s mode', () => {
    expect(payInAppState(payment(), 'pk_test_abc')).toBeNull()
    expect(payInAppState(payment({ status: 'partially_paid', testMode: false }), 'pk_live_abc')).toBeNull()
    expect(payInAppState(payment({ order: order() }), 'pk_test_abc')).toBeNull()
  })

  it('says why not, in that order: cancelled, settled, no cards, then the key', () => {
    expect(payInAppState(payment({ order: order({ status: 'cancelled', cancelReason: 'unpaid' }) }), 'pk_test_abc')).toEqual({
      source: 'schoolmule-pay', status: 'cancelled', message: 'This order was cancelled because it wasn’t paid in time. Nothing was charged.',
    })
    expect(payInAppState(payment({ status: 'cancelled', order: order({ cancelReason: 'office' }) }), 'pk_test_abc')).toMatchObject({ status: 'cancelled', message: 'The school cancelled this order.' })
    for (const status of ['paid', 'partially_refunded', 'refunded', 'settled']) {
      expect(payInAppState(payment({ status, canPayOnline: false }), '')).toEqual({ source: 'schoolmule-pay', status: 'nothing_owed' })
    }
    expect(payInAppState(payment({ canPayOnline: false, allowOffline: true }), 'pk_test_abc')).toMatchObject({ status: 'error', message: 'Online payment isn’t available right now. Please pay at the office.' })
    expect(payInAppState(payment({ canPayOnline: false }), 'pk_test_abc')).toMatchObject({ status: 'error', message: 'Online payment isn’t available right now. Please contact the school.' })
    expect(payInAppState(payment(), '')).toEqual({ source: 'schoolmule-pay', status: 'unavailable', reason: 'no_key' })
    expect(payInAppState(payment({ testMode: false }), 'pk_test_abc')).toEqual({ source: 'schoolmule-pay', status: 'unavailable', reason: 'wrong_mode' })
  })

  it('names the key’s problem', () => {
    expect(whyNotHere('pk_test_abc', true)).toBeNull()
    expect(whyNotHere('pk_live_abc', true)).toBe('wrong_mode')
    expect(whyNotHere('pk_test_abc', null)).toBe('wrong_mode')
    expect(whyNotHere('sk_live_abc', false)).toBe('no_key')
    expect(whyNotHere(undefined, false)).toBe('no_key')
  })

  it('turns the server’s refusals into what the app acts on', () => {
    expect(payRefusal({ code: 'ORDER_CANCELLED', message: 'This order was cancelled because it wasn’t paid in time. Nothing was charged.' })).toEqual({
      source: 'schoolmule-pay', status: 'cancelled', message: 'This order was cancelled because it wasn’t paid in time. Nothing was charged.',
    })
    expect(payRefusal({ code: 'NOTHING_OWED', message: 'There is nothing left to pay on this.' })).toEqual({ source: 'schoolmule-pay', status: 'nothing_owed' })
    expect(payRefusal({ code: 'STRIPE_RETRY', message: 'Stripe could not complete that. Please try again in a moment.' })).toEqual({
      source: 'schoolmule-pay', status: 'error', message: 'Stripe could not complete that. Please try again in a moment.', code: 'STRIPE_RETRY',
    })
    expect(payRefusal({ message: 'Payment not found' })).toEqual({ source: 'schoolmule-pay', status: 'error', message: 'Payment not found' })
    expect(payRefusal(null)).toEqual({ source: 'schoolmule-pay', status: 'error', message: 'Something went wrong. Please try again.' })
  })

  it('reads back exactly what the page posts', () => {
    const sent = [
      payMessage.ready(812.4),
      payMessage.ready(),
      payMessage.unavailable('stripe_failed'),
      payMessage.nothingOwed(),
      payMessage.cancelled('The school cancelled this order.'),
      payMessage.error('Payment not found', 'NOT_FOUND'),
    ]
    for (const m of sent) expect(readPayMessage(JSON.stringify(m))).toEqual(m)
    expect(payMessage.ready(812.4)).toEqual({ source: 'schoolmule-pay', status: 'ready', height: 813 })
    expect(readPayMessage(payMessage.nothingOwed())).toEqual(payMessage.nothingOwed())
  })

  it('ignores anything else, and keeps a sentence short and plain', () => {
    expect(readPayMessage('not json')).toBeNull()
    expect(readPayMessage('null')).toBeNull()
    expect(readPayMessage(JSON.stringify({ status: 'ready' }))).toBeNull()
    expect(readPayMessage(JSON.stringify({ source: 'stripe', status: 'ready' }))).toBeNull()
    expect(readPayMessage(JSON.stringify({ source: 'schoolmule-pay', status: 'paid' }))).toBeNull()
    expect(readPayMessage(JSON.stringify({ source: 'schoolmule-pay', status: 'ready', height: -4 }))).toEqual({ source: 'schoolmule-pay', status: 'ready' })
    expect(readPayMessage(JSON.stringify({ source: 'schoolmule-pay', status: 'unavailable', reason: 'whatever' }))).toMatchObject({ reason: 'stripe_failed' })
    const long = readPayMessage(JSON.stringify({ source: 'schoolmule-pay', status: 'error', message: `Line one\nline two ${'x'.repeat(500)}` }))
    expect(long).toMatchObject({ status: 'error' })
    expect((long as { message: string }).message).toHaveLength(PAY_MESSAGE_MAX)
    expect((long as { message: string }).message.startsWith('Line one line two')).toBe(true)
    expect(readPayMessage(JSON.stringify({ source: 'schoolmule-pay', status: 'error', message: '   ' }))).toMatchObject({ message: 'Something went wrong. Please try again.' })
  })
})
