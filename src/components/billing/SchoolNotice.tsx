'use client'
// The line above every page about the school's plan: a trial about to end, the
// week after it, a payment that failed, or a school that is read-only for now
// (lib/billing bannerFor decides). A school from before plans never has one.
// It is in the page's flow and scrolls away with it; globals.css moves it clear
// of the phone's bar and the sidebar.

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRightIcon, ClockIcon, CreditCardIcon, ExclamationTriangleIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import { onboardingStep } from '@/lib/authRouting'
import { bannerFor, isBillingPage, noticeShowsOn, type Banner } from '@/lib/billing'
import { isFullAdmin } from '@/lib/permissions'
import { useUserStore } from '@/store/useUserStore'

const ICONS = { info: ClockIcon, warning: ExclamationTriangleIcon, stopped: LockClosedIcon }

const toneOf = ({ tone, action }: Banner): string =>
  tone === 'stopped' ? 'bg-rose-100 text-rose-900'
    : tone === 'warning' ? 'bg-amber-100 text-amber-900'
      : action ? 'bg-accent-soft text-slate-900' : 'bg-fill text-slate-900'

export default function SchoolNotice() {
  const user = useUserStore((s) => s.user)
  const path = usePathname()
  const ref = useRef<HTMLDivElement>(null)

  const family = user.role === 'PARENT' || user.role === 'STUDENT'
  const banner = user.id && onboardingStep(user) === null && noticeShowsOn(path)
    ? bannerFor(user.schoolBilling, { isFullAdmin: isFullAdmin(user), family, now: new Date() })
    : null
  // The billing page opens with the same words, so there it says only that nothing can be saved.
  const onBilling = isBillingPage(path)
  const shown = banner && (!onBilling || banner.tone === 'stopped') ? banner : null
  const shows = shown !== null

  // Pages exactly as tall as the window (messages) make room for it.
  useEffect(() => {
    const el = ref.current
    if (!shows || !el) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => root.style.setProperty('--shell-notice', `${el.offsetHeight}px`))
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--shell-notice')
    }
  }, [shows])

  if (!shown) return null
  const state = user.schoolBilling?.state
  const Icon = state === 'read_only' ? LockClosedIcon : state === 'invited' || state === 'payment_failed' ? CreditCardIcon : ICONS[shown.tone]
  return (
    <div ref={ref} data-shell-notice="" role="status" className={`print:hidden ${toneOf(shown)}`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm leading-5 lg:px-8">
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{shown.text}</span>
        {shown.action && !onBilling && (
          <Link
            href={shown.action.href}
            className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded font-semibold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {shown.action.label}
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </p>
    </div>
  )
}
