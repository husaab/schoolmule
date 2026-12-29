const STEPS = [
  { title: 'Create your account', text: 'Google or your work email. One minute.' },
  { title: 'Name your school', text: 'You get your own sign-up page straight away.' },
  { title: 'Add your students and staff', text: 'Add them now, or bring in your lists later.' },
]

/** What happens after "Start your school", under the homepage hero. */
export default function StartSteps({ className }: { className?: string }) {
  return (
    <div className={className}>
      <h2 id="start-steps" className="mb-4 text-[0.95rem] font-semibold text-slate-600">
        Starting takes three steps
      </h2>
      <ol aria-labelledby="start-steps" className="grid gap-4 lg:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex items-start gap-4 rounded-[1.25rem] bg-white px-6 py-[1.375rem] ring-1 ring-hairline">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-brand/10 font-bold text-brand-ink tabular-nums"
            >
              {i + 1}
            </span>
            <div className="grid gap-1">
              <h3 className="text-[1.05rem] font-semibold text-ink">{step.title}</h3>
              <p className="text-balance text-[0.95rem] leading-normal text-slate-600">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
