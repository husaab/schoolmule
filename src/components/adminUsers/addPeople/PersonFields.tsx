'use client'

// One person on Add people: the few things everyone needs, and the rest of a
// member of staff behind "More options".

import { useId, useState, type ReactNode } from 'react'
import { ChevronDownIcon, TrashIcon } from '@heroicons/react/24/outline'
import { Field, FieldRow, inputClass, selectClass } from '@/components/shared/modalKit'
import { OTHER, RELATIONS, personName, type PeopleKind, type Person, type PersonField, type PersonProblems } from '@/lib/addPeople'
import type { AccessRole } from '@/services/types/accessRole'
import type { Honorific } from '@/services/types/adminUser'

const HONORIFICS: Honorific[] = ['Mr.', 'Ms.', 'Mrs.', 'Dr.']

interface Props {
  kind: PeopleKind
  person: Person
  /** What to fix, once sending was tried. */
  problems: PersonProblems
  /** Why the server said no to this one. */
  refused?: string
  /** The family's children were chosen, so each parent is something to them. */
  hasChildren: boolean
  /** Full admins make administrators and choose access roles. */
  fullAdmin: boolean
  accessRoles: AccessRole[]
  /** "Person 2", where there are several. */
  title: string | null
  takesFocus: boolean
  onChange: (patch: Partial<Person>) => void
  onRemove: () => void
}

export default function PersonFields({ kind, person, problems, refused, hasChildren, fullAdmin, accessRoles, title, takesFocus, onChange, onRemove }: Props) {
  const id = useId()
  const [more, setMore] = useState(Boolean(problems.phone))
  const staff = kind === 'staff'
  const showMore = more || (staff && Boolean(problems.phone))

  const field = (name: PersonField, label: string, control: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode, { required = false, hint = '' } = {}) => (
    <Field label={label} htmlFor={`${id}-${name}`} required={required} hint={problems[name] ? undefined : hint}>
      {control({ id: `${id}-${name}`, 'aria-invalid': Boolean(problems[name]), 'aria-describedby': problems[name] ? `${id}-${name}-problem` : undefined })}
      {problems[name] && <p id={`${id}-${name}-problem`} className="mt-1 text-xs font-medium text-rose-700">{problems[name]}</p>}
    </Field>
  )
  const text = (name: 'firstName' | 'lastName' | 'email' | 'phone', label: string, extra: { type?: string; placeholder?: string; required?: boolean; hint?: string; focus?: boolean } = {}) =>
    field(name, label, (props) => (
      <input
        {...props}
        type={extra.type ?? 'text'}
        autoComplete="off"
        autoFocus={extra.focus}
        value={person[name]}
        placeholder={extra.placeholder}
        onChange={(e) => onChange({ [name]: e.target.value })}
        className={`${inputClass} ${problems[name] ? 'border-rose-400' : ''}`}
      />
    ), extra)

  const phone = text('phone', 'Phone', { type: 'tel', placeholder: '416-555-0100', hint: staff ? 'Only the office sees it.' : '' })

  return (
    <fieldset className={title ? 'rounded-2xl border border-line px-4 pb-4 pt-3' : ''}>
      <legend className="sr-only">{personName(person) || title || (staff ? 'New staff member' : 'New parent')}</legend>
      {title && (
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <button type="button" onClick={onRemove} aria-label={`Remove ${personName(person) || title}`} className="-mr-1.5 cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600">
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      )}
      {refused && <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{refused}</p>}
      <div className="space-y-3">
        <FieldRow>
          {text('firstName', 'First name', { required: true, focus: takesFocus })}
          {text('lastName', 'Last name', { required: true })}
        </FieldRow>
        <FieldRow>
          {text('email', 'Email', { type: 'email', placeholder: 'name@example.com', required: staff, hint: staff ? '' : 'Without one they’re kept as a contact and can’t sign in.' })}
          {staff ? (
            <Field label="Role" htmlFor={`${id}-role`} hint={person.role === 'ADMIN' ? 'Sees and changes everything at your school.' : undefined}>
              <select id={`${id}-role`} value={person.role} disabled={!fullAdmin} onChange={(e) => onChange({ role: e.target.value as Person['role'] })} className={selectClass}>
                <option value="TEACHER">Teacher</option>
                {fullAdmin && <option value="ADMIN">Administrator</option>}
              </select>
            </Field>
          ) : phone}
        </FieldRow>
        {!staff && hasChildren && (
          <FieldRow>
            {field('relation', 'Relation to the child', (props) => (
              <select {...props} value={person.relation} onChange={(e) => onChange({ relation: e.target.value })} className={`${selectClass} ${problems.relation ? 'border-rose-400' : ''}`}>
                <option value="">Choose…</option>
                {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            ), { required: true })}
            {person.relation === OTHER && (
              <Field label="What are they?" htmlFor={`${id}-other`}>
                <input id={`${id}-other`} value={person.otherRelation} maxLength={60} placeholder="Aunt, stepfather…" onChange={(e) => onChange({ otherRelation: e.target.value })} className={inputClass} />
              </Field>
            )}
          </FieldRow>
        )}
        {staff && (
          <div>
            <button
              type="button"
              aria-expanded={showMore}
              aria-controls={`${id}-more`}
              onClick={() => setMore(!showMore)}
              className="inline-flex cursor-pointer items-center gap-1 rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              More options
              <ChevronDownIcon className={`h-4 w-4 transition-transform motion-reduce:transition-none ${showMore ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <div id={`${id}-more`} hidden={!showMore} className="mt-3 space-y-3">
              <FieldRow>
                <Field label="Salutation" htmlFor={`${id}-honorific`} hint={`Parents see “${[person.honorific, personName(person) || 'First Last'].filter(Boolean).join(' ')}”.`}>
                  <select id={`${id}-honorific`} value={person.honorific} onChange={(e) => onChange({ honorific: e.target.value as Person['honorific'] })} className={selectClass}>
                    <option value="">None</option>
                    {HONORIFICS.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </Field>
                {phone}
              </FieldRow>
              {fullAdmin && accessRoles.length > 0 && (
                <Field
                  label="Access role"
                  htmlFor={`${id}-access`}
                  hint={accessRoles.find((r) => r.roleId === person.accessRoleId)?.description || (person.accessRoleId ? 'Only what this role allows, plus their own classes.' : undefined)}
                >
                  <select id={`${id}-access`} value={person.accessRoleId} onChange={(e) => onChange({ accessRoleId: e.target.value })} className={selectClass}>
                    <option value="">{person.role === 'ADMIN' ? 'Everything (built-in Administrator)' : 'Their own classes (built-in Teacher)'}</option>
                    {accessRoles.map((r) => <option key={r.roleId} value={r.roleId}>{r.name}</option>)}
                  </select>
                </Field>
              )}
              {person.role === 'ADMIN' && (
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                  <input type="checkbox" checked={person.alsoTeaches} onChange={(e) => onChange({ alsoTeaches: e.target.checked })} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
                  <span>Also teaches, so they can be given classes and a homeroom</span>
                </label>
              )}
            </div>
          </div>
        )}
      </div>
    </fieldset>
  )
}
