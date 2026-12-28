// File: src/components/gradebook/AssessmentJumper.tsx
// "Jump to assessment" above a score grid that is wider than the page: pick a
// column and the grid scrolls to it. The parent owns the scrolling.
'use client'

import SearchableSelect from '@/components/ui/SearchableSelect'
import type { AssessmentPayload } from '@/services/types/assessment'

interface AssessmentJumperProps {
  /** Parents/standalone only (the columns actually shown in the grid) */
  assessments: AssessmentPayload[]
  onJump: (assessmentId: string) => void
}

export default function AssessmentJumper({ assessments, onJump }: AssessmentJumperProps) {
  if (assessments.length < 3) return null
  return (
    <div className="pb-2">
      <SearchableSelect
        options={assessments.map((a) => ({ value: a.assessmentId, label: a.name }))}
        value=""
        onChange={onJump}
        placeholder={`Jump to assessment (${assessments.length})`}
        ariaLabel="Jump to assessment"
        searchPlaceholder="Find an assessment"
        size="sm"
        className="w-60"
      />
    </div>
  )
}
