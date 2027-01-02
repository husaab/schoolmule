'use client'

// A starter as a family will see it: the public form's own questions, in its
// own order. It can be tried out; nothing typed here goes anywhere.

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import DOMPurify from 'dompurify'
import { PaperClipIcon } from '@heroicons/react/24/outline'
import FormField, { QuestionCard, TickBoxes } from '@/components/registration/PublicForm/FormField'
import GuardiansField from '@/components/registration/PublicForm/GuardiansField'
import SignatureField from '@/components/registration/PublicForm/SignatureField'
import { sectionsOf } from '@/lib/familyForm'
import { EMPTY_SIGNATURE, type SignatureDraft } from '@/lib/formSignature'
import type { FormField as FormFieldType, FormStarter, Guardian } from '@/services/types/registration'

interface Props {
  starter: FormStarter
  fields: FormFieldType[]
  schoolName: string
}

/** A blank to fill in stands out, as it does in the builder's notice. */
const markBlanks = (html: string): string => html.replace(/\[Add [^\]<]{1,120}\]/g, (blank) => `<mark>${blank}</mark>`)

export default function StarterPreview({ starter, fields, schoolName }: Props) {
  const { register } = useForm<Record<string, string>>()
  const [ticks, setTicks] = useState<Record<string, string[]>>({})
  const [guardians, setGuardians] = useState<Record<string, Guardian[]>>({})
  const [signature, setSignature] = useState<SignatureDraft>(EMPTY_SIGNATURE)
  const sections = sectionsOf(fields)

  const question = (field: FormFieldType) => {
    const index = sections.numbers[field.fieldId] - 1
    const id = field.fieldId
    if (!['file', 'checkbox', 'signature', 'guardians'].includes(field.fieldType)) {
      return <FormField key={id} field={field} register={register} errors={{}} index={index} />
    }
    return (
      <QuestionCard key={id} field={field} index={index}>
        {field.fieldType === 'checkbox' && <TickBoxes field={field} value={ticks[id] ?? []} onChange={(value) => setTicks((all) => ({ ...all, [id]: value }))} />}
        {field.fieldType === 'guardians' && <GuardiansField value={guardians[id] ?? []} onChange={(rows) => setGuardians((all) => ({ ...all, [id]: rows }))} idBase={`try-${id}`} />}
        {field.fieldType === 'signature' && <SignatureField value={signature} onChange={setSignature} labelledBy={`label-${id}`} inputId={`try-signer-${id}`} />}
        {field.fieldType === 'file' && (
          <p className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-500">
            <PaperClipIcon className="h-5 w-5 shrink-0" aria-hidden="true" />Families add a file or a photo here.
          </p>
        )}
      </QuestionCard>
    )
  }

  return (
    <div className="space-y-4 rounded-2xl bg-slate-50 p-3 sm:p-5">
      <div className="rounded-2xl border border-t-4 border-slate-200 border-t-cyan-500 bg-white p-6">
        <h3 className="text-2xl font-bold text-slate-900">{starter.title}</h3>
        {schoolName && <p className="mt-1 text-sm text-slate-500">{schoolName}</p>}
        {starter.description && (
          <div
            className="prose prose-slate mt-3 max-w-none text-sm text-slate-700 [&_mark]:rounded [&_mark]:bg-amber-100 [&_mark]:px-1 [&_mark]:text-amber-900 [&_p]:my-2"
            dangerouslySetInnerHTML={{ __html: markBlanks(DOMPurify.sanitize(starter.description)) }}
          />
        )}
      </div>
      {sections.before.map(question)}
      {sections.each.length > 0 && (
        <section aria-label="Asked for each child" className="space-y-4 rounded-2xl bg-slate-100 p-3 sm:p-4">
          <p className="px-1 text-sm text-slate-600">Asked for each child. Families can add brothers and sisters.</p>
          {sections.each.map(question)}
        </section>
      )}
      {sections.after.map(question)}
    </div>
  )
}
