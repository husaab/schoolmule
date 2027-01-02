// src/components/classes/home/ClassesHomeHeader.tsx
// The Classes home heading (the Teacher-Home board): "Your classes" ("All
// classes" for admins) with the term, class and grade counts, then the term
// picker, the Cards | List switch and "Add class" (for anyone who can change
// the year's classes; an icon alone on a phone).
'use client'

import { ArrowUpTrayIcon, PlusIcon } from '@heroicons/react/24/outline'
import Segmented from '@/components/shared/Segmented'
import PageHeader, { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import SearchableSelect from '@/components/ui/SearchableSelect'
import type { TermPayload } from '@/services/types/term'
import { activeTermsLabel, termOptionLabel } from '@/lib/terms'

export type ClassesView = 'cards' | 'list'

interface ClassesHomeHeaderProps {
  /** "Your classes", or "All classes" for admins. */
  title: string
  /** "Term 1 · 4 classes · 3 grades" */
  summary: string
  /** 'active' | 'all' | a term name (the `term` URL filter). */
  term: string
  terms: TermPayload[]
  onTermChange: (term: string) => void
  view: ClassesView
  onViewChange: (view: ClassesView) => void
  /** Omitted when the viewer may not add classes (a past school year, for teachers). */
  onAdd?: () => void
  /** A class list in a spreadsheet, where the school can bring one in. */
  onImport?: () => void
}

const VIEWS: { id: ClassesView; label: string }[] = [
  { id: 'cards', label: 'Cards' },
  { id: 'list', label: 'List' },
]

export default function ClassesHomeHeader({
  title,
  summary,
  term,
  terms,
  onTermChange,
  view,
  onViewChange,
  onAdd,
  onImport,
}: ClassesHomeHeaderProps) {
  const active = activeTermsLabel(terms)
  const termOptions = [
    { value: 'active', label: active ? `Active term (${active})` : 'Active term' },
    { value: 'all', label: 'All terms' },
    ...terms.map((t) => ({ value: t.name, label: termOptionLabel(t) })),
  ]

  return (
    <PageHeader
      title={title}
      meta={summary}
      actions={(
        <>
          <SearchableSelect
            options={termOptions}
            value={term}
            onChange={onTermChange}
            ariaLabel="Term"
            searchPlaceholder="Find a term"
            size="sm"
            className="min-w-[11rem]"
          />
          <Segmented label="View" options={VIEWS} value={view} onChange={onViewChange} />
          {onImport && (
            <button type="button" onClick={onImport} className={headerButton}>
              <ArrowUpTrayIcon className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Import classes
            </button>
          )}
        </>
      )}
      primary={onAdd && (
        <button type="button" onClick={onAdd} className={headerPrimary}>
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Add class
        </button>
      )}
    />
  )
}
