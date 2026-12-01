'use client'

// Shop → Settings: the shop's name and intro, who can order, how families
// get their order (and pickup instructions), paying at the office and how
// long an unpaid order is held, who is told about new orders, and whether
// tax is added or included; beside them, the categories. The settings save
// with one Save button (leaving with changes asks first); categories save as
// they change. Opening and closing the shop, and its link, come with the
// storefront.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { AdjustmentsHorizontalIcon, CheckIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Button, Field, inputClass, textareaClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import {
  HOLD_DAYS_MAX,
  HOLD_DAYS_MIN,
  MAX_EXTRA_EMAILS,
  SHOP_NAME_MAX,
  SHOP_TEXT_MAX,
  SHOP_WHO_LABELS,
  settingsDirty,
  settingsDraftFrom,
  settingsErrorPlace,
  settingsPatch,
  settingsProblems,
  type SettingsDraft,
  type SettingsField,
} from '@/lib/shop'
import { isApiError } from '@/services/apiClient'
import { getShopSettings, updateShopSettings } from '@/services/shopService'
import type { ShopSettings, ShopWhoCanOrder } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { LeaveConfirmModal, useLeaveGuard } from './LeaveGuard'
import ShopCategories from './ShopCategories'
import { ErrorBanner, FieldError, ShopPage, SmallSpinner, invalidClass, shopCard } from './shopUi'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'

const radio = 'mt-0.5 h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500'
const checkbox = 'mt-0.5 h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500'

/** One setting: what it is and what it means on the left, the control under it. */
function Setting({ title, help, children }: { title: string; help?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5 border-t border-slate-100 px-5 py-4 first:border-t-0">
      <div>
        <h3 className="text-sm font-medium text-slate-900">{title}</h3>
        {help && <p className="text-xs text-slate-500">{help}</p>}
      </div>
      {children}
    </div>
  )
}

