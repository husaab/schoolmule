import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PLANS, formatPrice, planRange } from '@/lib/billing'
import { breadcrumbSchema } from '@/lib/marketing/seo'
import type { WebsitePage } from '@/lib/marketing/site'
import CtaBand from '../CtaBand'
import DemoLink from '../DemoLink'
import Faq, { type FaqItem } from '../Faq'
import JsonLd from '../JsonLd'
import StartLink from '../StartLink'
import { SampleData, ScreenFrame } from '../frames'
import { Container, H1, H2, Lead, Pill, Section, TextLink, cx } from '../ui'

// The pieces a page for one kind of school (app/(prelogin)/for/*-schools) or
// one part of SchoolMule (app/(prelogin)/features/*) is made of.
// The pieces repeat; what a page says must not. A page that would only swap one
// kind of school's name for another shouldn't exist: give each its own sample,
// its own questions, and one thing no other page has.

interface HeroProps {
  from: string
  /** For the breadcrumb. */
  name: string
  path: WebsitePage
  /** The page this one sits under, for the breadcrumb. */
  under?: { name: string; path: WebsitePage }
  pill: string
  title: ReactNode
  lead: ReactNode
  /** A screen, or something of the page's own. */
  children: ReactNode
  /** What the second button does, if not "Book a demo". */
  second?: ReactNode
}

export function SchoolHero({ from, name, path, under, pill, title, lead, children, second }: HeroProps) {
  return (
    <>
      <JsonLd data={breadcrumbSchema([...(under ? [under] : []), { name, path }])} />
      <section aria-labelledby={`${from}-title`} className="bg-gradient-to-b from-mist via-white to-white pb-16 pt-28 sm:pb-24 sm:pt-36 lg:pt-40">
        <Container className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14">
          <div className="grid justify-items-start gap-6">
            <div className="mk-rise mk-rise-1"><Pill>{pill}</Pill></div>
            <H1 id={`${from}-title`} className="mk-lift text-[2.3rem] sm:text-[3rem] lg:text-[3.1rem]">{title}</H1>
            <Lead className="mk-rise mk-rise-2">{lead}</Lead>
            <div className="mk-rise mk-rise-3 flex w-full flex-wrap gap-3 max-sm:[&>*]:w-full">
              <StartLink from={`${from}-hero`}>Start your school free</StartLink>
              {second ?? <DemoLink from={`${from}-hero`} variant="secondary" />}
            </div>
            <p className="mk-rise mk-rise-3 text-[0.95rem] text-slate-600">
              Free for 30 days, with no card. Then {formatPrice(PLANS[0].monthlyCents)} a month for a school with {planRange(PLANS[0]).toLowerCase()}.{' '}
              <Link href="/pricing" className="font-medium text-brand-ink underline-offset-4 hover:underline">See prices</Link>
            </p>
          </div>
          <div className="mk-lift mk-rise-4">{children}</div>
        </Container>
      </section>
    </>
  )
}

/** A screen from the demo school, for a page's hero. */
export function HeroScreen({ src, alt, url }: { src: string; alt: string; url: string }) {
  return (
    <>
      <ScreenFrame src={src} alt={alt} url={url} priority sizes="(min-width: 1024px) 640px, 100vw" />
      <SampleData className="mt-3" />
    </>
  )
}

/** Short points, each with a line on top, in two columns or three. */
export function Points({ items, three }: { items: { title: string; text: ReactNode }[]; three?: boolean }) {
  return (
    <dl className={cx('grid gap-x-10 gap-y-12 md:grid-cols-2', three && 'lg:grid-cols-3')}>
      {items.map((p) => (
        <div key={p.title} className="grid content-start gap-2 border-t-2 border-brand pt-5">
          <dt className="text-xl font-semibold text-ink">{p.title}</dt>
          <dd className="max-w-lg text-lg leading-relaxed text-slate-600">{p.text}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One printed report card page, for the subject the school cares about. */
export function ReportPage({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return (
    <figure className="mx-auto w-full max-w-[36rem]">
      <div className="-rotate-1 overflow-hidden rounded-lg bg-white shadow-[0_30px_60px_-28px_rgba(11,19,36,0.5)] ring-1 ring-ink/[0.07] max-sm:rotate-0">
        <Image src={src} alt={alt} width={1700} height={1500} quality={60} sizes="(min-width: 1024px) 560px, 92vw" className="block h-auto w-full" />
      </div>
      <figcaption className="mt-5 text-xs text-slate-600">{caption} Printed by SchoolMule as a PDF, for a demo school with sample data.</figcaption>
    </figure>
  )
}

/** The three prices, in one line each, with a way to start. */
export function PriceStrip({ from, title, children }: { from: string; title: string; children: ReactNode }) {
  return (
    <Section tone="mist" labelledBy={`${from}-price-title`}>
      <Container className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
        <div className="grid justify-items-start gap-5">
          <H2 id={`${from}-price-title`}>{title}</H2>
          <div className="max-w-xl text-lg leading-relaxed text-slate-600">{children}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-3">
            <StartLink from={`${from}-price`}>Start your school free</StartLink>
            <TextLink href="/pricing">All of pricing</TextLink>
          </div>
        </div>
        <ul className="grid gap-3">
          {PLANS.map((p) => (
            <li key={p.key} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-2xl bg-white px-6 py-5 ring-1 ring-hairline">
              <span className="text-lg font-medium text-ink">{planRange(p)}</span>
              <span className="text-slate-600">
                <span className="text-2xl font-semibold tabular-nums tracking-[-0.02em] text-ink">{formatPrice(p.monthlyCents)}</span> a month, or {formatPrice(p.annualCents)} a year
              </span>
            </li>
          ))}
          <li className="px-1 pt-1 text-[0.95rem] text-slate-600">Canadian dollars, plus applicable taxes. Every feature is in every plan.</li>
        </ul>
      </Container>
    </Section>
  )
}

/** Words on one side, a screen or a sample on the other. */
export function Split({ id, title, children, media, flip, tone }: {
  id: string
  title: ReactNode
  children: ReactNode
  media: ReactNode
  flip?: boolean
  tone?: 'white' | 'mist'
}) {
  return (
    <Section tone={tone} labelledBy={id}>
      <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className={cx('grid justify-items-start gap-6', flip && 'lg:order-2')}>
          <H2 id={id}>{title}</H2>
          {children}
        </div>
        <div className="min-w-0">{media}</div>
      </Container>
    </Section>
  )
}

export function Questions({ from, title, items }: { from: string; title: string; items: FaqItem[] }) {
  return (
    <>
      <Section labelledBy={`${from}-faq-title`}>
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <H2 id={`${from}-faq-title`}>{title}</H2>
          <Faq items={items} />
        </Container>
      </Section>
      <CtaBand from={from} />
    </>
  )
}
