// Small pieces of plain English shared by the Check screen's helpers. Pure: the app copies this file.

/** [] -> "", [a] -> "a", [a, b] -> "a and b", [a, b, c] -> "a, b and c". */
export function listText(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** "1 day", "2 days". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** A whole number from a form field. Blank means none (`value: undefined`). */
export function parseWhole(text: string, min = 0): { ok: true; value: number | undefined } | { ok: false } {
  const t = text.trim()
  if (!t) return { ok: true, value: undefined }
  if (!/^\d+$/.test(t)) return { ok: false }
  const value = Number(t)
  return value >= min ? { ok: true, value } : { ok: false }
}
