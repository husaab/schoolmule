import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ArticlePage from '@/components/marketing/article/ArticlePage'
import { COMPARISONS, comparison } from '@/components/marketing/compare'
import ComparisonBody, { comparisonContents } from '@/components/marketing/compare/ComparisonBody'
import { TO } from '@/components/marketing/guides/links'
import { pageMetadata } from '@/lib/marketing/seo'
import { PRICES_CHECKED } from '@/lib/marketing/softwarePrices'

// SchoolMule beside one other product. What each page says is in
// components/marketing/compare.
export const dynamicParams = false

export function generateStaticParams() {
  return COMPARISONS.map((c) => ({ product: c.slug }))
}

type Props = { params: Promise<{ product: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = comparison((await params).product)
  return c ? pageMetadata({ title: c.metaTitle, description: c.description, path: c.path }) : {}
}

export default async function ComparePage({ params }: Props) {
  const c = comparison((await params).product)
  if (!c) notFound()
  return (
    <ArticlePage
      path={c.path}
      parent={{ name: 'Compare', href: '/compare' }}
      name={c.product}
      title={c.title}
      headline={c.headline}
      description={c.description}
      lead={c.lead}
      checked={`${c.product}’s pages were read on`}
      checkedOn={PRICES_CHECKED}
      contents={comparisonContents(c)}
      related={[...COMPARISONS.filter((o) => o !== c).slice(0, 2).map((o) => ({ href: o.path, title: o.headline, text: o.card })), TO.cost]}
      from={`compare-${c.slug}`}
    >
      <ComparisonBody data={c} />
    </ArticlePage>
  )
}
