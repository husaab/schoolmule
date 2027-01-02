'use client'
// "Free trial · 12 days left", under the school's name. For an admin whose
// school pays here it is the way to Plan and billing.

import Link from 'next/link'
import { BILLING_PATH, trialLinksToBilling } from '@/lib/billing'
import { useUserStore } from '@/store/useUserStore'

export default function TrialLine({ text, className = '' }: { text: string; className?: string }) {
  const user = useUserStore((s) => s.user)
  if (!trialLinksToBilling(user)) return <span className={`text-slate-500 ${className}`}>{text}</span>
  return (
    <Link
      href={BILLING_PATH}
      className={`rounded font-medium text-accent-strong underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    >
      {text}
    </Link>
  )
}
