// Bringing in lists is switched off for the school (GET /list-import answers 404).

import Link from 'next/link'
import EmptyState from '@/components/ui/EmptyState'
import { headerButton } from '@/components/shell/PageHeader'

const BY_HAND = [
  { href: '/students', label: 'Students' },
  { href: '/admin-panel/users', label: 'Users' },
  { href: '/classes', label: 'Classes' },
]

export default function ImportOff({ icon }: { icon: React.ComponentProps<typeof EmptyState>['icon'] }) {
  return (
    <EmptyState
      icon={icon}
      title="Bringing in lists isn’t available yet"
      description="It isn’t switched on for your school. You can add students, staff and classes one at a time."
      action={(
        <div className="flex flex-wrap justify-center gap-2">
          {BY_HAND.map(({ href, label }) => <Link key={href} href={href} className={headerButton}>{label}</Link>)}
        </div>
      )}
    />
  )
}
