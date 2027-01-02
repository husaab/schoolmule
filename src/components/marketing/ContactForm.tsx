'use client'
import { useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Honeypot, NotSent, field } from './formParts'
import { ArrowDisc, buttonStyles, cx } from './ui'
import { useContactSend } from './useContactSend'

export default function ContactForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const { status, error, website, setWebsite, send } = useContactSend('contact_sent')

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void send({ name, email, message })
  }

  if (status === 'sent') {
    return (
      <div role="status" className="grid justify-items-start gap-3 py-6">
        <CheckCircle2 aria-hidden strokeWidth={1.75} className="size-9 text-brand-ink" />
        <p className="text-2xl font-semibold tracking-[-0.02em] text-ink">Message sent.</p>
        <p className="leading-relaxed text-slate-600">Thanks, {name.split(' ')[0] || 'and talk soon'}. We’ll reply to {email || 'you'} by email.</p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate={false}>
      <div className="grid gap-2">
        <label htmlFor="contact-name" className="font-medium text-ink">
          Your name
        </label>
        <input id="contact-name" name="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
      </div>
      <div className="grid gap-2">
        <label htmlFor="contact-email" className="font-medium text-ink">
          Email
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
        />
      </div>
      <div className="grid gap-2">
        <label htmlFor="contact-message" className="font-medium text-ink">
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Your school, how many students, and what you’d like to know."
          className={cx(field, 'resize-y')}
        />
      </div>
      <Honeypot value={website} onChange={setWebsite} />
      {status === 'error' && <NotSent error={error} />}
      <button type="submit" disabled={status === 'sending'} className={cx(buttonStyles.primary, 'w-full disabled:opacity-60 sm:w-fit')}>
        {status === 'sending' ? 'Sending…' : 'Send message'}
        <ArrowDisc />
      </button>
    </form>
  )
}
