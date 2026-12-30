import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './apiClient'

const apiClient = vi.fn()
vi.mock('./apiClient', async (original) => ({ ...(await original<object>()), default: (...args: unknown[]) => apiClient(...args) }))

import { askStripeAgain, getBilling, openPortal, startCheckout, startOver } from './billingService'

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

  it('has the server ask Stripe', async () => {
    apiClient.mockResolvedValue(on)
    expect(await askStripeAgain()).toEqual({ billing: on, asked: true, retryAfterSeconds: null })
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

describe('going to Stripe', () => {
  beforeEach(() => { apiClient.mockReset().mockResolvedValue({ status: 'success', data: { url: 'https://pay.example.test/s1' } }) })

  it('asks for the page that takes the payment', async () => {
    expect(await startCheckout({ plan: 'medium', interval: 'year' })).toBe('https://pay.example.test/s1')
    expect(apiClient).toHaveBeenCalledWith('/billing/checkout', { method: 'POST', body: { plan: 'medium', interval: 'year' }, expected: [400, 409, 429] })
  })

  it('starting over answers the plan as it is afterwards', async () => {
    apiClient.mockReset().mockResolvedValue(on)
    expect(await startOver()).toEqual(on)
    expect(apiClient).toHaveBeenCalledWith('/billing/start-over', { method: 'POST', expected: [409, 429] })
  })

  it('and for the one that manages it', async () => {
    expect(await openPortal()).toBe('https://pay.example.test/s1')
    expect(apiClient).toHaveBeenCalledWith('/billing/portal', { method: 'POST', expected: [409, 429] })
  })
})
