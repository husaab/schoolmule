import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './apiClient'

const apiClient = vi.fn()
vi.mock('./apiClient', async (original) => ({ ...(await original<object>()), default: (...args: unknown[]) => apiClient(...args) }))

import {
  askStripeAgain, cancelPlan, changePlan, getBilling, getInvoices, keepPlan, openCardForm, openSetUpForm, payNow, previewPlan, saveDetails, startCheckout, startOver, saveNewCard,
} from './billingService'

const on = { enabled: true, state: 'trial', students: 12 }

describe('getBilling', () => {
  beforeEach(() => { apiClient.mockReset() })

  it('is the server’s answer, wrapped or not', async () => {
    apiClient.mockResolvedValueOnce({ status: 'success', data: on }).mockResolvedValueOnce(on)
    expect(await getBilling()).toEqual(on)
    expect(await getBilling()).toEqual(on)
  })

  it('is off when the server says so, doesn’t say, or doesn’t have it, and none of that is reported', async () => {
    apiClient.mockResolvedValueOnce({ enabled: false }).mockResolvedValueOnce({ status: 'success', data: {} }).mockRejectedValueOnce(new ApiError('Not found', { status: 404 }))
    for (let i = 0; i < 3; i++) expect(await getBilling()).toEqual({ enabled: false })
    expect(apiClient).toHaveBeenCalledWith('/billing', { expected: [404] })
  })

  it('any other failure is a failure', async () => {
    apiClient.mockRejectedValue(new ApiError('Down', { status: 502 }))
    await expect(getBilling()).rejects.toMatchObject({ status: 502 })
  })
})

describe('askStripeAgain', () => {
  beforeEach(() => { apiClient.mockReset() })

  it('has the server ask Stripe, and knows when Stripe didn’t answer it', async () => {
    const heard = { ...on, stripeAnswered: true }, unheard = { ...on, stripeAnswered: false }
    apiClient.mockResolvedValueOnce(unheard).mockResolvedValue(heard)
    expect(await askStripeAgain()).toEqual({ billing: unheard, asked: false, retryAfterSeconds: null })
    expect(await askStripeAgain()).toEqual({ billing: heard, asked: true, retryAfterSeconds: null })
    expect(apiClient).toHaveBeenCalledWith('/billing/refresh', { method: 'POST', expected: [404, 429] })
  })

  it('asked too soon, or on an older server: what is known, that it wasn’t asked, and how long to wait', async () => {
    for (const [status, data, retryAfterSeconds] of [[429, { retryAfterSeconds: 6 }, 6], [429, null, null], [404, null, null]] as const) {
      apiClient.mockReset().mockRejectedValueOnce(new ApiError('Wait a few seconds and try again.', { status, data })).mockResolvedValueOnce(on)
      expect(await askStripeAgain(), String(status)).toEqual({ billing: on, asked: false, retryAfterSeconds })
      expect(apiClient).toHaveBeenLastCalledWith('/billing', { expected: [404] })
    }
  })

  it('any other failure is a failure', async () => {
    apiClient.mockRejectedValue(new ApiError('Down', { status: 502 }))
    await expect(askStripeAgain()).rejects.toMatchObject({ status: 502 })
  })
})

describe('paying and managing, all of it here', () => {
  beforeEach(() => { apiClient.mockReset() })
  const REFUSED = [400, 402, 409, 429]
  const secret = 'cs_test_1_secret_2'
  const change = { plan: 'large', interval: 'month' } as const

  it('opening Stripe’s form, to pay or for a card, answers what the form needs and no address', async () => {
    apiClient.mockResolvedValue({ clientSecret: secret })
    expect(await startCheckout({ plan: 'medium', interval: 'year' })).toBe(secret)
    expect(apiClient).toHaveBeenLastCalledWith('/billing/checkout', { method: 'POST', body: { plan: 'medium', interval: 'year' }, expected: REFUSED })
    expect(await openCardForm()).toBe(secret)
    expect(apiClient).toHaveBeenLastCalledWith('/billing/payment-method/session', { method: 'POST', expected: REFUSED })
  })

  it('for an agreed plan there is nothing to choose, so nothing is sent', async () => {
    apiClient.mockResolvedValue({ clientSecret: secret })
    expect(await openSetUpForm()).toBe(secret)
    expect(apiClient).toHaveBeenLastCalledWith('/billing/checkout', { method: 'POST', expected: REFUSED })
  })

  it('an answer without it is a failure, not an empty form', async () => {
    apiClient.mockResolvedValue({ url: 'https://pay.example.test/s1' })
    await expect(startCheckout({ plan: 'medium', interval: 'year' })).rejects.toMatchObject({ status: 502 })
    await expect(openCardForm()).rejects.toMatchObject({ status: 502 })
  })

  it('everything that changes something answers the plan as it is afterwards', async () => {
    apiClient.mockResolvedValue(on)
    const address = { line1: '1 Example St', line2: null, city: 'Toronto', province: 'ON', postalCode: 'M5V 2T6', country: 'CA' }
    const calls: [() => Promise<unknown>, string, string, unknown?][] = [
      [saveNewCard, 'POST', '/payment-method/confirm'], [payNow, 'POST', '/pay-now'], [cancelPlan, 'POST', '/cancel'], [keepPlan, 'POST', '/resume'], [startOver, 'POST', '/start-over'],
      [() => saveDetails({ name: 'Maple Grove Academy', email: 'office@example.test', address }), 'PUT', '/details', { name: 'Maple Grove Academy', email: 'office@example.test', address }],
    ]
    for (const [call, method, path, body] of calls) {
      expect(await call(), path).toEqual(on)
      expect(apiClient).toHaveBeenLastCalledWith(`/billing${path}`, { method, ...(body ? { body } : {}), expected: REFUSED })
    }
  })

  it('a change of plan is confirmed with exactly the amounts that were shown', async () => {
    const preview = { ...change, dueTodayCents: 10_453, taxTodayCents: 1_203, leavesCredit: false, lines: [], creditUsedCents: 0, creditCents: 0, nextChargeCents: 31_075, nextChargeOn: null, prorationDate: 1_800_000_000 }
    apiClient.mockResolvedValueOnce(preview).mockResolvedValueOnce(on)
    expect(await previewPlan(change)).toEqual(preview)
    expect(apiClient).toHaveBeenLastCalledWith('/billing/change-plan/preview', { method: 'POST', body: change, expected: REFUSED })
    expect(await changePlan(preview)).toEqual(on)
    expect(apiClient).toHaveBeenLastCalledWith('/billing/change-plan', { method: 'POST', body: { ...change, prorationDate: 1_800_000_000, dueTodayCents: 10_453, nextChargeCents: 31_075 }, expected: REFUSED })
  })

  it('lists the invoices', async () => {
    apiClient.mockResolvedValue({ invoices: [{ number: 'A1' }] })
    expect(await getInvoices()).toEqual([{ number: 'A1' }])
    expect(apiClient).toHaveBeenCalledWith('/billing/invoices', { expected: REFUSED })
  })
})
