'use client'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { trackEvent } from './film/filmEvents'
import { ArrowDisc, buttonStyles, cx } from './ui'

/**
 * For people who would rather talk first. Counts clicks by where they came
 * from. `secondary` sits beside StartLink, the site's main call to action;
 * `plain` brings no look of its own, for a link in a sentence.
 */
export default function DemoLink({
  from,
  children = 'Book a demo',
  variant = 'primary',
  className,
}: {
  from: string
  children?: ReactNode
  variant?: 'primary' | 'secondary' | 'plain'
  className?: string
}) {
  return (
    <Link
      href="/demo"
      onClick={() => trackEvent('demo_click', { from })}
      className={cx(variant !== 'plain' && buttonStyles[variant], variant === 'secondary' && 'pl-6 pr-6', className)}
    >
      {children}
      {variant === 'primary' && <ArrowDisc />}
    </Link>
  )
}
