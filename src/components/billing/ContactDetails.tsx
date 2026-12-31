'use client'
// Who the receipts go to, and the address the tax goes by. Shown, then edited in
// its place.

import { useState, type FormEvent } from 'react'
import { Button, Field, FieldRow, inputClass, selectClass } from '@/components/shared/modalKit'
import type { BillingAddress, BillingContact, BillingDetails } from '@/services/types/billing'
import type { BillingFailure } from '@/lib/billingManage'
import { Problem, Row } from './BillingSection'

const PROVINCES = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'], ['NT', 'Northwest Territories'], ['NS', 'Nova Scotia'],
  ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'], ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
] as const
const COUNTRIES: Record<string, string> = { CA: 'Canada', US: 'United States' }

/** The lines of an address as they go on an envelope. */
const addressLines = ({ line1, line2, city, province, postalCode, country }: BillingAddress): string[] =>
  [line1, line2, [city, province, postalCode].filter(Boolean).join(' '), country && country !== 'CA' ? COUNTRIES[country] ?? country : null].filter((line): line is string => Boolean(line))

interface ContactDetailsProps {
  billing: BillingDetails
  busy: string | null
  editing: boolean
  /** Why saving came to nothing. */
  failure: BillingFailure | null
  onEdit: () => void
  onClose: () => void
  onSave: (details: { name: string; email: string; address: BillingAddress | null }) => void
}

function DetailsForm({ details, taxOn, busy, failure, onClose, onSave }: { details: BillingContact | null } & Pick<BillingDetails, 'taxOn'> & Pick<ContactDetailsProps, 'busy' | 'failure' | 'onClose' | 'onSave'>) {
  const [name, setName] = useState(details?.name ?? '')
  const [email, setEmail] = useState(details?.email ?? '')
  const [address, setAddress] = useState({
    line1: details?.address?.line1 ?? '', line2: details?.address?.line2 ?? '', city: details?.address?.city ?? '',
    province: details?.address?.province ?? 'ON', postalCode: details?.address?.postalCode ?? '', country: details?.address?.country ?? 'CA',
  })
  const set = (key: keyof typeof address) => (e: { target: { value: string } }) => setAddress((a) => ({ ...a, [key]: e.target.value }))
  const inCanada = address.country === 'CA'
  const countries = address.country in COUNTRIES ? COUNTRIES : { ...COUNTRIES, [address.country]: address.country }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSave({ name: name.trim(), email: email.trim(), address: taxOn ? { ...address, line2: address.line2.trim() || null } : null })
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <FieldRow>
        <Field label="Name on receipts" htmlFor="billing-name" required>
          <input id="billing-name" required maxLength={120} autoComplete="organization" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Email for receipts" htmlFor="billing-email" required>
          <input id="billing-email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        </Field>
      </FieldRow>
      {taxOn && (
        <>
          <FieldRow>
            <Field label="Street address" htmlFor="billing-line1" required>
              <input id="billing-line1" required maxLength={120} autoComplete="address-line1" value={address.line1} onChange={set('line1')} className={inputClass} />
            </Field>
            <Field label="Unit or suite" htmlFor="billing-line2">
              <input id="billing-line2" maxLength={120} autoComplete="address-line2" value={address.line2} onChange={set('line2')} className={inputClass} />
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label="City" htmlFor="billing-city" required>
              <input id="billing-city" required maxLength={80} autoComplete="address-level2" value={address.city} onChange={set('city')} className={inputClass} />
            </Field>
            <Field label={inCanada ? 'Province' : 'State or region'} htmlFor="billing-province" required>
              {inCanada ? (
                <select id="billing-province" autoComplete="address-level1" value={address.province} onChange={set('province')} className={selectClass}>
                  {!PROVINCES.some(([code]) => code === address.province) && <option value={address.province}>{address.province || 'Choose one'}</option>}
                  {PROVINCES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              ) : (
                <input id="billing-province" required maxLength={40} autoComplete="address-level1" value={address.province} onChange={set('province')} className={inputClass} />
              )}
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label={inCanada ? 'Postal code' : 'Postal or ZIP code'} htmlFor="billing-postal" required>
              <input id="billing-postal" required maxLength={20} autoComplete="postal-code" value={address.postalCode} onChange={set('postalCode')} className={inputClass} />
            </Field>
            <Field label="Country" htmlFor="billing-country" required>
              <select id="billing-country" autoComplete="country" value={address.country} onChange={(e) => setAddress((a) => ({ ...a, country: e.target.value, province: e.target.value === 'CA' ? 'ON' : '' }))} className={selectClass}>
                {Object.entries(countries).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </Field>
          </FieldRow>
          <p className="text-sm text-slate-500">The address decides which taxes are added.</p>
        </>
      )}
      {failure && <Problem failure={failure} />}
      <div className="flex flex-wrap gap-2 max-sm:flex-col">
        <Button type="submit" loading={busy === 'details'} disabled={busy !== null} className="min-h-10">Save details</Button>
        <Button type="button" variant="secondary" disabled={busy === 'details'} onClick={onClose} className="min-h-10">Cancel</Button>
      </div>
    </form>
  )
}

export default function ContactDetails({ billing, busy, editing, failure, onEdit, onClose, onSave }: ContactDetailsProps) {
  const { details, taxOn, stripeAnswered } = billing
  if (editing) return <DetailsForm details={details} taxOn={taxOn} busy={busy} failure={failure} onClose={onClose} onSave={onSave} />
  if (!stripeAnswered) return <p className="text-sm text-slate-600">Your billing details didn’t load.</p>
  return (
    <>
      <dl>
        <Row label="Name on receipts">{details?.name || 'None yet'}</Row>
        <Row label="Receipts go to"><span className="break-all">{details?.email || 'None yet'}</span></Row>
        {(taxOn || details?.address) && (
          <Row label="Billing address">{details?.address ? addressLines(details.address).map((line) => <span key={line} className="block">{line}</span>) : 'None yet'}</Row>
        )}
      </dl>
      <Button type="button" variant="secondary" disabled={busy !== null} onClick={onEdit} className="min-h-10">Edit details</Button>
    </>
  )
}
