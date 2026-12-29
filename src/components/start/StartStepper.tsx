import { Fragment } from 'react'
import { CheckIcon } from '@heroicons/react/24/outline'
import type { StartStep } from '@/lib/schoolStart'

const STEPS = ['Your account', 'Your school', 'Your lists']
// The code belongs to the account. The lists come inside the app, on Get started.
const AT: Record<StartStep | 'lists', number> = { account: 0, code: 0, school: 1, lists: 2 }

/** Where someone is on the way to their school. On a phone only the current step spells out its name. */
export default function StartStepper({ step }: { step: StartStep | 'lists' }) {
  const at = AT[step]
  return (
    <ol className="flex items-center gap-2.5" aria-label="Steps">
      {STEPS.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <li aria-hidden="true" className="h-[1.5px] min-w-3 flex-1 bg-slate-300" />}
          <li className="flex items-center gap-2" aria-current={i === at ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                i < at ? 'bg-accent-soft text-accent' : i === at ? 'bg-accent text-on-accent' : 'bg-white text-slate-500 ring-[1.5px] ring-inset ring-slate-300'
              }`}
            >
              {i < at ? <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
            </span>
            <span className={`whitespace-nowrap text-sm ${i === at ? 'font-semibold text-slate-900' : 'font-medium text-slate-500 max-sm:sr-only'}`}>
              {label}
              {i < at && <span className="sr-only">, done</span>}
            </span>
          </li>
        </Fragment>
      ))}
    </ol>
  )
}
