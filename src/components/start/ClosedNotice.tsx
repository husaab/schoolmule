import Link from 'next/link'
import { ArrowRightIcon } from '@heroicons/react/24/outline'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import { linkClass, primaryClass, StepHeading } from './parts'

/** /start while sign-up is switched off, or today's limit of new schools is reached. */
export default function ClosedNotice() {
  return (
    <div className="space-y-6">
      <StepHeading title="We’re not taking new schools online right now">Book a demo and we’ll set you up.</StepHeading>
      <Link href="/demo" onClick={() => trackEvent('demo_click', { from: 'start-closed' })} className={primaryClass}>
        Book a demo
        <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
      </Link>
      <p className="text-center text-sm text-slate-600">
        Does your school already use SchoolMule? <Link href="/signup" className={linkClass}>Find your school</Link>
      </p>
    </div>
  )
}
