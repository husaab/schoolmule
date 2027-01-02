import Link from 'next/link'
import type { ReactNode } from 'react'
import StartLink from '../StartLink'
import { cx } from '../ui'

// The words, lists and tables of a guide or a comparison. Server components:
// a page to read needs no JavaScript.

const linkClass = 'font-medium text-brand-ink underline decoration-brand/40 underline-offset-4 hover:decoration-brand-ink'

/** A link to somebody else's page, or to ours. */
export function A({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith('/') || href.startsWith('#')) return <Link href={href} className={linkClass}>{children}</Link>
  return <a href={href} target="_blank" rel="noopener" className={linkClass}>{children}</a>
}

export function P({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('mt-5 text-lg leading-[1.7] text-slate-700', className)}>{children}</p>
}

export function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-14 scroll-mt-28 text-balance text-[1.7rem] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[2rem]">
      {children}
    </h2>
  )
}

export function Sub({ children }: { children: ReactNode }) {
  return <h3 className="mt-9 text-xl font-semibold text-ink">{children}</h3>
}

const listClass = 'mt-5 grid gap-2.5 pl-6 text-lg leading-[1.65] text-slate-700 marker:text-brand-ink'

export function Bullets({ children }: { children: ReactNode }) {
  return <ul className={cx(listClass, 'list-disc')}>{children}</ul>
}

export function Numbers({ children }: { children: ReactNode }) {
  return <ol className={cx(listClass, 'list-decimal marker:font-semibold')}>{children}</ol>
}

/** Scrolls sideways by itself on a phone, never the whole page. */
export function DataTable({ caption, head, rows, wide }: { caption: string; head: ReactNode[]; rows: ReactNode[][]; wide?: boolean }) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="mt-7 overflow-x-auto rounded-2xl ring-1 ring-hairline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
    >
      <table className={cx('w-full border-collapse text-left text-[0.98rem] leading-relaxed text-slate-700', wide ? 'min-w-[44rem]' : 'min-w-[30rem]')}>
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-mist text-ink">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 align-bottom font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="border-t border-hairline">
              {cells.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="px-4 py-3 align-top font-semibold text-ink">{cell}</th>
                ) : (
                  <td key={i} className="px-4 py-3 align-top tabular-nums">{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Note({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <aside className="mt-8 rounded-2xl bg-mist px-6 py-5 text-[1.05rem] leading-relaxed text-slate-700 ring-1 ring-brand/15">
      {title && <p className="mb-1.5 font-semibold text-ink">{title}</p>}
      {children}
    </aside>
  )
}

/** One quiet way to try SchoolMule, inside a page people came to read. */
export function StartBox({ from, title, children }: { from: string; title: string; children: ReactNode }) {
  return (
    <aside className="mt-10 grid justify-items-start gap-5 rounded-[1.4rem] bg-leaders px-6 py-7 text-white sm:px-8">
      <div className="grid gap-2">
        <p className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{title}</p>
        <p className="max-w-xl leading-relaxed text-[#d7e8ef]">{children}</p>
      </div>
      <StartLink
        from={from}
        variant="plain"
        className="inline-flex min-h-12 items-center rounded-full bg-white px-6 font-semibold text-leaders transition-[background-color,transform] duration-200 ease-film hover:bg-mist active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
      >
        Start your school free
      </StartLink>
    </aside>
  )
}
