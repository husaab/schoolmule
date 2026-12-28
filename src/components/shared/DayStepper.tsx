'use client'
// The day a page is about: a day back, the day itself (press it for the
// browser's calendar), a day on. It says in words when the day isn't today,
// so an old day is never taken for this morning.

import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'
import { dayFromKey, shiftDay } from '@/lib/attendanceRoll'

interface DayStepperProps {
  /** yyyy-MM-dd */
  date: string
  today: string
  onChange: (date: string) => void
  /** Read out on the day: "Attendance date". */
  label: string
  disabled?: boolean
}

const arrow =
  'inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 lg:h-9 lg:w-9'

export default function DayStepper({ date, today, onChange, label, disabled }: DayStepperProps) {
  const day = dayFromKey(date)
  const words = day?.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }) ?? date
  const which = date === today ? 'Today' : date < today ? 'Past day' : 'Future day'
  return (
    <>
      <div className="flex items-center rounded-lg bg-fill">
        <button type="button" aria-label="Previous day" disabled={disabled} onClick={() => onChange(shiftDay(date, -1))} className={arrow}>
          <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="relative flex h-10 items-center rounded-md px-1 text-sm font-medium text-slate-900 focus-within:ring-2 focus-within:ring-accent lg:h-9">
          <span aria-hidden="true" className="whitespace-nowrap">
            {words} <span className="text-slate-400">·</span> <span className={date === today ? '' : 'text-amber-800'}>{which}</span>
          </span>
          <input
            type="date"
            aria-label={`${label}: ${words}, ${which.toLowerCase()}`}
            value={date}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onClick={(e) => {
              // The whole text opens the calendar, not only the browser's own small icon.
              try { e.currentTarget.showPicker() } catch { /* an older browser: its field still takes typing */ }
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </span>
        <button type="button" aria-label="Next day" disabled={disabled} onClick={() => onChange(shiftDay(date, 1))} className={arrow}>
          <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {date !== today && (
        <button type="button" disabled={disabled} onClick={() => onChange(today)} className={headerButton}>
          Today
        </button>
      )}
    </>
  )
}
