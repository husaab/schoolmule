import Link from 'next/link'
import { ArrowRightIcon } from '@heroicons/react/24/outline'
import { homeFor } from '@/lib/authRouting'
import { userSchoolName } from '@/lib/schoolUtils'
import type { User } from '@/store/useUserStore'
import { primaryClass, StepHeading } from './parts'

/** /start for someone who already has an account and is signed in to it. */
export default function SignedInNotice({ user }: { user: User }) {
  const name = user.fullName || user.username || user.email
  const school = userSchoolName(user)
  return (
    <div className="space-y-6">
      <StepHeading title={`You’re signed in${name ? ` as ${name}` : ''}${school ? ` at ${school}` : ''}.`}>
        Each email belongs to one school.
      </StepHeading>
      <Link href={homeFor(user)} className={primaryClass}>
        Go to SchoolMule
        <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  )
}
