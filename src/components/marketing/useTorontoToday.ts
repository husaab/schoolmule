'use client'
import { useSyncExternalStore } from 'react'
import { torontoToday } from '@/lib/marketing/trialDates'

/** A page left open over midnight reads the day again when somebody comes back to it. */
const onReturn = (read: () => void) => {
  document.addEventListener('visibilitychange', read)
  return () => document.removeEventListener('visibilitychange', read)
}

/**
 * Today in Toronto, or null while the page is still the one made on the server:
 * it was made on another day, so it can't say a date.
 */
export const useTorontoToday = (): string | null => useSyncExternalStore(onReturn, torontoToday, () => null)
