'use client'
// The line above every page about the school's plan: a trial about to end, the
// week after it, a payment that failed, or a school that is read-only for now
// (lib/billing bannerFor decides). A school from before plans never has one.
// It is in the page's flow and scrolls away with it; globals.css moves it clear
// of the phone's bar and the sidebar.

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowRightIcon, ClockIcon, ExclamationTriangleIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import { onboardingStep } from '@/lib/authRouting'
import { BILLING_PATH, bannerFor, noticeShowsOn, type Banner, type BannerAction } from '@/lib/billing'
import { isFullAdmin } from '@/lib/permissions'
import { openPortal, startOver } from '@/services/billingService'
import { refreshSession } from '@/services/sessionSync'
import { useUserStore } from '@/store/useUserStore'
import { useStripePage } from './useStripePage'

const ICONS = { info: ClockIcon, warning: ExclamationTriangleIcon, stopped: LockClosedIcon }

const toneOf = ({ tone, actions }: Banner): string =>
  tone === 'stopped' ? 'bg-rose-100 text-rose-900'
    : tone === 'warning' ? 'bg-amber-100 text-amber-900'
      : actions.length > 0 ? 'bg-accent-soft text-slate-900' : 'bg-fill text-slate-900'

const ACTION = 'inline-flex min-h-6 shrink-0 cursor-pointer items-center gap-1 rounded font-semibold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:no-underline disabled:opacity-60'

/** What to do about it: a link to the page, or what the page's own buttons do, done from here. */
function Actions({ actions }: { actions: readonly BannerAction[] }) {
  const router = useRouter()
  const { busy, failure, go, run } = useStripePage<'undo' | 'start-over'>()
  const press = (does: 'undo' | 'start-over') =>
    void (does === 'undo'
      ? go('undo', 'manage', openPortal)
      : run('start-over', 'start-over', async () => {
        await startOver()
        router.push(BILLING_PATH) // the plans to choose from
        await refreshSession()
      }))
  const stale = failure?.stale === true
  useEffect(() => { if (stale) void refreshSession() }, [stale])

  return (
    <>
      <span className={`flex flex-wrap items-center gap-x-5 gap-y-1 ${actions.length > 1 ? 'max-sm:pl-8' : ''}`}>
        {actions.map((action) => ('href' in action ? (
          <Link key={action.label} href={action.href} className={ACTION}>
            {action.label}
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <button key={action.label} type="button" disabled={busy !== null} onClick={() => press(action.does)} className={ACTION}>
            {busy === action.does ? 'One moment…' : action.label}
          </button>
        )))}
      </span>
      {failure && <span role="alert" className="basis-full pl-8 font-medium">{failure.text}</span>}
    </>
  )
}

export default function SchoolNotice() {
  const user = useUserStore((s) => s.user)
  const path = usePathname()
  const ref = useRef<HTMLDivElement>(null)

  const family = user.role === 'PARENT' || user.role === 'STUDENT'
  const banner = user.id && onboardingStep(user) === null && noticeShowsOn(path)
    ? bannerFor(user.schoolBilling, { isFullAdmin: isFullAdmin(user), family, now: new Date() })
    : null
  // The billing page opens with the same words, so there it says only that nothing can be saved.
  const onBilling = path === BILLING_PATH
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
  const Icon = user.schoolBilling?.state === 'read_only' ? LockClosedIcon : ICONS[shown.tone]
  return (
    <div ref={ref} data-shell-notice="" role="status" className={`print:hidden ${toneOf(shown)}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm leading-5 lg:px-8">
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {/* Two things to press leave a phone no room beside the words: they go under them. */}
        <span className={`min-w-0 flex-1 ${shown.actions.length > 1 ? 'max-sm:basis-[calc(100%-2rem)]' : ''}`}>{shown.text}</span>
        {shown.actions.length > 0 && !onBilling && <Actions actions={shown.actions} />}
      </div>
    </div>
  )
}
