'use client'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { trackEvent } from './film/filmEvents'
import { ArrowDisc, buttonStyles, cx } from './ui'

/**
 * The site's main call to action: a principal makes their own school on /start.
 * Counts clicks by where they came from. `plain` brings no look of its own, for
 * the navbar and for links in a sentence.
 */
export default function StartLink({
  from,
  children = 'Start your school',
  variant = 'button',
  className,
}: {
  from: string
  children?: ReactNode
  variant?: 'button' | 'plain'
  className?: string
}) {
  const button = variant === 'button'
  return (
    <Link href="/start" onClick={() => trackEvent('start_click', { from })} className={cx(button && buttonStyles.primary, className)}>
      {children}
      {button && <ArrowDisc />}
    </Link>
  )
}
