import type { ReactNode } from 'react'
import type { WebsitePage } from '@/lib/marketing/site'

// A comparison says only what the other company says about itself, with a link
// to where. "We didn't see it on their pages" is as far as it goes: never
// "they don't have it". "Choose them if" comes before "Choose SchoolMule if".

export interface ComparisonRow {
  what: string
  them: ReactNode
  us: ReactNode
}

export interface Comparison {
  slug: string
  path: WebsitePage
  /** The other product, as it writes its own name. */
  product: string
  metaTitle: string
  description: string
  title: ReactNode
  headline: string
  lead: string
  /** On the list of comparisons. */
  card: string
  inShort: ReactNode
  whoFor: { them: ReactNode; us: ReactNode }
  /** What each costs. Anything with sums uses lib/marketing/softwarePrices. */
  price: ReactNode
  rows: ComparisonRow[]
  chooseThem: ReactNode[]
  chooseUs: ReactNode[]
  /** Getting your lists out of what you use now. */
  moving: ReactNode
}
