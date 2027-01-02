import type { ComponentType, ReactNode } from 'react'
import type { WebsitePage } from '@/lib/marketing/site'
import type { Contents, Related } from '../article/ArticlePage'

/** One page under /guides: what it says about itself, and its words. */
export interface Guide {
  slug: string
  path: WebsitePage
  /** Short, for the breadcrumb and the image. */
  name: string
  metaTitle: string
  description: string
  title: ReactNode
  headline: string
  lead: string
  checked: string
  /** On the list of guides. */
  card: string
  og: { title: string; accent: string; sub: string; image?: string }
  contents: Contents[]
  related: Related[]
  Body: ComponentType
}
