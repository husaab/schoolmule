'use client'
import { useState } from 'react'
import { sendContactForm, type ContactPayload } from '@/services/emailService'
import { trackEvent } from './film/filmEvents'

/**
 * Sends a message to us: POST /api/email/contact through services/emailService,
 * with the honeypot field the backend expects bots to fill. Errors show in the
 * form itself (the website has no notification tray).
 */
export function useContactSend(sentEvent: string) {
  const [website, setWebsite] = useState('') // honeypot
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')

  const send = async (payload: ContactPayload) => {
    // Bots fill the hidden field; "succeed" quietly so they don't retry.
    if (website) {
      setStatus('sent')
      return
    }
    setStatus('sending')
    setError('')
    try {
      const res = await sendContactForm(payload)
      if (res.success) {
        setStatus('sent')
        trackEvent(sentEvent)
        return
      }
      setError(res.message || 'Your message wasn’t sent.')
    } catch {
      setError('Your message wasn’t sent.')
    }
    setStatus('error')
  }

  return { status, error, website, setWebsite, send }
}
