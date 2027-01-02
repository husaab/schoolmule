'use client'
import { useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { DEMO_MINUTES } from '@/lib/marketing/site'
import type { PriceChoice } from '@/lib/marketing/pricing'
import { trialDate } from '@/lib/marketing/trialDates'
import DemoLink from './DemoLink'
import StartLink from './StartLink'
import { ArrowDisc, cx } from './ui'
import { useTorontoToday } from './useTorontoToday'

type Interval = 'month' | 'year'

// The radio itself is out of sight, so what stands for it shows the focus.
const FOCUS = 'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2'
const PANEL_LINK = 'rounded-sm font-semibold text-white underline underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40'
const PANEL_BUTTON =
  'group flex min-h-15 items-center justify-center gap-3 rounded-full bg-white py-1.5 pl-6 pr-3 text-lg font-semibold text-leaders transition-[background-color,transform] duration-200 ease-film hover:bg-mist active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40'

/**
 * The size of the school on the left (`children` is what stands over it), its
 * price on the right. Every size shows its own price too, so nobody has to
 * press anything to read them all.
 */
export default function PricePicker({ choices, startWith, from, children }: { choices: PriceChoice[]; startWith: string; from: string; children?: ReactNode }) {
  const id = useId()
  const [key, setKey] = useState(startWith)
  const [interval, setInterval] = useState<Interval>('month')
  const today = useTorontoToday()
  const picked = choices.find((c) => c.key === key) ?? choices[0]
  const { prices } = picked

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr] lg:gap-x-14">
      <div className="flex min-w-0 flex-col gap-7 sm:gap-10">
        {children}
        <fieldset className="mt-auto min-w-0">
          <legend className="mb-3.5 text-xl font-semibold text-ink">How many students do you have?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-2.5">
            {choices.map((c) => {
              const on = c.key === picked.key
              return (
                <label
                  key={c.key}
                  className={cx(
                    'flex min-h-16 cursor-pointer flex-col justify-center rounded-2xl px-3.5 py-2 text-base leading-snug text-ink ring-inset transition-[background-color,box-shadow] duration-150 sm:flex-row sm:items-center sm:justify-start sm:gap-3.5 sm:px-5 sm:text-lg',
                    FOCUS, 'has-[:focus-visible]:outline-brand-ink',
                    on ? 'bg-[#dcf4f0] ring-2 ring-[#0c8478]' : 'bg-white ring-1 ring-slate-300 hover:ring-slate-400',
                  )}
                >
                  <input type="radio" name={`${id}-size`} value={c.key} checked={on} onChange={() => setKey(c.key)} className="sr-only" />
                  <span aria-hidden className={cx('hidden size-5.5 shrink-0 rounded-full bg-white sm:block', on ? 'border-[7px] border-[#0c8478]' : 'border-2 border-slate-400')} />
                  <span className="sm:flex-1">
                    {c.size}<span className="max-sm:sr-only"> students</span>
                  </span>
                  <span className="font-semibold tabular-nums">{c.prices ? `${c.prices[interval]} a ${interval}` : 'Talk to us'}</span>
                </label>
              )
            })}
          </div>
        </fieldset>
      </div>

      <div className="flex min-w-0 flex-col gap-4 rounded-[1.75rem] bg-leaders p-6 text-white sm:gap-6 sm:p-10">
        <fieldset className={cx('flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-2', !prices && 'max-lg:hidden lg:invisible')}>
          <legend className="sr-only">Pay by the month or by the year</legend>
          <div className="flex rounded-full bg-black/25 p-1">
            {(['month', 'year'] as const).map((i) => (
              <label
                key={i}
                className={cx(
                  'flex min-h-11 cursor-pointer items-center rounded-full px-5 font-semibold transition-colors duration-150',
                  FOCUS, 'has-[:focus-visible]:outline-white',
                  interval === i ? 'bg-white text-leaders' : 'text-white hover:bg-white/10',
                )}
              >
                <input type="radio" name={`${id}-interval`} value={i} checked={interval === i} onChange={() => setInterval(i)} className="sr-only" />
                {i === 'month' ? 'Monthly' : 'Yearly'}
              </label>
            ))}
          </div>
          <span className="font-medium text-[#ffd48a]">2 months free<span className="max-sm:sr-only"> by the year</span></span>
        </fieldset>

        <div aria-live="polite" aria-atomic="true" className="grid gap-1.5">
          <p className="text-xl font-medium text-[#bfe3ee]">{picked.name}</p>
          <p className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <span className="text-[4.9rem] font-semibold leading-[0.95] tracking-[-0.045em] sm:text-[6.6rem] lg:text-[6.9rem]">
              {prices ? prices[interval] : 'Let’s talk'}
            </span>{' '}
            {prices && <span className="text-xl text-[#d7e8ef]">a {interval}</span>}
          </p>
          <p className="mt-2 text-[#d7e8ef]">
            {!prices
              ? 'We agree on a price with you, with the same features.'
              : interval === 'year'
                ? `A year costs ten months. You save ${prices.saving}.`
                : `For the whole school. Or ${prices.year} a year, which saves you ${prices.saving}.`}
          </p>
        </div>

        <div className="mt-auto grid gap-3.5 text-center">
          {prices ? (
            <StartLink from={`${from}-pricing`} variant="plain" className={PANEL_BUTTON}>
              Start your school free
              <ArrowDisc tone="dark" />
            </StartLink>
          ) : (
            <Link href="/contact" className={PANEL_BUTTON}>
              Talk to us
              <ArrowDisc tone="dark" />
            </Link>
          )}
          <p className="text-balance">
            {prices ? (
              today ? `$0 today. Free through ${trialDate(today, 'lastFreeDay')}, with no card.` : '$0 today. Free for 30 days, with no card.'
            ) : (
              <>
                You can also <StartLink from={`${from}-pricing`} variant="plain" className={PANEL_LINK}>start free for 30 days</StartLink> while we talk.
              </>
            )}
          </p>
          <p className="border-t border-white/15 pt-4 text-[#d7e8ef]">
            Want to see it first?{' '}
            <DemoLink from={`${from}-pricing`} variant="plain" className={PANEL_LINK}>Book a {DEMO_MINUTES}-minute demo</DemoLink>
          </p>
        </div>
      </div>

      <p className="text-slate-600 lg:col-span-2">
        Canadian dollars, plus applicable taxes. Only students count: parents, teachers and office staff are free, however many there are.
      </p>
    </div>
  )
}
