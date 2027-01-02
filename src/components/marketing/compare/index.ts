import { dreamClass } from './DreamClass'
import { edsby } from './Edsby'
import { googleClassroom } from './GoogleClassroom'
import { gradelink } from './Gradelink'
import type { Comparison } from './types'

/** Every comparison, in the order the list shows them. */
export const COMPARISONS: Comparison[] = [dreamClass, gradelink, edsby, googleClassroom]

export const comparison = (slug: string): Comparison | undefined => COMPARISONS.find((c) => c.slug === slug)
