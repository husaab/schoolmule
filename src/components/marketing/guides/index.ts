import { checklist } from './Checklist'
import { reportCards } from './ReportCards'
import { softwareCost } from './SoftwareCost'
import { startASchool } from './StartASchool'
import type { Guide } from './types'

/** Every guide, in the order the list shows them: the order a new school meets them. */
export const GUIDES: Guide[] = [startASchool, checklist, reportCards, softwareCost]

export const guide = (slug: string): Guide | undefined => GUIDES.find((g) => g.slug === slug)
