/**
 * A calendar date as the viewer's own midnight of that day. The server sends a
 * DATE column as 'YYYY-MM-DD' or as UTC midnight; `new Date()` on either is the
 * evening before in Ontario, so a term that starts on September 2 showed as
 * September 1. Only the day part is read. null when there isn't one.
 */
export function calendarDay(value: string | null | undefined): Date | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value)) : null
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** That day in words; '—' when there is none. No options: the viewer's short form, "2026-09-02" or "9/2/2026". */
export const showDay = (value: string | null | undefined, opts?: Intl.DateTimeFormatOptions, locale?: string): string =>
  calendarDay(value)?.toLocaleDateString(locale, opts) ?? '—'
