'use client'

import { useEffect } from 'react'
import { rememberFrom } from '@/lib/marketing/cameFrom'

/** Keeps the word of a link like /guides/…?from=ofis for a school started later in this tab. */
export default function RememberFrom() {
  useEffect(() => rememberFrom(window.location.search), [])
  return null
}