export default function ShopSettingsScreen() {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const ready = !!user.id && can(user, 'shop')
  const canFinance = can(user, 'finance')

  const [settings, setSettings] = useState<ShopSettings | null>(null)
  const [draft, setDraft] = useState<SettingsDraft | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<SettingsField, string>>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!ready) return
    let live = true
    getShopSettings()
      .then((res) => {
        if (!live) return
        setSettings(res.data)
        setDraft(settingsDraftFrom(res.data))
        setLoadError(null)
      })
      .catch((err) => { if (live) setLoadError(errorMessage(err, 'Could not load the shop’s settings')) })
    return () => { live = false }
  }, [ready, tick])

  const dirty = Boolean(settings && draft && settingsDirty(draft, settings))
  const guard = useLeaveGuard(dirty)

  const header = (
    <div>
      <AdminBackLink />
      <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
        <AdjustmentsHorizontalIcon className="h-7 w-7 text-cyan-500" />
        Shop settings
      </h1>
      <p className="mt-1 text-slate-500">How your shop works for families, and how you hear about orders.</p>
    </div>
  )

  if (!settings || !draft) {
    return (
      <ShopPage width="max-w-6xl">
        {header}
        {loadError ? (
          <div className={`${shopCard} p-6`}>
            <p role="alert" className="text-sm text-rose-600">{loadError}</p>
            <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
          </div>
        ) : (
          <div className={shopCard}><SmallSpinner /></div>
        )}
        <ShopCategories ready={ready} />
      </ShopPage>
    )
  }

  const problems = tried ? settingsProblems(draft) : {}
  const errorFor = (f: SettingsField) => problems[f] ?? serverErrors[f] ?? null
  const set = <K extends SettingsField>(field: K, value: SettingsDraft[K]) => {
    setDraft({ ...draft, [field]: value })
    if (serverErrors[field]) setServerErrors((e) => ({ ...e, [field]: undefined }))
    // The two ways to get an order share one message.
    if ((field === 'offerSendHome' || field === 'offerPickup') && serverErrors.offerPickup) setServerErrors((e) => ({ ...e, offerPickup: undefined }))
  }

  const save = async () => {
    setTried(true)
    setGeneralError(null)
    setServerErrors({})
    if (Object.keys(settingsProblems(draft)).length > 0) return
    const patch = settingsPatch(draft, settings)
    if (Object.keys(patch).length === 0) return
    setSaving(true)
    const sent = draft
    try {
      const res = await updateShopSettings(patch)
      setSettings(res.data)
      setDraft((d) => (d === sent ? settingsDraftFrom(res.data) : d))
      setTried(false)
      notify('Shop settings saved', 'success')
    } catch (err) {
      if (!isApiError(err)) {
        setGeneralError('Couldn’t reach SchoolMule, so nothing was saved. Your changes are still here; try again.')
      } else {
        const place = settingsErrorPlace(err.message)
        if (place) setServerErrors({ [place]: err.message })
        else setGeneralError(err.message)
      }
    } finally {
      setSaving(false)
    }
  }

  const defaultName = settings.name ? null : settings.displayName
  const noWayToPay = !settings.canTakeCards && !draft.allowOffline

  return (
    <ShopPage width="max-w-6xl">
      {header}

      {!settings.canTakeCards && (
        <div role="status" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" />
          <div className="space-y-1">
            <p className="font-medium">Your school can’t take card payments yet.</p>
            <p>
              Until Stripe is connected, families can only pay at the office.{' '}
              {canFinance ? (
                <Link href="/finance/payments" className="font-medium text-amber-900 underline">Connect Stripe in Finance → Payments</Link>
              ) : (
                'Someone with Finance can connect Stripe in Finance → Payments.'
              )}
            </p>
            {noWayToPay && <p className="font-medium text-rose-700">With paying at the office turned off as well, nothing can go on sale.</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <form
          onSubmit={(e) => { e.preventDefault(); void save() }}
          className={`${shopCard} overflow-hidden`}
          aria-label="Shop settings"
        >
          <Setting title="Your shop" help="What families see at the top of the shop.">
            <Field label="Name" htmlFor="shop-name" hint={defaultName ? `Leave it empty to use “${defaultName}”.` : 'Leave it empty to use your school’s name, followed by Shop.'}>
              <input
                id="shop-name"
                value={draft.name}
                onChange={(e) => set('name', e.target.value)}
                maxLength={SHOP_NAME_MAX}
                placeholder={defaultName ?? ''}
                aria-invalid={Boolean(errorFor('name'))}
                className={`${inputClass} ${invalidClass(Boolean(errorFor('name')))}`}
              />
              <FieldError message={errorFor('name')} />
            </Field>
            <Field label="A few words for families · optional" htmlFor="shop-intro">
              <textarea
                id="shop-intro"
                rows={3}
                value={draft.intro}
                onChange={(e) => set('intro', e.target.value)}
                maxLength={SHOP_TEXT_MAX}
                placeholder="Uniforms, spirit wear and supplies, ready to pick up at the office or sent home with your child."
                aria-invalid={Boolean(errorFor('intro'))}
                className={`${textareaClass} ${invalidClass(Boolean(errorFor('intro')))}`}
              />
              <FieldError message={errorFor('intro')} />
            </Field>
          </Setting>

          <Setting title="Who can order" help="A product can also be set to signed-in families only.">
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              {(Object.keys(SHOP_WHO_LABELS) as ShopWhoCanOrder[]).map((who) => (
                <label key={who} className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="radio" name="shop-who" checked={draft.whoCanOrder === who} onChange={() => set('whoCanOrder', who)} className={radio} />
                  <span>{SHOP_WHO_LABELS[who]}</span>
                </label>
              ))}
            </div>
          </Setting>

          <Setting title="How families get their order" help="They choose at checkout from what you offer.">
            <div role="group" aria-label="Ways to get an order" className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={draft.offerPickup} onChange={(e) => set('offerPickup', e.target.checked)} className={checkbox} />
                <span>Pickup at the office</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={draft.offerSendHome} onChange={(e) => set('offerSendHome', e.target.checked)} className={checkbox} />
                <span>Sent home with the student</span>
              </label>
            </div>
            <FieldError message={errorFor('offerPickup')} />
            {draft.offerPickup && (
              <Field label="Pickup instructions · optional" htmlFor="shop-pickup">
                <textarea
                  id="shop-pickup"
                  rows={2}
                  value={draft.pickupNote}
                  onChange={(e) => set('pickupNote', e.target.value)}
                  maxLength={SHOP_TEXT_MAX}
                  placeholder="Front office, weekdays 8:30 to 3:30. Bring your order number."
                  aria-invalid={Boolean(errorFor('pickupNote'))}
                  className={`${textareaClass} ${invalidClass(Boolean(errorFor('pickupNote')))}`}
                />
                <FieldError message={errorFor('pickupNote')} />
              </Field>
            )}
          </Setting>

          <Setting title="Paying at the office" help="Cash or cheque, for families who’d rather not pay by card.">
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={draft.allowOffline} onChange={(e) => set('allowOffline', e.target.checked)} className={checkbox} />
              <span>Families can choose to pay at the office</span>
            </label>
            {draft.allowOffline && (
              <div>
                <label htmlFor="shop-hold" className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  Hold an unpaid order for
                  <input
                    id="shop-hold"
                    value={draft.holdDaysText}
                    onChange={(e) => set('holdDaysText', e.target.value)}
                    inputMode="numeric"
                    aria-invalid={Boolean(errorFor('holdDaysText'))}
                    className={`${inputClass} !w-20 text-center tabular-nums ${invalidClass(Boolean(errorFor('holdDaysText')))}`}
                  />
                  days
                </label>
                <p className="mt-1 text-xs text-slate-500">From {HOLD_DAYS_MIN} to {HOLD_DAYS_MAX}. Its items are kept for the family until then.</p>
                <FieldError message={errorFor('holdDaysText')} />
              </div>
            )}
          </Setting>

          <Setting title="Who hears about new orders" help="Everyone with the Shop permission gets an email.">
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-notify" checked={draft.notifyMode === 'each'} onChange={() => set('notifyMode', 'each')} className={radio} />
                <span>An email for every order</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-notify" checked={draft.notifyMode === 'daily'} onChange={() => set('notifyMode', 'daily')} className={radio} />
                <span>One summary a day</span>
              </label>
            </div>
            <Field label="Also tell · optional" htmlFor="shop-emails" hint={`Other addresses, separated by commas. Up to ${MAX_EXTRA_EMAILS}.`}>
              <textarea
                id="shop-emails"
                rows={2}
                value={draft.emailsText}
                onChange={(e) => set('emailsText', e.target.value)}
                placeholder="uniforms@yourschool.ca"
                aria-invalid={Boolean(errorFor('emailsText'))}
                className={`${textareaClass} ${invalidClass(Boolean(errorFor('emailsText')))}`}
              />
              <FieldError message={errorFor('emailsText')} />
            </Field>
          </Setting>

          <Setting
            title="Tax"
            help={
              <>
                For every product with a tax rate. The rates themselves are in{' '}
                {canFinance ? <Link href="/finance/payments" className="font-medium text-cyan-700 hover:underline">Finance → Payments → Settings</Link> : 'Finance → Payments → Settings'}.
              </>
            }
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-tax" checked={draft.taxMode === 'added'} onChange={() => set('taxMode', 'added')} className={radio} />
                <span>Added on top of the price</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-tax" checked={draft.taxMode === 'included'} onChange={() => set('taxMode', 'included')} className={radio} />
                <span>Included in the price</span>
              </label>
            </div>
          </Setting>

          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
            {generalError && <div className="w-full"><ErrorBanner message={generalError} /></div>}
            {tried && Object.keys(problems).length > 0 && <p className="mr-auto text-sm text-rose-600">Fix what’s marked above, then save.</p>}
            {dirty && !(tried && Object.keys(problems).length > 0) && <p className="mr-auto text-sm text-slate-500">Unsaved changes</p>}
            <Button type="submit" loading={saving} disabled={!dirty}>
              {dirty ? 'Save settings' : <><CheckIcon className="h-4 w-4" />Saved</>}
            </Button>
          </div>
        </form>

        <ShopCategories ready={ready} />
      </div>

      <LeaveConfirmModal
        target={guard.target}
        onStay={guard.stay}
        onLeave={guard.leave}
        message="Your changes to the shop’s settings aren’t saved yet. If you leave now, they’re lost."
      />
    </ShopPage>
  )
}
