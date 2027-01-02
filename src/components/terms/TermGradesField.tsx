// src/components/terms/TermGradesField.tsx
// Who a term is for, on the Add and Edit term forms of a school with high
// school grades: every grade, or only Grades 9 to 12 (lib/terms.ts).
import { Field, selectClass } from '@/components/shared/modalKit'

interface TermGradesFieldProps {
  id: string
  value: boolean
  onChange: (highSchool: boolean) => void
  /** The high school has terms of its own already, so the others are the other grades'. */
  split: boolean
}

export default function TermGradesField({ id, value, onChange, split }: TermGradesFieldProps) {
  return (
    <Field
      label="Grades"
      htmlFor={id}
      hint={value ? 'Grades 9 to 12 then go by their own terms, and your other terms are for the other grades.' : undefined}
    >
      <select id={id} value={value ? 'high' : 'all'} onChange={(e) => onChange(e.target.value === 'high')} className={selectClass}>
        <option value="all">{split ? 'Up to Grade 8' : 'Every grade'}</option>
        <option value="high">Only Grades 9 to 12</option>
      </select>
    </Field>
  )
}
