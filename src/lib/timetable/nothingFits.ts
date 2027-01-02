// Nothing fits: a cause's numbers drawn as bars, lessons needed against periods free. Pure: the app
// copies this file.
//
// A cause's `numbers` can be { needed, available, neededLabel?, availableLabel? } (or { lessons,
// periods }), or a list of { label, value }. Anything else draws no bars; the cause's text still shows.

export interface CauseBar {
  label: string
  value: number
  /** Width out of 100. The biggest bar is 96, so its number still has room at the end. */
  percent: number
  /** 'need' is the demand (warm), 'have' what there is room for (cool). */
  tone: 'need' | 'have'
}

const FULL = 96
const SMALLEST = 8

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function causeBars(
  numbers: unknown,
  { lessons = 'lessons', slots = 'periods' }: { lessons?: string; slots?: string } = {},
): CauseBar[] {
  let pairs: { label: string; value: number }[] = []
  if (Array.isArray(numbers)) {
    pairs = numbers.filter((n): n is { label: string; value: number } =>
      typeof n === 'object' && n !== null && typeof (n as { label?: unknown }).label === 'string' && isCount((n as { value?: unknown }).value))
    if (pairs.length !== numbers.length) return []
  } else if (typeof numbers === 'object' && numbers !== null) {
    const n = numbers as Record<string, unknown>
    const needed = n.needed ?? n.lessons
    const available = n.available ?? n.periods
    if (!isCount(needed) || !isCount(available)) return []
    pairs = [
      { label: typeof n.neededLabel === 'string' && n.neededLabel ? n.neededLabel : `${capital(lessons)} needed`, value: needed },
      { label: typeof n.availableLabel === 'string' && n.availableLabel ? n.availableLabel : `${capital(slots)} free`, value: available },
    ]
  }
  if (pairs.length < 2) return []
  const max = Math.max(...pairs.map((p) => p.value))
  if (max <= 0) return []
  return pairs.map((p, i) => ({
    label: p.label,
    value: p.value,
    percent: p.value === 0 ? 0 : Math.max(SMALLEST, Math.round((p.value / max) * FULL)),
    tone: i === 0 ? 'need' : 'have',
  }))
}
