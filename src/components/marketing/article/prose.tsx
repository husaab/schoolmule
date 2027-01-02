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

/**
 * A table that fits a phone. `wide` is for cells with sentences in them: on a
 * phone each row becomes a card, with the column's name above each cell, so
 * the last column is never off the screen. The roles say it is still a table
 * (a browser forgets when its rows aren't laid out as rows). Without `wide` it
 * stays a table of short cells, such as prices.
 */
export function DataTable({ caption, head, rows, wide }: { caption: string; head: string[]; rows: ReactNode[][]; wide?: boolean }) {
  const cell = wide ? 'px-4 py-3 max-sm:block max-sm:px-5 max-sm:py-0' : 'px-4 py-3 max-sm:px-2.5 max-sm:first:pl-4'
  return (
    <div className="mt-7 overflow-x-auto rounded-2xl bg-white ring-1 ring-hairline">
      <table role="table" className={cx('w-full border-collapse text-left text-[0.98rem] leading-relaxed text-slate-700', wide ? 'max-sm:block' : 'max-sm:text-[0.92rem]')}>
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className={cx('bg-mist text-ink', wide && 'max-sm:sr-only')}>
          <tr role="row">
            {head.map((h, i) => (
              <th key={i} role="columnheader" scope="col" className={cx('align-bottom font-semibold', cell)}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className={cx(wide && 'max-sm:block')}>
          {rows.map((cells, r) => (
            <tr key={r} role="row" className={cx('border-t border-hairline', wide && 'max-sm:grid max-sm:gap-2.5 max-sm:py-5 max-sm:first:border-t-0')}>
              {cells.map((c, i) =>
                i === 0 ? (
                  <th key={i} role="rowheader" scope="row" className={cx('align-top font-semibold text-ink', cell, wide && 'max-sm:text-[1.05rem]')}>{c}</th>
                ) : (
                  <td key={i} role="cell" className={cx('align-top tabular-nums', cell)}>
                    {wide && <span aria-hidden className="block text-[0.85rem] font-medium text-slate-500 sm:hidden">{head[i]}</span>}
                    {c}
                  </td>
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
