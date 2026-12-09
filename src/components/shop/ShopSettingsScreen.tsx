'use client'

// Shop → Settings: the shop's name and intro, who can order, how families
// get their order (and pickup instructions), paying at the office and how
// long an unpaid order is held, who is told about new orders, and whether
// tax is added or included; beside them, the categories. The settings save
// with one Save button (leaving with changes asks first); categories save as
// they change. At the top: the Open / Closed switch, which saves the moment
// it's flipped (and says why when the shop can't open yet), and the shop's
// link with Copy link and View shop, and its QR code with Download and Print
// poster. What families see while it's closed is with the shop's name and
// intro. Under the switch, the banner (slice 5), which saves as it changes;
// under "Who hears about new orders", the low-stock email and its mark.
// Slice 8: the sibling price, a tick and a percent, with the sentence
// families will see.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { AdjustmentsHorizontalIcon, BuildingStorefrontIcon, CheckIcon, ExclamationTriangleIcon, XCircleIcon } from '@heroicons/react/24/outline'
import { Button, Field, inputClass, textareaClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import {
  DEFAULT_CLOSED_MESSAGE,
  HOLD_DAYS_MAX,
  HOLD_DAYS_MIN,
  LOW_STOCK_AT_MAX,
  LOW_STOCK_MAX,
  MAX_EXTRA_EMAILS,
  NO_WAY_TO_PAY,
  OPEN_PROBLEMS,
  SHOP_NAME_MAX,
  SHOP_TEXT_MAX,
  SHOP_WHO_LABELS,
  SIBLING_MAX,
  SIBLING_MIN,
  cantOpenProblems,
  draftSiblingPercent,
  openProblems,
  settingsDirty,
  settingsDraftFrom,
  settingsErrorPlace,
  settingsPatch,
  settingsProblems,
  type SettingsDraft,
  type SettingsField,
} from '@/lib/shop'
import { siblingLine } from '@/lib/shopDiscounts'
import { isApiError } from '@/services/apiClient'
import { getShopSettings, updateShopSettings } from '@/services/shopService'
import type { ShopSettings, ShopWhoCanOrder } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { LeaveConfirmModal, useLeaveGuard } from './LeaveGuard'
import ShopCategories from './ShopCategories'
import { ErrorBanner, FieldError, ShopPage, SmallSpinner, invalidClass, shopCard } from './shopUi'
import { LinkField } from './CopyLink'
import { ShopQrCard } from './ShopQr'
import ShopBannerCard from './ShopBanner'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'

/** Open or closed, saved the moment it's flipped; why it can't open; and the shop's link. */
function OpenCard({
  settings,
  canFinance,
  busy,
  refused,
  onToggle,
}: {
  settings: ShopSettings
  canFinance: boolean
  busy: boolean
  /** The server's reasons, after it refused to open the shop. */
  refused: string[] | null
  onToggle: (open: boolean) => void
}) {
  const open = settings.isOpen
  const problems = refused ?? (open ? [] : openProblems(settings))
  return (
    <section className={`${shopCard} overflow-hidden`} aria-labelledby="shop-open-title">
      <div className="flex items-start gap-4 p-5">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${open ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`} aria-hidden="true">
          <BuildingStorefrontIcon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="shop-open-title" className="text-base font-semibold text-slate-900">{open ? 'Your shop is open' : 'Your shop is closed'}</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {open ? 'Families can see your products and order.' : 'Families who open the link see your closed message instead of the products. Staff can still look.'}
          </p>
        </div>
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5">
          <span className={`text-sm font-medium ${open ? 'text-emerald-700' : 'text-slate-600'}`}>{open ? 'Open' : 'Closed'}</span>
          <button
            type="button"
            role="switch"
            aria-checked={open}
            aria-label="Shop open"
            disabled={busy}
            onClick={() => onToggle(!open)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none ${open ? 'bg-emerald-500' : 'bg-slate-300'}`}
          >
            <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${open ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </label>
      </div>

      {problems.length > 0 && (
        <div role={refused ? 'alert' : undefined} className="border-t border-amber-100 bg-amber-50/70 px-5 py-3.5">
          <p className="text-sm font-medium text-amber-900">Before it can open:</p>
          <ul className="mt-1.5 space-y-1.5">
            {problems.map((p) => (
              <li key={p} className="flex items-start gap-2 text-sm text-amber-900">
                <XCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  {p}{' '}
                  {p === OPEN_PROBLEMS.products && <Link href="/admin-panel/shop/products" className="font-medium underline underline-offset-2">Go to Products</Link>}
                  {p === OPEN_PROBLEMS.payment && canFinance && <Link href="/finance/payments" className="font-medium underline underline-offset-2">Connect Stripe</Link>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {settings.shopPath && (
        <div className="border-t border-slate-100 px-5 py-4">
          <h3 className="mb-2 text-sm font-medium text-slate-900">Shop link</h3>
          <LinkField path={settings.shopPath} />
          <p className="mt-1.5 text-xs text-slate-500">
            {open ? 'Share it in an announcement, an email or on a poster.' : 'You can share it now; families see your closed message until you open the shop.'}
          </p>
          <ShopQrCard shopName={settings.displayName} />
        </div>
      )}
    </section>
  )
}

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
  const [switching, setSwitching] = useState(false)
  const [openRefused, setOpenRefused] = useState<string[] | null>(null)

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
      setOpenRefused(null)
      notify('Shop settings saved', 'success')
    } catch (err) {
      if (!isApiError(err)) {
        setGeneralError('Couldn’t reach SchoolMule, so nothing was saved. Your changes are still here; try again.')
      } else {
        const place = settingsErrorPlace(err.message, err.code)
        if (place) setServerErrors({ [place]: err.message })
        else setGeneralError(err.message)
      }
    } finally {
      setSaving(false)
    }
  }

  // The switch saves on its own, leaving any other edits as they are.
  const toggleOpen = async (open: boolean) => {
    setSwitching(true)
    setOpenRefused(null)
    try {
      const res = await updateShopSettings({ isOpen: open })
      setSettings(res.data)
      notify(open ? 'Your shop is open' : 'Your shop is closed. Families see your closed message.', 'success')
    } catch (err) {
      if (isApiError(err) && err.code === 'CANT_OPEN') setOpenRefused(cantOpenProblems(err))
      else notify(isApiError(err) ? err.message : 'Couldn’t reach SchoolMule. Try again.', 'error')
    } finally {
      setSwitching(false)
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

      <OpenCard settings={settings} canFinance={canFinance} busy={switching} refused={openRefused} onToggle={(open) => void toggleOpen(open)} />

      <ShopBannerCard settings={settings} onSettings={setSettings} />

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
            <Field label="While the shop is closed · optional" htmlFor="shop-closed" hint={`Families see this instead of the products. Left empty, they see “${DEFAULT_CLOSED_MESSAGE}”`}>
              <textarea
                id="shop-closed"
                rows={2}
                value={draft.closedMessage}
                onChange={(e) => set('closedMessage', e.target.value)}
                maxLength={SHOP_TEXT_MAX}
                placeholder="Uniform orders open again in August. For anything urgent, call the office."
                aria-invalid={Boolean(errorFor('closedMessage'))}
                className={`${textareaClass} ${invalidClass(Boolean(errorFor('closedMessage')))}`}
              />
              <FieldError message={errorFor('closedMessage')} />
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
              <input type="checkbox" checked={draft.allowOffline} onChange={(e) => set('allowOffline', e.target.checked)} aria-invalid={Boolean(errorFor('allowOffline'))} className={checkbox} />
              <span>Families can choose to pay at the office</span>
            </label>
            {errorFor('allowOffline') ? (
              <FieldError message={errorFor('allowOffline')} />
            ) : settings.isOpen && !settings.canTakeCards && !draft.allowOffline ? (
              <p className="text-xs font-medium text-amber-700">{NO_WAY_TO_PAY}</p>
            ) : null}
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

          <Setting
            title="Sibling price"
            help="Off the items for a family’s second child onward, when they order for their children together. The child whose items come to the most pays full price."
          >
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={draft.siblingOn} onChange={(e) => set('siblingOn', e.target.checked)} className={checkbox} />
              <span>Give families a sibling price</span>
            </label>
            {draft.siblingOn && (
              <div className="space-y-2 pl-6">
                <label htmlFor="shop-sibling" className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  <input
                    id="shop-sibling"
                    value={draft.siblingPercentText}
                    onChange={(e) => set('siblingPercentText', e.target.value)}
                    inputMode="numeric"
                    aria-invalid={Boolean(errorFor('siblingPercentText'))}
                    aria-describedby="shop-sibling-help"
                    className={`${inputClass} !w-20 text-center tabular-nums ${invalidClass(Boolean(errorFor('siblingPercentText')))}`}
                  />
                  % off
                </label>
                <FieldError message={errorFor('siblingPercentText')} />
                <div id="shop-sibling-help" className="space-y-1">
                  {siblingLine(draftSiblingPercent(draft)) && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      Families with more than one child see: <span className="font-medium">“{siblingLine(draftSiblingPercent(draft))}”</span>
                    </p>
                  )}
                  <p className="text-xs text-slate-500">From {SIBLING_MIN} to {SIBLING_MAX}. Products marked “No discounts on this” are left out.</p>
                </div>
              </div>
            )}
          </Setting>

          <Setting
            title="Who hears about new orders"
            help={draft.notifyMode === 'daily'
              ? 'Everyone with the Shop permission gets one email at 4 p.m. on days with new orders, each order linked.'
              : 'Everyone with the Shop permission gets an email for each order, with a button to open it.'}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-notify" checked={draft.notifyMode === 'each'} onChange={() => set('notifyMode', 'each')} className={radio} />
                <span>An email for every order</span>
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="shop-notify" checked={draft.notifyMode === 'daily'} onChange={() => set('notifyMode', 'daily')} className={radio} />
                <span>One summary a day, at 4 p.m.</span>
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
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={draft.lowStockAlerts} onChange={(e) => set('lowStockAlerts', e.target.checked)} className={checkbox} />
                <span>Email us when a size is running low</span>
              </label>
              <label htmlFor="shop-low-at" className={`flex flex-wrap items-center gap-2 pl-6 text-sm ${draft.lowStockAlerts ? 'text-slate-700' : 'text-slate-500'}`}>
                when it has
                <input
                  id="shop-low-at"
                  value={draft.lowStockAtText}
                  onChange={(e) => set('lowStockAtText', e.target.value)}
                  inputMode="numeric"
                  aria-invalid={Boolean(errorFor('lowStockAtText'))}
                  className={`${inputClass} !w-16 text-center tabular-nums ${invalidClass(Boolean(errorFor('lowStockAtText')))}`}
                />
                or fewer left
              </label>
              <div className="pl-6">
                <FieldError message={errorFor('lowStockAtText')} />
                <p className="text-xs text-slate-500">
                  {draft.lowStockAlerts
                    ? 'One email when an order takes a size that low, to the same people. '
                    : 'No email. '}
                  Products and Stock call a size low at this number (1 to {LOW_STOCK_AT_MAX}). Families still see “Only 2 left” from {LOW_STOCK_MAX}.
                </p>
              </div>
            </div>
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
