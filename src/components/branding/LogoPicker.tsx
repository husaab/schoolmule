// src/components/branding/LogoPicker.tsx
// A school's logo field: shows the current or picked logo, and picks, replaces
// or removes one. The upload itself happens when the form is saved.
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { PhotoIcon } from '@heroicons/react/24/outline'
import SchoolLogo from '@/components/branding/SchoolLogo'
import { Button } from '@/components/shared/modalKit'
import { LOGO_TYPES, logoFileError } from '@/lib/observeSchools'

export type LogoChoice =
  | { kind: 'keep' }
  | { kind: 'new'; file: File }
  | { kind: 'remove' }

interface Props {
  code: string | null
  name: string
  /** The school's uploaded logo now (edit), or null. */
  currentUrl: string | null
  choice: LogoChoice
  onChange: (choice: LogoChoice) => void
  /** Where the logo shows, in the form's own words. */
  hint?: string
}

const DEFAULT_HINT = 'Shown on the signup page, in the app header and in emails. Blank edges are trimmed.'

export default function LogoPicker({ code, name, currentUrl, choice, onChange, hint = DEFAULT_HINT }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const preview = useMemo(() => (choice.kind === 'new' ? URL.createObjectURL(choice.file) : null), [choice])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  const shownUrl = choice.kind === 'new' ? preview : choice.kind === 'remove' ? null : currentUrl
  const hasUploaded = choice.kind === 'new' || (choice.kind === 'keep' && Boolean(currentUrl))

  const pick = (file: File | undefined) => {
    if (!file) return
    const problem = logoFileError(file)
    setError(problem)
    if (!problem) onChange({ kind: 'new', file })
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        {/* With nothing uploaded this shows the built-in logo, or the initial. */}
        <SchoolLogo schoolCode={code} logoUrl={shownUrl} name={name || null} size={64} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
            <PhotoIcon className="h-4 w-4" />
            {hasUploaded ? 'Replace logo' : 'Upload logo'}
          </Button>
          {choice.kind === 'new' && (
            <Button type="button" variant="secondary" onClick={() => onChange({ kind: 'keep' })}>Undo</Button>
          )}
          {choice.kind === 'keep' && currentUrl && (
            <Button type="button" variant="secondary" onClick={() => onChange({ kind: 'remove' })}>Remove</Button>
          )}
          {choice.kind === 'remove' && (
            <Button type="button" variant="secondary" onClick={() => onChange({ kind: 'keep' })}>Keep it</Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={LOGO_TYPES.join(',')}
          className="hidden"
          aria-label="School logo file"
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <p className="mt-2 text-xs text-slate-400">
        {choice.kind === 'remove'
          ? 'The uploaded logo will be removed on save.'
          : `PNG, JPEG or WebP, up to 5 MB. ${hint}`}
      </p>
      {error && <p role="alert" className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  )
}
