'use client'

import React from 'react'
import { ArrowPathIcon } from '@heroicons/react/24/outline'
import { Field, FieldRow, FormSection, inputClass, selectClass } from '../shared/modalKit'
import { homeroomLabel } from '@/lib/staffDirectory'

/**
 * Every field on a staff directory record, in one place.
 *
 * Add and Edit ask for exactly the same information, so they share this rather
 * than keeping two copies of nine inputs in sync by hand. The fields are grouped
 * the way the directory reads: who the person is and what they teach, then how
 * to reach them and when.
 *
 * `onChange` is the raw change event rather than a (field, value) pair because
 * both modals drive their state off the input's `name` attribute; keeping that
 * contract leaves their submit payloads untouched.
 *
 * With `linked`, the entry follows a staff account: its name, email, classes
 * and homeroom are shown from the account (read-only), the role may be left
 * blank to follow the account, and only the contact details are asked for.
 */

/** What a linked entry shows from its account. */
export interface LinkedAccountPreview {
  fullName: string | null
  email: string | null
  teachingAssignments: string[]
  homeroomGrade: string | null
  /** The role shown while the office leaves it blank. */
  autoRole: string
}

/** The account's side of a linked entry, read-only. */
export const AccountPreview: React.FC<{ account: LinkedAccountPreview; note?: string }> = ({ account, note }) => {
  const homeroom = homeroomLabel(account.homeroomGrade)
  return (
    <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-700">
        <ArrowPathIcon className="h-3.5 w-3.5" aria-hidden="true" />
        From their account
      </p>
      <p className="mt-1.5 text-sm font-semibold text-slate-900">{account.fullName || 'Unnamed account'}</p>
      {account.email && <p className="text-sm text-slate-600">{account.email}</p>}
      <dl className="mt-2 space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-slate-500">Teaches</dt>
          <dd className="text-slate-800">
            {account.teachingAssignments.length ? account.teachingAssignments.join(', ') : 'No classes this year'}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-slate-500">Homeroom</dt>
          <dd className="text-slate-800">{homeroom ?? 'None'}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-slate-500">{note ?? 'These stay up to date by themselves when their classes or homeroom change.'}</p>
    </div>
  )
}

export interface StaffFormValues {
  school: string
  fullName: string
  staffRole: string
  /**
   * The raw comma-separated text the user types. It is split into a string[]
   * at the submit boundary — keeping it as an array in form state meant the
   * text input wrote a plain string into it and submit threw on .map().
   */
  teachingAssignments?: string
  homeroomGrade?: string
  email?: string
  phone?: string
  preferredContact?: string
  phoneContactHours?: string
  emailContactHours?: string
}

/** "Math Grade 5, Science Grade 6" -> ["Math Grade 5", "Science Grade 6"] */
export const splitAssignments = (raw?: string): string[] =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/**
 * The body for a save. Every field goes, so clearing one ('' or no
 * assignments) clears it on the server. A linked entry sends only what the
 * office keeps: the account supplies the rest.
 */
export const staffFormPayload = (values: StaffFormValues, linked: boolean) => {
  const contact = {
    school: values.school,
    staffRole: values.staffRole.trim(),
    phone: values.phone?.trim() ?? '',
    preferredContact: values.preferredContact ?? '',
    phoneContactHours: values.phoneContactHours?.trim() ?? '',
    emailContactHours: values.emailContactHours?.trim() ?? '',
  }
  if (linked) return contact
  return {
    ...contact,
    fullName: values.fullName.trim(),
    teachingAssignments: splitAssignments(values.teachingAssignments),
    homeroomGrade: values.homeroomGrade ?? '',
    email: values.email?.trim() ?? '',
  }
}

/** A saved entry as form values (assignments as comma-separated text). */
export const staffFormValuesOf = (staff: import('@/services/types/staff').StaffPayload, school: string): StaffFormValues => ({
  school,
  fullName: staff.fullName || '',
  // A linked entry's automatic role is shown as the field's placeholder, not typed into it.
  staffRole: staff.roleIsAuto ? '' : staff.staffRole || '',
  teachingAssignments: Array.isArray(staff.teachingAssignments) ? staff.teachingAssignments.join(', ') : (staff.teachingAssignments ?? ''),
  homeroomGrade: staff.homeroomGrade || '',
  email: staff.email || '',
  phone: staff.phone || '',
  preferredContact: staff.preferredContact || '',
  phoneContactHours: staff.phoneContactHours || '',
  emailContactHours: staff.emailContactHours || '',
})

export const emptyStaffForm: StaffFormValues = {
  school: '',
  fullName: '',
  staffRole: '',
  teachingAssignments: '',
  homeroomGrade: '',
  email: '',
  phone: '',
  preferredContact: '',
  phoneContactHours: '',
  emailContactHours: '',
}

