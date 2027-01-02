// Minutes since midnight, written the way the Check screen shows them. Pure: the app copies this file.

/** 510 -> "8:30", 900 -> "3:00": a 12-hour clock with no am or pm, as on a school's bell list. */
export function clock(min: number): string {
  const h24 = Math.floor(min / 60) % 24
  const m = min % 60
  const h = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h}:${String(m).padStart(2, '0')}`
}

/** "9:50 to 10:05". Never a dash. */
export const timeSpan = (startMin: number, endMin: number) => `${clock(startMin)} to ${clock(endMin)}`

/** 510 -> "08:30", for an <input type="time">. */
export const toTimeValue = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** "08:30" -> 510; null for anything that is not a time. */
export function fromTimeValue(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  return h * 60 + m
}
