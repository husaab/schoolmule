'use client'

// Checkout (/<school>/shop/checkout, mockup 3): who is ordering, who it's for
// (a signed-in parent picks a child per item, and can split an item between
// children: "2 polos: 1 for Noor, 1 for Zayd"; a guest names the student
// once), how they get it, how they pay, a note, and the order with Place
// order. The server prices it again: when the cart changed (CART_CHANGED,
// OUT_OF_STOCK) its fresh quote shows here, with the fixes, to confirm. One
// clientKey per attempt, a new one once the cart changes, so a repeated tap
// or a retry never makes a second order. Placed: the cart empties and the
// family goes to their order page (/pay/<token>) to pay or see it. A bundle
// (slice 7) shows its items under it here too, and is one thing to say who
// it's for.
//
// Slice 8: a staff member orders as themselves (their details filled in,
// nothing asks for a student: "Ordering as staff"). "Have a code?" sits with
// the order; the code goes with the order only once the server has applied
// it to this very cart, and a code used up in between comes back as
// CART_CHANGED with the fresh quote, which shows here with the reason.

import React, { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon, BanknotesIcon, CreditCardIcon, HomeIcon, LockClosedIcon, TruckIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { gradeLabel } from '@/lib/paymentRequests'
import {
  NOTE_MAX,
  PHONE_MAX,
  applyFix,
  assignChild,
  assignEveryone,
  cartKeysFor,
  cartSignature,
  checkoutErrorPlace,
  checkoutProblems,
  childSplit,
  fulfilmentChoices,
  holdNote,
  itemsLabel,
  cartCount,
  newCheckoutDraft,
  newClientKey,
  payChoices,
  placeOrderBody,
  placeOrderLabel,
  quoteLineKey,
  quoteProblemCount,
  removeCartLine,
  setChildQuantity,
  setLineQuantity,
  shopHref,
  signInHref,
  sizeKey,
  unassignedSizes,
  type CartItem,
  type CheckoutDraft,
  type CheckoutField,
} from '@/lib/shopCart'
import { childrenFor, gradeFits, gradePhrase, isLimited } from '@/lib/shopLimits'
import { estimateParts, isBundle, partsSummary } from '@/lib/shopBundles'
import { STAFF_CHIP, STAFF_ORDERING, codeToSend, ordersAsStaff } from '@/lib/shopDiscounts'
import { canPayHere, stripePublishableKey } from '@/lib/stripeEmbedded'
import { isApiError } from '@/services/apiClient'
import { placeShopOrder, quoteFromError } from '@/services/shopPublicService'
import type { PublicProduct, PublicShop, PublicShopChild, ShopFulfilment, ShopPayMethod } from '@/services/types/shop'
import { CartLine, lineProps } from './ShopCartView'
import { useShop } from './ShopShell'
import { useCartQuote } from './useCartQuote'
import { CodeBox } from './discountParts'
import { ButtonSpinner, Notice, PhoneActionBar, Placeholder, QuantityStepper, Totals, card, primaryButton, textLink } from './storefrontUi'

const input =
  'block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 shadow-sm transition-colors duration-150 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 sm:text-sm motion-reduce:transition-none'
const bad = '!border-rose-300 !bg-rose-50/50'

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null
  return <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-rose-600">{message}</p>
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={`${card} space-y-4 p-5 sm:p-6`} aria-labelledby={`${id ?? title}-title`}>
      <h2 id={`${id ?? title}-title`} className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</h2>
      {children}
    </section>
  )
}

