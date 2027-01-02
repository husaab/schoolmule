'use client'
import { trialDate, trialDay, type TrialMoment } from '@/lib/marketing/trialDates'
import { Container, H2, Section, cx } from './ui'
import { useTorontoToday } from './useTorontoToday'

const STEPS: { moment: TrialMoment; bar: string; body: string }[] = [
  { moment: 'start', bar: 'bg-[#0c8478]', body: 'Your school works straight away, with your own students and staff. No card needed.' },
  { moment: 'reminder', bar: 'bg-[#3fb3a6]', body: 'We email you a reminder, a week before your free days end.' },
  { moment: 'lastFreeDay', bar: 'bg-[#dd8c0a]', body: 'Your last free day. Choose a plan by then, or take another week to decide.' },
  { moment: 'readOnly', bar: 'bg-slate-300', body: 'No plan yet? Your school is read-only until you choose. Everyone can still sign in and see everything, and nothing is deleted.' },
]

/** What happens to a school that starts today, with the real days. */
export default function TrialTimeline() {
  const today = useTorontoToday()
  const named = (moment: TrialMoment) => (today ? trialDate(today, moment) : trialDay(moment))

  return (
    <Section labelledBy="after-title">
      <Container>
        <H2 id="after-title" className="mb-10 max-w-4xl">
          If you start today, it’s free {today ? `through ${named('lastFreeDay')}` : 'for 30 days'}.
        </H2>
        <ol className="grid gap-x-1.5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ moment, bar, body }) => (
            <li key={moment} className="grid content-start gap-2">
              <span aria-hidden className={cx('mb-2 h-3.5 rounded-full', bar)} />
              <h3 className="text-xl font-semibold text-ink">{named(moment)}</h3>
              <p className="pr-5 leading-relaxed text-slate-600">{body}</p>
            </li>
          ))}
        </ol>
      </Container>
    </Section>
  )
}
