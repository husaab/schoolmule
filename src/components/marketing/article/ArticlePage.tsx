import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { articleSchema, breadcrumbSchema } from '@/lib/marketing/seo'
import { PAGE_UPDATED, longDate, type WebsitePage } from '@/lib/marketing/site'
import CtaBand from '../CtaBand'
import JsonLd from '../JsonLd'
import { Container, H1, H2, Lead, Section } from '../ui'

export interface Contents {
  id: string
  label: string
}

export interface Related {
  href: string
  title: string
  text: string
}

interface Props {
  path: WebsitePage
  /** The list this page belongs to: "Guides" or "Compare". */
  parent: { name: string; href: string }
  /** Short, for the breadcrumb. */
  name: string
  title: ReactNode
  /** The title in plain words, for search engines. */
  headline: string
  description: string
  lead: ReactNode
  /** What was checked, before the date: "Checked against the Ministry’s pages". */
  checked: string
  /** When it was checked, if that isn't the day the page was last written. */
  checkedOn?: string
  contents: Contents[]
  related: Related[]
  /** For StartLink and DemoLink: where the click came from. */
  from: string
  children: ReactNode
}

/** A guide or a comparison: a column to read, its contents beside it, and where to go next. */
export default function ArticlePage({ path, parent, name, title, headline, description, lead, checked, checkedOn, contents, related, from, children }: Props) {
  const updated = PAGE_UPDATED[path]
  return (
    <>
      <JsonLd
        data={[
          articleSchema({ title: headline, description, path, updated }),
          breadcrumbSchema([{ name: parent.name, path: parent.href }, { name, path }]),
        ]}
      />

      <article aria-labelledby={`${from}-title`}>
        <header className="bg-gradient-to-b from-mist to-white pb-10 pt-28 sm:pb-14 sm:pt-36">
          <Container>
            <nav aria-label="Breadcrumb" className="mb-6 text-[0.95rem] text-slate-600">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li><Link href={parent.href} className="font-medium hover:text-ink">{parent.name}</Link></li>
                <li aria-hidden><ChevronRight className="size-4 text-slate-400" strokeWidth={1.75} /></li>
                <li aria-current="page">{name}</li>
              </ol>
            </nav>
            <div className="grid max-w-3xl gap-6">
              <H1 id={`${from}-title`} className="text-[2.3rem] sm:text-[3.2rem] lg:text-[3.5rem]">{title}</H1>
              <Lead>{lead}</Lead>
              <p className="text-[0.95rem] text-slate-600">
                By SchoolMule. {checked} <time dateTime={checkedOn ?? updated}>{longDate(checkedOn ?? updated)}</time>.
              </p>
            </div>
          </Container>
        </header>

        <Container className="grid gap-x-16 pb-16 sm:pb-24 lg:grid-cols-[minmax(0,44rem)_15rem] lg:justify-between">
          <div className="min-w-0">
            <details className="mt-2 rounded-2xl bg-mist px-5 py-4 lg:hidden">
              <summary className="cursor-pointer font-semibold text-ink">On this page</summary>
              <ul className="mt-3 grid gap-2.5 pb-1">
                {contents.map((c) => (
                  <li key={c.id}><a href={`#${c.id}`} className="text-slate-700 underline-offset-4 hover:underline">{c.label}</a></li>
                ))}
              </ul>
            </details>
            {children}
          </div>
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-28 border-l border-hairline pl-5">
              <p className="mb-3 text-sm font-semibold text-ink">On this page</p>
              <ul className="grid gap-2 text-[0.95rem] leading-snug">
                {contents.map((c) => (
                  <li key={c.id}><a href={`#${c.id}`} className="text-slate-600 hover:text-ink">{c.label}</a></li>
                ))}
              </ul>
            </div>
          </nav>
        </Container>
      </article>

      <Section tone="mist" labelledBy={`${from}-next`} className="py-16 sm:py-20 lg:py-24">
        <Container>
          <H2 id={`${from}-next`} className="mb-8">Read next</H2>
          <LinkCards links={related} />
        </Container>
      </Section>

      <CtaBand from={from} />
    </>
  )
}

/** Links to other pages, each with a line on what is there. */
export function LinkCards({ links }: { links: Related[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            className="grid h-full content-start gap-2 rounded-[1.25rem] bg-white p-6 ring-1 ring-hairline transition-shadow duration-200 hover:shadow-[0_20px_40px_-26px_rgba(11,19,36,0.45)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            <span className="text-balance text-lg font-semibold leading-snug text-ink">{l.title}</span>
            <span className="leading-relaxed text-slate-600">{l.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