/** A big radio card: the choice in a line, a little more under it. */
function Choice({ name, checked, onChange, icon: Icon, title, detail, invalid }: {
  name: string
  checked: boolean
  onChange: () => void
  icon: React.ComponentType<{ className?: string }>
  title: string
  detail?: React.ReactNode
  invalid?: boolean
}) {
  return (
    <label
      className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors duration-150 motion-reduce:transition-none ${
        checked ? 'border-cyan-500 bg-cyan-50/60 shadow-[inset_0_0_0_1px_#06b6d4]' : invalid ? 'border-rose-300 bg-white' : 'border-slate-200 bg-white hover:border-cyan-200'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 h-4 w-4 shrink-0 border-slate-300 text-cyan-600 focus:ring-cyan-500" />
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${checked ? 'text-cyan-600' : 'text-slate-400'}`} />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900">{title}</span>
        {detail && <span className="mt-0.5 block text-sm text-slate-500">{detail}</span>}
      </span>
    </label>
  )
}

type Refusal = { message: string; signIn?: boolean; confirm?: boolean } | null

export default function ShopCheckoutView() {
  const { shop } = useShop()
  if (!shop) return <CheckoutSkeleton />
  return <Checkout shop={shop} />
}

function Checkout({ shop }: { shop: PublicShop }) {
  const router = useRouter()
  const { slug, cart, setCart, reload, canShop, code, setCode } = useShop()
  const { quote, confirmed, pending, hadDiscount, error: quoteError, retry, accept } = useCartQuote(slug, cart, shop, code)
  // A staff member's own order: no student asked, "Staff" where a student's name would go.
  const asStaff = ordersAsStaff(shop.viewer)
  const guest = !shop.viewer.signedIn && !asStaff
  const kids = shop.viewer.signedIn ? shop.viewer.children : []
  // Staff collect their own order at the office when the shop offers it.
  const ways = asStaff && fulfilmentChoices(shop).includes('pickup') ? (['pickup'] as ShopFulfilment[]) : fulfilmentChoices(shop)
  const [draft, setDraft] = useState<CheckoutDraft>(() => {
    const fresh = newCheckoutDraft(shop)
    return ways.length === 1 ? { ...fresh, fulfilment: ways[0] } : fresh
  })
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<CheckoutField, string>>>({})
  const [refusal, setRefusal] = useState<Refusal>(null)
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  // One key per attempt at this cart: a repeated tap or a retry returns the first order.
  const attempt = useRef<{ sig: string; key: string } | null>(null)

  const pays = payChoices(shop)
  const payHere = canPayHere(stripePublishableKey(), shop.paying.testMode)
  // With two or more children, each item says who it's for (on the cart's lines, so the quote checks grades and limits).
  const childLines = kids.length > 1 ? unassignedSizes(cart) : []
  const problems = tried ? checkoutProblems(draft, { guest, childLines }) : {}
  const errorFor = (f: CheckoutField) => problems[f] ?? serverErrors[f] ?? null

  const set = <K extends keyof CheckoutDraft>(field: K, value: CheckoutDraft[K]) => {
    setDraft((d) => ({ ...d, [field]: value }))
    if (serverErrors[field as CheckoutField]) setServerErrors((e) => ({ ...e, [field]: undefined }))
  }
  const changeCart = (next: CartItem[]) => {
    setCart(next)
    setRefusal(null)
  }

  if (placed) {
    return (
      <div className={`${card} mx-auto max-w-xl p-10 text-center`} role="status">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent motion-reduce:animate-none" />
        <p className="text-sm text-slate-600">Opening your order…</p>
      </div>
    )
  }

  if (cart.length === 0) {
    return (
      <div className={`${card} mx-auto max-w-xl px-6 py-12 text-center`}>
        <h1 className="font-display text-xl font-bold text-slate-900">Your cart is empty</h1>
        <p className="mt-1 text-sm text-slate-500">Add something from the shop to check out.</p>
        <Link href={shopHref(slug)} className={`${primaryButton} mt-6`}>Browse the shop</Link>
      </div>
    )
  }

  const problemCount = quoteProblemCount(quote)
  const lineKeys = cartKeysFor(cart, quote.lines)
  const canPlace = canShop && !shop.preview && confirmed && quote.canOrder && !placing

  const reveal = () =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[data-checkout] [aria-invalid="true"], [data-checkout] [role="alert"]')
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus({ preventScroll: true })
    })

  const place = async () => {
    if (placing) return
    setTried(true)
    setServerErrors({})
    setRefusal(null)
    if (Object.keys(checkoutProblems(draft, { guest, childLines })).length > 0) {
      reveal()
      return
    }
    if (!canPlace) return
    const sig = cartSignature(cart)
    if (!attempt.current || attempt.current.sig !== sig) attempt.current = { sig, key: newClientKey() }
    const sent = cart
    setPlacing(true)
    try {
      const body = placeOrderBody(draft, sent, {
        clientKey: attempt.current.key,
        guest,
        expectedTotalCents: quote.totalCents,
        ui: payHere ? 'embedded' : 'hosted',
        code: codeToSend(quote, confirmed),
      })
      if (honeypot) body.website = honeypot
      const order = await placeShopOrder(slug, body)
      setPlaced(true)
      setCart([])
      setCode(null)
      if (order.method === 'card' && !payHere && order.payment?.url) {
        // Stripe's page is already open for this order; Stripe brings them back to /pay.
        window.location.assign(order.payment.url)
        return
      }
      router.push(order.method === 'card' ? `${order.payPath}?pay=1` : order.payPath)
    } catch (err) {
      setPlacing(false)
      const fresh = quoteFromError(err)
      if (fresh) {
        // A code kept but not sent (the server had said why) keeps that answer; one sent says now why it can't be used.
        accept(fresh.code == null && code ? { ...fresh, code: quote.code ?? null } : fresh, sent, code)
        setRefusal({ message: err instanceof Error ? err.message : 'Something in your cart changed.', confirm: true })
        reveal()
        return
      }
      if (!isApiError(err)) {
        setRefusal({ message: 'Something went wrong. Please try again.' })
        return
      }
      if (err.code === 'SHOP_CLOSED') {
        setRefusal({ message: err.message })
        reload()
      } else if (err.code === 'PAYMENTS_UNAVAILABLE') {
        setServerErrors({ method: err.message })
        reload()
        reveal()
      } else if (err.code === 'SIGN_IN_AGAIN') {
        setRefusal({ message: err.message, signIn: true })
      } else if (err.status === 400) {
        const where = checkoutErrorPlace(err.message)
        if (where) {
          setServerErrors({ [where]: err.message })
          reveal()
        } else setRefusal({ message: err.message })
      } else {
        setRefusal({ message: err.message })
      }
    }
  }

  const total = quote.totalCents
  const label = refusal?.confirm
    ? draft.method === 'card' && !pending ? `Confirm and pay ${formatCents(total)}` : 'Confirm and place order'
    : placeOrderLabel(draft.method, pending ? null : total)
  // Pressable whenever the order could go: a field still to fill shows where once pressed.
  const button = (
    <button type="button" onClick={() => void place()} disabled={!canPlace} className={`${primaryButton} w-full`}>
      {placing ? <><ButtonSpinner />Placing your order…</> : label}
    </button>
  )
  const why = shop.preview
    ? 'Your shop is closed, so orders can’t be placed yet.'
    : !canShop
      ? 'The shop can’t take orders right now.'
      : problemCount > 0
        ? 'Fix what’s marked in your order first.'
        : null

  return (
    <div data-checkout className="space-y-5 pb-28 lg:pb-0">
      <Link href={shopHref(slug, 'cart')} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-cyan-700 sm:min-h-0">
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />Back to your cart
      </Link>
      <h1 className="font-display text-2xl font-bold text-slate-900">Checkout</h1>

      <form
        onSubmit={(e) => { e.preventDefault(); void place() }}
        className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
        noValidate
      >
        {/* The spam check forms use: hidden from people. */}
        <div className="hidden" aria-hidden="true">
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
        </div>

        <div className="space-y-5">
          <Section title="Your details" id="details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="co-name" className="mb-1.5 block text-sm font-medium text-slate-700">Your name</label>
                <input id="co-name" value={draft.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={120} aria-invalid={Boolean(errorFor('name'))} aria-describedby="co-name-error" className={`${input} ${errorFor('name') ? bad : ''}`} />
                <FieldError id="co-name-error" message={errorFor('name')} />
              </div>
              <div>
                <label htmlFor="co-email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
                <input id="co-email" type="email" inputMode="email" value={draft.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" maxLength={254} aria-invalid={Boolean(errorFor('email'))} aria-describedby="co-email-error" className={`${input} ${errorFor('email') ? bad : ''}`} />
                <FieldError id="co-email-error" message={errorFor('email')} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="co-phone" className="mb-1.5 block text-sm font-medium text-slate-700">Phone <span className="font-normal text-slate-400">· optional</span></label>
                <input id="co-phone" type="tel" inputMode="tel" value={draft.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" maxLength={PHONE_MAX} aria-invalid={Boolean(errorFor('phone'))} aria-describedby="co-phone-error" className={`${input} sm:max-w-xs ${errorFor('phone') ? bad : ''}`} />
                <FieldError id="co-phone-error" message={errorFor('phone')} />
              </div>
            </div>
          </Section>

          <Section title="Who it’s for" id="for">
            {guest ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <div>
                  <label htmlFor="co-student" className="mb-1.5 block text-sm font-medium text-slate-700">Student’s name</label>
                  <input id="co-student" value={draft.studentName} onChange={(e) => set('studentName', e.target.value)} maxLength={120} aria-invalid={Boolean(errorFor('studentName'))} aria-describedby="co-student-error" className={`${input} ${errorFor('studentName') ? bad : ''}`} />
                  <FieldError id="co-student-error" message={errorFor('studentName')} />
                </div>
                <div>
                  <label htmlFor="co-grade" className="mb-1.5 block text-sm font-medium text-slate-700">Grade <span className="font-normal text-slate-400">· optional</span></label>
                  <input id="co-grade" value={draft.studentGrade} onChange={(e) => set('studentGrade', e.target.value)} maxLength={20} placeholder="e.g. 5" aria-invalid={Boolean(errorFor('studentGrade'))} aria-describedby="co-grade-error" className={`${input} ${errorFor('studentGrade') ? bad : ''}`} />
                  <FieldError id="co-grade-error" message={errorFor('studentGrade')} />
                </div>
                <p className="text-sm text-slate-500 sm:col-span-2">
                  Have a SchoolMule account? <Link href={signInHref(shopHref(slug, 'checkout'))} className={textLink}>Sign in</Link> to pick your child instead.
                </p>
              </div>
            ) : asStaff ? (
              <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200">{STAFF_CHIP}</span>
                <span><span className="font-medium text-slate-900">{STAFF_ORDERING}.</span> It’s your own order, so nothing asks for a student.</span>
              </p>
            ) : kids.length === 1 ? (
              <p className="text-sm text-slate-700">Everything is for <span className="font-medium text-slate-900">{kids[0].name}</span>{kids[0].grade ? ` · ${gradeLabel(kids[0].grade)}` : ''}.</p>
            ) : (
              <ChildPerItem shop={shop} cart={cart} kids={kids} onCart={changeCart} errorFor={errorFor} />
            )}
          </Section>

          <Section title="How would you like to get it?" id="get">
            <div className="space-y-2" role="radiogroup" aria-label="How would you like to get it?" aria-invalid={Boolean(errorFor('fulfilment'))}>
              {ways.map((w: ShopFulfilment) => (
                <Choice
                  key={w}
                  name="fulfilment"
                  checked={draft.fulfilment === w}
                  onChange={() => set('fulfilment', w)}
                  icon={w === 'pickup' ? HomeIcon : TruckIcon}
                  title={w === 'pickup' ? 'Pick up at the office' : asStaff ? 'Sent home' : guest ? 'Send it home with the student' : 'Send it home with my child'}
                  detail={w === 'pickup' ? shop.fulfilment.pickupNote : null}
                  invalid={Boolean(errorFor('fulfilment'))}
                />
              ))}
            </div>
            <FieldError id="co-get-error" message={errorFor('fulfilment')} />
          </Section>

          <Section title="How would you like to pay?" id="pay">
            <div className="space-y-2" role="radiogroup" aria-label="How would you like to pay?" aria-invalid={Boolean(errorFor('method'))}>
              {pays.map((m: ShopPayMethod) => (
                <Choice
                  key={m}
                  name="method"
                  checked={draft.method === m}
                  onChange={() => set('method', m)}
                  icon={m === 'card' ? CreditCardIcon : BanknotesIcon}
                  title={m === 'card' ? 'Pay now by card' : 'Pay at the office'}
                  detail={m === 'card' ? `Card, Apple Pay or Google Pay.${shop.paying.testMode ? ' Test mode: no real card is charged.' : ''}` : `Cash or cheque. ${holdNote(shop.paying.holdDays)}`}
                  invalid={Boolean(errorFor('method'))}
                />
              ))}
            </div>
            <FieldError id="co-pay-error" message={errorFor('method')} />
          </Section>

          <Section title="A note for the office" id="note">
            <label htmlFor="co-note" className="sr-only">A note for the office (optional)</label>
            <textarea id="co-note" rows={2} value={draft.note} onChange={(e) => set('note', e.target.value)} maxLength={NOTE_MAX} placeholder="Optional. For example: Noor is away on Friday." aria-invalid={Boolean(errorFor('note'))} aria-describedby="co-note-error" className={`${input} resize-y ${errorFor('note') ? bad : ''}`} />
            <FieldError id="co-note-error" message={errorFor('note')} />
          </Section>
        </div>

        <aside className={`${card} space-y-4 p-5 sm:p-6 lg:sticky lg:top-[calc(var(--page-bar)+1rem)]`} aria-label="Your order">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your order · {itemsLabel(cartCount(cart))}</h2>
            <Link href={shopHref(slug, 'cart')} className={`${textLink} inline-flex min-h-11 items-center text-sm sm:min-h-0`}>Edit cart</Link>
          </div>
          {refusal?.confirm && (
            <Notice tone="warn" role="alert">
              <p className="font-medium">{refusal.message}</p>
            </Notice>
          )}
          <div className="divide-y divide-slate-100">
            {quote.lines.map((line, n) => {
              const key = lineKeys[n] ?? quoteLineKey(line)
              return (
                <CartLine
                  key={key}
                  compact
                  line={line}
                  {...lineProps(line, shop, slug, key)}
                  onQuantity={(q) => changeCart(setLineQuantity(cart, key, q))}
                  onRemove={() => changeCart(removeCartLine(cart, key))}
                  onFix={(fix) => changeCart(applyFix(cart, line, fix, key))}
                  signIn={signInHref(shopHref(slug, 'checkout'))}
                />
              )
            })}
            {quote.lines.length < cart.length && <div className="py-3"><Placeholder className="h-12 w-full" /></div>}
          </div>
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <CodeBox kept={code} result={quote.code} confirmed={confirmed} onApply={(c) => { setCode(c); setRefusal(null) }} onRemove={() => { setCode(null); setRefusal(null) }} disabled={placing} />
            <Totals quote={quote} updating={!confirmed} pending={pending} expectDiscount={hadDiscount} />
          </div>
          {quoteError && (
            <Notice tone="bad" role="alert">
              <p>{quoteError}</p>
              <button type="button" onClick={retry} className="font-medium underline underline-offset-2">Try again</button>
            </Notice>
          )}
          {refusal && !refusal.confirm && (
            <Notice tone="bad" role="alert">
              <p>{refusal.message}</p>
              {refusal.signIn && <Link href={signInHref(shopHref(slug, 'checkout'))} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2 sm:min-h-0">Sign in again</Link>}
            </Notice>
          )}
          <div className="hidden lg:block">{button}</div>
          {why ? (
            <p className="text-center text-xs text-slate-500">{why}</p>
          ) : draft.method === 'card' ? (
            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <LockClosedIcon className="h-3.5 w-3.5" aria-hidden="true" />Card details go straight to Stripe.
            </p>
          ) : null}
        </aside>
      </form>

      <PhoneActionBar>
        <div className="mx-auto max-w-xl space-y-1.5">
          {button}
          {why && <p className="text-center text-xs text-slate-500">{why}</p>}
        </div>
      </PhoneActionBar>
    </div>
  )
}

const chipClass = (on: boolean, invalid: boolean, off = false) =>
  `min-h-11 rounded-xl border px-3.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none sm:min-h-9 ${
    off
      ? 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50 text-slate-400'
      : on
        ? 'border-cyan-600 bg-cyan-50 text-cyan-800 shadow-[inset_0_0_0_1px_#0891b2]'
        : invalid
          ? 'border-rose-300 bg-white text-slate-700'
          : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-300'
  }`

/**
 * A signed-in parent with two or more children: who each item is for. One
 * tap gives a whole item to a child ("Everything for Noor" does every item);
 * "Split between children" gives each child a stepper ("1 for Noor, 1 for
 * Zayd"), taking from what's still to choose first. A product for certain
 * grades offers only the children in them; a limited one has no "Someone else".
 */
function ChildPerItem({ shop, cart, kids, onCart, errorFor }: {
  shop: PublicShop
  cart: CartItem[]
  kids: PublicShopChild[]
  onCart: (next: CartItem[]) => void
  errorFor: (f: CheckoutField) => string | null
}) {
  const [opened, setOpened] = useState<string[]>([])
  const known = new Map<string, { product: PublicProduct; label: string | null; max: number }>()
  for (const p of shop.products) for (const v of p.variants) known.set(v.variantId, { product: p, label: !isBundle(p) && (p.hasSizes || (p.options?.length ?? 0) > 0) ? v.label : null, max: v.maxQuantity })
  // Each size once (a bundle with its choices is one thing to say who it's for).
  const sizes = [...new Set(cart.map(sizeKey))]
  const allFor = (studentId: string) => cart.every((i) => i.studentId === studentId)

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">You’re signed in, so the school knows whose each item is.</p>
      {sizes.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
          <span className="text-sm text-slate-600">Everything for</span>
          {kids.map((k) => (
            <button key={k.studentId} type="button" onClick={() => onCart(assignEveryone(cart, k.studentId))} className={chipClass(allFor(k.studentId), false)}>
              {k.name}
            </button>
          ))}
        </div>
      )}
      <ul className="space-y-5">
        {sizes.map((size) => {
          const lines = cart.filter((i) => sizeKey(i) === size)
          const info = lines[0] ? known.get(lines[0].variantId) : undefined
          const product = info?.product ?? null
          const title = info ? (info.label ? `${info.product.name} · ${info.label}` : info.product.name) : 'This item'
          // A bundle says what's in it as chosen.
          const inIt = product && isBundle(product) && lines[0] ? partsSummary(estimateParts(product.items ?? [], lines[0].choices, 1)) : null
          const split = childSplit(cart, size)
          const fits = childrenFor(kids, product?.grades)
          const limited = product ? isLimited(product) : false
          const splitting = opened.includes(size) || lines.length > 1
          const max = info?.max ?? 99
          const room = Math.max(0, max - split.total)
          const error = errorFor(`child:${size}`)
          const only = lines.length === 1 ? lines[0] : null
          return (
            <li key={size} className="space-y-2">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 font-medium text-slate-900">
                  {title}
                  {inIt && <span className="block text-xs font-normal text-slate-500">{inIt}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-slate-500">{split.total}</span>
              </p>
              {product?.grades && product.grades.length > 0 && <p className="-mt-1 text-xs text-slate-500">For {gradePhrase(product.grades)}.</p>}
              {!splitting ? (
                <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={`Who is ${title} for?`} aria-invalid={Boolean(error)}>
                  {kids.map((k) => {
                    const ok = gradeFits(product?.grades, k.grade)
                    return (
                      <button
                        key={k.studentId}
                        type="button"
                        role="radio"
                        aria-checked={only?.studentId === k.studentId}
                        disabled={!ok}
                        title={ok ? undefined : 'Not in a grade this is for'}
                        onClick={() => onCart(assignChild(cart, size, k.studentId))}
                        className={chipClass(only?.studentId === k.studentId, Boolean(error), !ok)}
                      >
                        {k.name}{k.grade ? <span className="font-normal text-slate-500"> · {gradeLabel(k.grade)}</span> : null}
                      </button>
                    )
                  })}
                  {!limited && (
                    <button type="button" role="radio" aria-checked={only?.studentId === null} onClick={() => onCart(assignChild(cart, size, null))} className={chipClass(only?.studentId === null, Boolean(error))}>
                      Someone else
                    </button>
                  )}
                  {fits.length > 1 && (
                    <button type="button" onClick={() => setOpened((o) => [...o, size])} className={`${textLink} min-h-11 px-1 text-sm sm:min-h-9`}>
                      Split between children
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-slate-200 p-3" role="group" aria-label={`${title}, split between children`}>
                  {fits.map((k) => {
                    const mine = split.byChild[k.studentId] ?? 0
                    return (
                      <div key={k.studentId} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-sm text-slate-800">{k.name}{k.grade ? <span className="text-slate-500"> · {gradeLabel(k.grade)}</span> : null}</span>
                        <QuantityStepper
                          compact
                          // The last one comes out with Remove in the order, not here.
                          min={mine > 0 && mine === split.total ? 1 : 0}
                          value={mine}
                          max={mine + split.unassigned + room}
                          name={`${title} for ${k.name}`}
                          onChange={(n) => onCart(setChildQuantity(cart, size, k.studentId, n, max))}
                        />
                      </div>
                    )
                  })}
                  {!limited && split.unassigned === 0 && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-slate-800">Someone else</span>
                      <QuantityStepper compact min={split.someoneElse > 0 && split.someoneElse === split.total ? 1 : 0} value={split.someoneElse} max={split.someoneElse + room} name={`${title} for someone else`} onChange={(n) => onCart(setChildQuantity(cart, size, null, n, max))} />
                    </div>
                  )}
                  {split.unassigned > 0 && (
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-amber-800">
                      {split.unassigned} still to choose. Tap + beside who {split.unassigned === 1 ? 'it’s' : 'they’re'} for.
                      {!limited && (
                        <button type="button" onClick={() => onCart(setChildQuantity(cart, size, null, split.unassigned, max))} className={`${textLink} min-h-11 sm:min-h-0`}>
                          {split.unassigned === 1 ? 'It’s for someone else' : 'They’re for someone else'}
                        </button>
                      )}
                    </p>
                  )}
                  <p className="text-xs text-slate-500">{split.total} in all{room === 0 && split.total > 0 ? ', the most you can order' : ''}.</p>
                </div>
              )}
              <FieldError id={`co-child-${size}`} message={error} />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading checkout">
      <Placeholder className="h-5 w-36" />
      <Placeholder className="h-8 w-40" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${card} space-y-3 p-6`}><Placeholder className="h-3 w-28" /><Placeholder className="h-11 w-full rounded-xl" /><Placeholder className="h-11 w-2/3 rounded-xl" /></div>
          ))}
        </div>
        <div className={`${card} space-y-3 p-6`}><Placeholder className="h-3 w-24" /><Placeholder className="h-12 w-full" /><Placeholder className="h-12 w-full" /><Placeholder className="h-11 w-full rounded-xl" /></div>
      </div>
    </div>
  )
}
