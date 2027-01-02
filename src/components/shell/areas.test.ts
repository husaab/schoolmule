// Each part of the app has its colour: a page with its own row in the menu, and
// one page at two addresses.
import { describe, expect, it } from 'vitest'
import { BILLING_PATH, BILLING_WEB_PATH } from '@/lib/billing'
import { areaOf } from './areas'

describe('areaOf', () => {
  it('knows Get started, which has its own row', () => {
    expect(areaOf('/get-started')).not.toBeNull()
    expect(areaOf('/get-started')).not.toEqual(areaOf('/dashboard'))
  })

  it('Plan and billing looks the same at both its addresses', () => {
    expect(areaOf(BILLING_WEB_PATH)).toEqual(areaOf(BILLING_PATH))
    expect(areaOf(BILLING_WEB_PATH)).not.toBeNull()
  })
})