interface StaffFormFieldsProps {
  values: StaffFormValues
  onChange: (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => void
  /** Prefix for input ids, so two forms can coexist on a page without colliding. */
  idPrefix: string
  /** The account the entry follows: its fields are shown, not asked for. */
  linked?: LinkedAccountPreview | null
}

const StaffFormFields: React.FC<StaffFormFieldsProps> = ({ values, onChange, idPrefix, linked = null }) => {
  const id = (field: string) => `${idPrefix}-${field}`

  if (linked) {
    return (
      <>
        <FormSection label="Staff member">
          <AccountPreview account={linked} />
          <Field
            label="Staff role"
            htmlFor={id('staff-role')}
            hint="Leave blank to follow their account. Type one to show it instead, e.g. Vice Principal."
          >
            <input
              id={id('staff-role')}
              type="text"
              name="staffRole"
              value={values.staffRole}
              onChange={onChange}
              placeholder={`${linked.autoRole} (automatic)`}
              className={inputClass}
            />
          </Field>
        </FormSection>
        <ContactFields values={values} onChange={onChange} id={id} withEmail={false} />
      </>
    )
  }

  return (
    <>
      <FormSection label="Staff member">
        <FieldRow>
          <Field label="Full name" htmlFor={id('full-name')} required>
            <input
              id={id('full-name')}
              type="text"
              name="fullName"
              value={values.fullName}
              onChange={onChange}
              placeholder="e.g. Amina Khalid"
              className={inputClass}
              required
            />
          </Field>

          <Field label="Staff role" htmlFor={id('staff-role')} required>
            <input
              id={id('staff-role')}
              type="text"
              name="staffRole"
              value={values.staffRole}
              onChange={onChange}
              placeholder="e.g. Teacher, Principal, Secretary"
              className={inputClass}
              required
            />
          </Field>
        </FieldRow>

        <Field
          label="Teaching assignments"
          htmlFor={id('teaching-assignments')}
          hint="Separate multiple assignments with commas."
        >
          <input
            id={id('teaching-assignments')}
            type="text"
            name="teachingAssignments"
            value={values.teachingAssignments}
            onChange={onChange}
            placeholder="e.g. Math Grade 5, Science Grade 6"
            className={inputClass}
          />
        </Field>

        <Field label="Homeroom grade" htmlFor={id('homeroom-grade')}>
          <select
            id={id('homeroom-grade')}
            name="homeroomGrade"
            value={values.homeroomGrade}
            onChange={onChange}
            className={selectClass}
          >
            <option value="">Not assigned</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((grade) => (
              <option key={grade} value={grade.toString()}>
                {grade}
              </option>
            ))}
          </select>
        </Field>
      </FormSection>

      <ContactFields values={values} onChange={onChange} id={id} withEmail />
    </>
  )
}

interface ContactFieldsProps {
  values: StaffFormValues
  onChange: StaffFormFieldsProps['onChange']
  id: (field: string) => string
  /** A linked entry's email comes from its account. */
  withEmail: boolean
}

const ContactFields: React.FC<ContactFieldsProps> = ({ values, onChange, id, withEmail }) => {
  const phone = (
    <Field
      label="Phone"
      htmlFor={id('phone')}
      hint={withEmail ? undefined : 'The number families should call. The phone on their account is never shown.'}
    >
      <input
        id={id('phone')}
        type="tel"
        name="phone"
        value={values.phone}
        onChange={onChange}
        placeholder="416-654-0340"
        className={inputClass}
      />
    </Field>
  )

  return (
    <FormSection label="Contact">
      {withEmail ? (
        <FieldRow>
          <Field label="Email" htmlFor={id('email')}>
            <input
              id={id('email')}
              type="email"
              name="email"
              value={values.email}
              onChange={onChange}
              placeholder="amina@school.org"
              className={inputClass}
            />
          </Field>
          {phone}
        </FieldRow>
      ) : (
        phone
      )}

      <Field label="Preferred contact method" htmlFor={id('preferred-contact')}>
        <select
          id={id('preferred-contact')}
          name="preferredContact"
          value={values.preferredContact}
          onChange={onChange}
          className={selectClass}
        >
          <option value="">No preference</option>
          <option value="Email">Email</option>
          <option value="Phone">Phone</option>
          <option value="Both">Both</option>
        </select>
      </Field>

      <FieldRow>
        <Field label="Phone contact hours" htmlFor={id('phone-hours')}>
          <input
            id={id('phone-hours')}
            type="text"
            name="phoneContactHours"
            value={values.phoneContactHours}
            onChange={onChange}
            placeholder="e.g. 9 AM - 3 PM weekdays"
            className={inputClass}
          />
        </Field>

        <Field label="Email contact hours" htmlFor={id('email-hours')}>
          <input
            id={id('email-hours')}
            type="text"
            name="emailContactHours"
            value={values.emailContactHours}
            onChange={onChange}
            placeholder="e.g. 24 hours, check daily"
            className={inputClass}
          />
        </Field>
      </FieldRow>
    </FormSection>
  )
}

export default StaffFormFields
