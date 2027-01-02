import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ArticlePage from '@/components/marketing/article/ArticlePage'
import { GUIDES, guide } from '@/components/marketing/guides'
import { pageMetadata } from '@/lib/marketing/seo'

// Each guide's words are in components/marketing/guides.
export const dynamicParams = false

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = guide((await params).slug)
  return g ? pageMetadata({ title: g.metaTitle, description: g.description, path: g.path }) : {}
}

export default async function GuidePage({ params }: Props) {
  const g = guide((await params).slug)
  if (!g) notFound()
  const { Body, slug, ...page } = g
  return (
    <ArticlePage {...page} parent={{ name: 'Guides', href: '/guides' }} from={`guide-${slug}`}>
      <Body />
    </ArticlePage>
  )
}
