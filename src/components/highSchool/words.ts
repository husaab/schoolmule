/** What the server said about a refusal, or a sentence of our own. */
export const wordsOf = (err: unknown, fallback: string): string => (err instanceof Error && err.message ? err.message : fallback)
