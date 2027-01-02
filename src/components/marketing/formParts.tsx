import { CONTACT_EMAIL } from '@/lib/marketing/site'

// What the website's two forms share: the contact form and the high school list.

export const field =
  'w-full rounded-xl border border-hairline bg-white px-4 py-3 text-ink shadow-[0_1px_2px_rgba(11,19,36,0.04)] transition-[border-color,box-shadow] duration-150 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15'

/** Hidden from people and screen readers; bots fill it. */
export function Honeypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="text"
      name="website"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="hidden"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
    />
  )
}

export function NotSent({ error }: { error: string }) {
  return (
    <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-rose-800 ring-1 ring-rose-200">
      {error} Try again, or email{' '}
      <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline">
        {CONTACT_EMAIL}
      </a>
      .
    </p>
  )
}
