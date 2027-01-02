// Links we hand out can say where they were put: schoolmule.ca/start?from=ofis,
// or ?from=letter on any page of the website. The word is kept for this tab, so
// it is still known if they read a few pages first, and it goes with the school
// they make (Observe → Schools → Sign-ups). Nothing else about the visit is kept.

const KEY = 'sm.from'
// As the backend reads it (services/schoolSignup/source.js).
const FROM_RE = /^[a-z0-9][a-z0-9-]{0,39}$/

/** The word after ?from=, or null when there is none worth keeping. */
export function fromWord(search: string): string | null {
  const word = new URLSearchParams(search).get('from')?.trim().toLowerCase() ?? ''
  return FROM_RE.test(word) ? word : null
}

// Private windows and blocked storage throw on touch: then it just isn't known.
export function rememberFrom(search: string): void {
  const word = fromWord(search)
  if (!word) return
  try {
    window.sessionStorage.setItem(KEY, word)
  } catch {}
}

export function cameFrom(): string | null {
  try {
    return window.sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}
