// src/lib/twoStepDevices.ts
// The secrets of accounts that chose "Remember this device": sent with every
// password sign-in, so the server knows whether it has to ask for a code.
// Nothing says whose they are, and none opens an account without its password.
// Signing out keeps them: that is what remembering is for.

const KEY = 'sm.twoStepDevices'
/** What the server looks at (services/twoStep/service.js). Several people may share a device. */
const MOST = 10

export function rememberedDevices(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter((s): s is string => typeof s === 'string').slice(0, MOST) : []
  } catch {
    return []
  }
}

/** Newest first, so an old one is what goes when there are too many. */
export function keepDevice(secret: string): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(KEY, JSON.stringify([secret, ...rememberedDevices().filter((s) => s !== secret)].slice(0, MOST)))
  } catch {
    // No room or not allowed: the next sign-in asks for a code again.
  }
}
