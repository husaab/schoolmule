// src/components/parent/EmailPreferencesLink.tsx
// The way from the parent's Classes page to their email choices (the weekly
// summary and the missing-work alert).
import Link from 'next/link'
import { EnvelopeIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'

export default function EmailPreferencesLink() {
  return (
    <Link
      href="/parent/notifications"
      className={headerButton}
    >
      <EnvelopeIcon className="h-4 w-4" aria-hidden="true" />
      Email preferences
    </Link>
  )
}
