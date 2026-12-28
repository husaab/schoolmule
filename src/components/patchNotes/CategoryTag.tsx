import type { PatchNoteCategory } from '@/services/types/patchNote'

const CATEGORY_CONFIG: Record<PatchNoteCategory, { label: string; color: string }> = {
  new_feature: { label: 'NEW FEATURE', color: 'bg-accent' },
  improvement: { label: 'IMPROVEMENT', color: 'bg-violet-600' },
  bug_fix: { label: 'BUG FIX', color: 'bg-orange-700' },
  announcement: { label: 'ANNOUNCEMENT', color: 'bg-blue-700' },
  coming_soon: { label: 'COMING SOON', color: 'bg-emerald-600' },
  heads_up: { label: 'HEADS UP', color: 'bg-rose-600' },
}

export default function CategoryTag({ category }: { category: PatchNoteCategory }) {
  const config = CATEGORY_CONFIG[category]
  return (
    <span
      className={`${config.color} text-white text-[11px] font-semibold px-2 py-0.5 rounded-full`}
    >
      {config.label}
    </span>
  )
}
