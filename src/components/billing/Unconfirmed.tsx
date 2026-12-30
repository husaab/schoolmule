'use client'
// Back from Stripe's payment page, and ten seconds went by without word of a
// payment. The page goes on asking our server by itself; "Check again" has the
// server ask Stripe, which it does once in ten seconds for a school. Asked too
// soon, it says when it will ask and then does: "Nothing yet" is only said once
// Stripe has really been asked.

import { useEffect, useState } from 'react'
import type { CheckedAgain } from './useBilling'

type Asked = { step: 'idle' | 'asking' | 'nothing' | 'failed' } | { step: 'waiting'; seconds: number }

export default function Unconfirmed({ checkAgain }: { checkAgain: () => Promise<CheckedAgain> }) {
  const [asked, setAsked] = useState<Asked>({ step: 'idle' })

  const check = async () => {
    setAsked({ step: 'asking' })
    const { asked: answered, retryAfterSeconds } = await checkAgain()
    setAsked(answered ? { step: 'nothing' } : retryAfterSeconds === null ? { step: 'failed' } : { step: 'waiting', seconds: retryAfterSeconds })
  }

  useEffect(() => {
    if (asked.step !== 'waiting') return
    const timer = setTimeout(() => {
      if (asked.seconds > 1) setAsked({ step: 'waiting', seconds: asked.seconds - 1 })
      else void check()
    }, 1_000)
    return () => clearTimeout(timer)
    // `check` is new each time it is drawn; the count is what moves this on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])

  const busy = asked.step === 'asking' || asked.step === 'waiting'
  return (
    <div className="max-w-[68ch] rounded-xl bg-fill px-4 py-3 text-sm text-slate-900">
      <p role="status">We haven’t had confirmation of a payment. If you paid, this page will update in a minute. Otherwise choose a plan below.</p>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          onClick={() => void check()}
          disabled={busy}
          className="cursor-pointer rounded font-medium tabular-nums text-accent-strong underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:text-slate-600 disabled:no-underline"
        >
          {asked.step === 'asking' ? 'Checking…' : asked.step === 'waiting' ? `Checking again in ${asked.seconds} s` : 'Check again'}
        </button>
        {asked.step === 'nothing' && <span role="status" className="text-slate-600">Nothing yet.</span>}
        {asked.step === 'failed' && <span role="status" className="text-slate-600">We couldn’t check just now.</span>}
      </p>
    </div>
  )
}
