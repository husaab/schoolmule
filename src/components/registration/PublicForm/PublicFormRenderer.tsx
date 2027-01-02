'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import DOMPurify from 'dompurify';
import Link from 'next/link';
import Image from 'next/image';
import type { FormField as FormFieldType, Guardian, PublicAnswer, PublicFormChildren, PublicFormData, PublicSeats } from '@/services/types/registration';
import { getPublicFormChildren, PublicFormError, submitPublicForm } from '@/services/registrationPublicService';
import { isForNewStudents } from '@/lib/acceptForm';
import { formatCents } from '@/lib/paymentField';
import { showDay } from '@/lib/calendarDay';
import { priceFamily } from '@/lib/paymentTax';
import { aboutSeats, childTitle, guardiansGiven, guardiansProblem, nameQuestion, optionNote, sectionsOf, slotOf, waitNote, whoWaits, type SeatAnswer } from '@/lib/familyForm';
import type { ChargeTax } from '@/services/types/payments';
import { uploadedFiles, uploadsProblem } from '@/lib/formFiles';
import { EMPTY_SIGNATURE, signatureAnswer, signatureProblem, type SignatureDraft } from '@/lib/formSignature';
import { useFormUploads } from '@/hooks/useFormUploads';
import FormField, { QuestionCard, TickBoxes } from './FormField';
import FileUploadField from './FileUploadField';
import SignatureField from './SignatureField';
import PaymentFieldInput from './PaymentFieldInput';
import SuccessMessage from './SuccessMessage';
import ChildPicker from './ChildPicker';
import GuardiansField from './GuardiansField';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import EmbeddedStripePayment from '@/components/payments/EmbeddedStripePayment';
import { canPayHere, stripePublishableKey } from '@/lib/stripeEmbedded';

/** One child on the form. `key` is the page's own and never reused. */
interface Child { key: string; studentId: string | null; picked: string[] }
const newChild = (n: number): Child => ({ key: `c${n}`, studentId: null, picked: [] });

interface Props {
  form: PublicFormData;
  /** Reads the form again, when the school changed it while it was open. */
  onReload?: () => Promise<void>;
}

export default function PublicFormRenderer({ form, onReload }: Props) {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The children on the form. A form without questions for each child has one, unnamed.
  const several = form.children ?? null;
  // A form for children who may be new: nobody is picked for the parent there.
  const mayBeNew = isForNewStudents(form.fields);
  const [family, setFamily] = useState<Child[]>([newChild(1)]);
  const made = useRef(1);
  const change = (key: string, update: Partial<Child>) => setFamily((all) => all.map((c) => (c.key === key ? { ...c, ...update } : c)));
  const sections = sectionsOf(form.fields);
  const { register, unregister, handleSubmit, watch, getValues, setValue, formState: { errors } } = useForm<Record<string, string>>();

  /** Every question on the page with whose it is: a child's questions are there once for each child. */
  const ownerOf = (field: FormFieldType, child: Child) => (several && field.perChild && field.fieldType !== 'payment' ? child.key : null);
  const questions = [
    ...sections.before.map((field) => ({ field, slot: field.fieldId })),
    ...family.flatMap((child) => sections.each.map((field) => ({ field, slot: slotOf(ownerOf(field, child), field.fieldId) }))),
    ...sections.after.map((field) => ({ field, slot: field.fieldId })),
  ];
  const nameField = nameQuestion(form.fields);
  const nameOf = (child: Child, i: number) => childTitle(nameField ? watch(slotOf(ownerOf(nameField, child), nameField.fieldId)) : '', i + 1);

  // Seats: who has a place and who would wait. The server has the last word.
  const [seatsNow, setSeatsNow] = useState<PublicSeats | null>(null);
  const seats = seatsNow ?? form.seats ?? null;
  const [seatsSaid, setSeatsSaid] = useState<SeatAnswer | null>(null);
  const seatField = seats?.fieldId ? form.fields.find((f) => f.fieldId === seats.fieldId) ?? null : null;
  const optionOf = (child: Child) => (seatField ? watch(slotOf(ownerOf(seatField, child), seatField.fieldId)) ?? '' : '');
  const placesAsked = family.map((child) => ({ key: child.key, option: optionOf(child) }));
  const waits = whoWaits(seats, placesAsked, seatsSaid);
  const allWait = seats?.whenFull === 'waitlist' && waits.every(Boolean);

  // The payment field, if the form has one: optional items ticked, and how the family will pay.
  const paymentField = form.fields.find((f) => f.fieldType === 'payment' && f.payment) ?? null;
  const online = Boolean(form.payments?.online);
  const perChildPayment = Boolean(several && paymentField?.perChild);
  const [picked, setPicked] = useState<string[]>([]);
  const [method, setMethod] = useState<'card' | 'offline'>(online || !paymentField?.payment?.allowOffline ? 'card' : 'offline');
  const paying = family.filter((_, i) => !waits[i]);
  // What the family pays, with any added tax (the server prices it again).
  const price = paymentField ? priceFamily(paymentField.payment, { children: paying.map((c) => ({ itemIds: c.picked })), perChild: perChildPayment, itemIds: picked }) : null;
  const total = price?.family.totalCents ?? 0;
  const cantPay = total > 0 && !online && !paymentField?.payment?.allowOffline;
  // Set when the family chose the office, for the confirmation.
  const [owedAtOffice, setOwedAtOffice] = useState<{ totalCents: number; payPath: string; taxes?: ChargeTax[] } | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  // Paying inside this page (Stripe's embedded form) after the form is sent.
  const payHere = online && canPayHere(stripePublishableKey(), form.payments?.testMode);
  const [toPay, setToPay] = useState<{ token: string; totalCents: number; payPath: string } | null>(null);
  // Who it was sent for, said afterwards.
  const [sent, setSent] = useState<{ name: string; waiting: boolean }[]>([]);
  // A signed-in parent's children at this school.
  const [kids, setKids] = useState<PublicFormChildren['children']>([]);

  // Tick boxes, files, guardians and signatures keep their own answers beside the text ones, by their place on the page.
  const [ticks, setTicks] = useState<Record<string, string[]>>({});
  const [guardians, setGuardians] = useState<Record<string, Guardian[]>>({});
  const [signatures, setSignatures] = useState<Record<string, SignatureDraft>>({});
  const uploads = useFormUploads(form.schoolSlug, form.slug, form.uploads);
  // Shown once the family has pressed Submit, then kept up to date.
  const [checked, setChecked] = useState(false);
  const filesOf = (slot: string) => uploads.items.filter((i) => i.slot === slot);
  const problemWith = (field: FormFieldType, slot: string): string | null => {
    if (field.fieldType === 'file') return uploadsProblem(field, filesOf(slot));
    if (field.fieldType === 'guardians') return guardiansProblem(guardians[slot] ?? [], field.isRequired);
    if (field.fieldType === 'signature') return signatureProblem(signatures[slot] ?? EMPTY_SIGNATURE, field.isRequired);
    if (field.fieldType === 'checkbox' && field.isRequired && !ticks[slot]?.length) {
      return field.options?.length ? 'Tick at least one' : 'Tick this box to continue';
    }
    return null;
  };
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  /** Shows what is wrong and goes to the first of it. True when nothing is. */
  const checkOwnAnswers = (alsoInvalid: string[] = []): boolean => {
    setChecked(true);
    const first = questions.find(({ field, slot }) => alsoInvalid.includes(slot) || problemWith(field, slot));
    if (first && problemWith(first.field, first.slot)) goTo(`question-${first.slot}`);
    return !questions.some(({ field, slot }) => problemWith(field, slot));
  };

  const addChild = () => {
    made.current += 1;
    const child = newChild(made.current);
    setFamily((all) => [...all, child]);
    setTimeout(() => goTo(`child-${child.key}`), 50);
  };
  const removeChild = (child: Child) => {
    for (const field of sections.each) {
      const slot = slotOf(child.key, field.fieldId);
      unregister(slot);
      filesOf(slot).forEach(uploads.remove);
    }
    setFamily((all) => all.filter((c) => c.key !== child.key));
  };

  useEffect(() => {
    let live = true;
    getPublicFormChildren(form.schoolSlug, form.slug).then((r) => {
      if (!live || !r.signedIn) return;
      setKids(r.children);
      if (r.children.length === 1 && !mayBeNew) setFamily((all) => all.map((c, i) => (i === 0 ? { ...c, studentId: r.children[0].studentId } : c)));
    });
    return () => { live = false; };
  }, [form.schoolSlug, form.slug, mayBeNew]);

  /** Which of their own children it is. Their name is typed for them, unless they typed another. */
  const pickKid = (child: Child, studentId: string | null) => {
    change(child.key, { studentId });
    if (!nameField?.perChild) return;
    const slot = slotOf(child.key, nameField.fieldId);
    const typed = (getValues(slot) ?? '').trim();
    if (typed && !kids.some((k) => k.name === typed)) return;
    setValue(slot, kids.find((k) => k.studentId === studentId)?.name ?? '', { shouldValidate: checked });
  };

  // Check if user is logged in (has auth token)
  const isLoggedIn = typeof window !== 'undefined' && !!localStorage.getItem('auth_token');

  if (submitted) {
    return <SuccessMessage schoolName={form.schoolName} payAtOffice={owedAtOffice} sent={sent} />;
  }

  if (toPay) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-cyan-500 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium text-emerald-700">Your form was received.</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Pay {formatCents(toPay.totalCents)}</h1>
          <p className="mb-5 text-sm text-slate-500">{form.title} · {form.schoolName}</p>
          {sent.some((c) => c.waiting) && (
            <p className="-mt-3 mb-5 text-sm text-slate-600">On the waitlist, with nothing to pay: {sent.filter((c) => c.waiting).map((c) => c.name).join(', ')}.</p>
          )}
          <EmbeddedStripePayment
            token={toPay.token}
            onPaid={() => window.location.assign(toPay.payPath)}
            onUnavailable={() => window.location.assign(toPay.payPath)}
          />
        </div>
      </div>
    );
  }

  const onSubmit = async (data: Record<string, string>) => {
    if (cantPay) {
      setError(`This school can’t take payments online right now. Please contact ${form.schoolName}.`);
      return;
    }
    setError(null);
    if (!checkOwnAnswers()) return;
    setSubmitting(true);
    try {
      const answerAt = (field: FormFieldType, slot: string): PublicAnswer => {
        if (field.fieldType === 'checkbox') return field.options?.length ? ticks[slot] ?? [] : ticks[slot]?.length ? 'Yes' : 'No';
        if (field.fieldType === 'file') return uploadedFiles(filesOf(slot));
        if (field.fieldType === 'guardians') return guardiansGiven(guardians[slot] ?? []);
        if (field.fieldType === 'signature') return signatureAnswer(signatures[slot] ?? EMPTY_SIGNATURE) ?? '';
        return data[slot] ?? '';
      };
      const answersTo = (fields: FormFieldType[], child: Child) =>
        Object.fromEntries(fields.filter((f) => f.fieldType !== 'payment').map((f) => [f.fieldId, answerAt(f, slotOf(ownerOf(f, child), f.fieldId))]));
      const children = family.map((child, i) => ({
        answers: answersTo(sections.each, child), studentId: child.studentId, itemIds: child.picked, waitlist: waits[i],
      }));
      const names = family.map((child, i) => nameOf(child, i));
      const paysCard = total > 0 && method === 'card';
      const choice = paymentField
        ? { itemIds: picked, method: total > 0 ? method : 'card' as const, ...(paysCard && payHere ? { ui: 'embedded' as const } : {}) }
        : null;
      const res = await submitPublicForm(
        form.schoolSlug, form.slug, answersTo([...sections.before, ...sections.after], family[0]),
        {}, choice, children, form.wordingVersion,
      );
      const results = names.map((name, i) => ({ name, waiting: res.data?.children?.[i]?.waiting ?? waits[i] }));
      if (several || results.some((r) => r.waiting)) setSent(results);
      const payment = res.data?.payment;
      if (payment && payment.method === 'card' && payHere) {
        // Stripe's form right here; if it can't load, the family's own link offers Stripe's page.
        setToPay({ token: payment.token, totalCents: payment.totalCents, payPath: payment.payPath });
        return;
      }
      if (payment && payment.method === 'card') {
        // On to Stripe's page; if Stripe couldn't open one, the family's own link offers it again.
        setRedirecting(true);
        window.location.assign(payment.checkoutUrl || payment.payPath);
        return;
      }
      if (payment && payment.method === 'offline') {
        // The tax rows are this page's own sums; shown only when they come to the server's total.
        const taxes = price && price.family.totalCents === payment.totalCents ? price.family.taxes : [];
        setOwedAtOffice({ totalCents: payment.totalCents, payPath: payment.payPath, taxes });
      }
      setSubmitted(true);
    } catch (err) {
      if (err instanceof PublicFormError && err.code === 'ALREADY_SENT') {
        // The first try got through; only its answer was lost.
        if (err.data.payPath) window.location.assign(err.data.payPath);
        else setSubmitted(true);
        return;
      }
      if (err instanceof PublicFormError && err.data.seats !== undefined) {
        // Places went, or came free, while the form was open: show who has one now.
        setSeatsNow(err.data.seats);
        const now = err.data.waits ?? [];
        setSeatsSaid({ about: aboutSeats(placesAsked), waits: now });
        const first = family[now.indexOf(true)];
        if (first && several) goTo(`child-${first.key}`);
      }
      if (err instanceof PublicFormError && err.code === 'FILES_GONE') uploads.markGone(err.data.fileIds ?? []);
      if (err instanceof PublicFormError && err.code === 'FORM_CHANGED') {
        // New words need a new signature; every other answer stays.
        setSignatures({});
        setSeatsNow(null);
        await onReload?.().catch(() => {});
      }
      setError(err instanceof Error ? err.message : 'Failed to submit. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const sanitizedDescription = form.description
    ? DOMPurify.sanitize(
        form.description
          .replace(/&nbsp;/g, ' ')
          .replace(/\s*style="[^"]*"/g, '')
      )
    : null;

  const waitingNote = (child: Child, i: number) => (waits[i] && seats?.whenFull === 'waitlist' ? (
    <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {waitNote(seats, { name: several ? nameOf(child, i) : 'Your child', option: optionOf(child), paid: Boolean(paymentField) })}
    </p>
  ) : null);

  /** One question in its place on the page. */
  const question = (field: FormFieldType, slot: string) => {
    const index = sections.numbers[field.fieldId] - 1;
    if (field.fieldType === 'payment') {
      return price && (
        <PaymentFieldInput
          key={slot}
          field={field}
          index={index}
          payers={perChildPayment
            ? family.flatMap((c, i) => (waits[i] ? [] : [{ key: c.key, name: family.length > 1 ? nameOf(c, i) : null, picked: c.picked }]))
            : paying.length > 0 ? [{ key: 'family', name: null, picked }] : []}
          onPick={(key, ids) => (key === 'family' ? setPicked(ids) : change(key, { picked: ids }))}
          price={price}
          nothingToPay={paying.length === 0 ? 'There is nothing to pay while on the waitlist.' : null}
          method={method}
          onMethod={setMethod}
          online={online}
          schoolName={form.schoolName}
        />
      );
    }
    if (field.fieldType === 'file' || field.fieldType === 'checkbox' || field.fieldType === 'signature' || field.fieldType === 'guardians') {
      return (
        <QuestionCard key={slot} field={field} slot={slot} index={index} error={checked ? problemWith(field, slot) : null}>
          {field.fieldType === 'checkbox' && (
            <TickBoxes field={field} value={ticks[slot] ?? []} onChange={(value) => setTicks((all) => ({ ...all, [slot]: value }))} />
          )}
          {field.fieldType === 'guardians' && (
            <GuardiansField value={guardians[slot] ?? []} onChange={(rows) => setGuardians((all) => ({ ...all, [slot]: rows }))} idBase={`guardian-${slot}`} />
          )}
          {field.fieldType === 'file' && form.uploads && (
            <FileUploadField
              rules={form.uploads}
              items={filesOf(slot)}
              labelledBy={`label-${slot}`}
              onAdd={(files) => uploads.add(field.fieldId, files, slot)}
              onRetry={uploads.retry}
              onRemove={uploads.remove}
            />
          )}
          {field.fieldType === 'signature' && (
            <SignatureField
              value={signatures[slot] ?? EMPTY_SIGNATURE}
              onChange={(update) => setSignatures((all) => ({ ...all, [slot]: update(all[slot] ?? EMPTY_SIGNATURE) }))}
              labelledBy={`label-${slot}`}
              inputId={`signer-${slot}`}
            />
          )}
        </QuestionCard>
      );
    }
    return (
      <FormField
        key={slot}
        field={field}
        slot={slot}
        register={register}
        errors={errors}
        index={index}
        noteFor={(option) => optionNote(seats, field.fieldId, option)}
        closed={seats?.whenFull === 'close'}
      />
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Top Nav */}
      <nav className="flex items-center justify-between mb-6">
        <Link href="/">
          <Image
            src="/logo/trimmedlogo.png"
            alt="SchoolMule"
            width={200}
            height={60}
            className="h-16 w-auto"
          />
        </Link>
        {isLoggedIn && (
          <Link
            href="/dashboard"
            className="text-sm font-medium text-cyan-600 hover:text-cyan-700 transition-colors"
          >
            Dashboard &rarr;
          </Link>
        )}
      </nav>

      {/* Banner Image */}
      {form.bannerImageUrl && (
        <div className="rounded-t-2xl overflow-hidden mb-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={form.bannerImageUrl}
            alt={`${form.title} banner`}
            className="w-full h-48 sm:h-56 object-cover"
          />
        </div>
      )}

      {/* Title & Description Card */}
      <div className={`bg-white border border-slate-200 p-6 sm:p-8 shadow-sm ${
        form.bannerImageUrl ? 'rounded-b-2xl border-t-4 border-t-cyan-500' : 'rounded-2xl border-t-4 border-t-cyan-500'
      }`}>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
          {form.title}
        </h1>
        <p className="text-sm text-slate-500 mb-4">{form.schoolName}</p>

        {sanitizedDescription && (
          <div
            className="prose prose-slate max-w-none text-slate-700 [&_p]:my-4 [&_p:empty]:my-0 [&_p:has(br:only-child)]:h-5 [&_p:has(br:only-child)]:my-0"
            dangerouslySetInnerHTML={{ __html: sanitizedDescription }}
          />
        )}

        {seats?.allFull && seats.whenFull === 'waitlist' && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">This form is full. You can still send it to join the waitlist.</p>
        )}
        {form.closesOn && <p className="mt-4 text-sm text-slate-600">Open until {showDay(form.closesOn, { month: 'long', day: 'numeric', year: 'numeric' })}.</p>}

        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs text-red-500">* Indicates required question</p>
        </div>
      </div>

      {/* Form Fields */}
      <form onSubmit={handleSubmit(onSubmit, (invalid) => checkOwnAnswers(Object.keys(invalid)))} className="mt-4 space-y-4">
        {/* Honeypot fields (hidden from humans, visible to bots) */}
        <div className="hidden" aria-hidden="true">
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
          <input type="text" tabIndex={-1} autoComplete="off" {...register('url')} />
          <input type="text" tabIndex={-1} autoComplete="off" {...register('homepage')} />
        </div>

        {!several && <ChildPicker childrenList={kids} value={family[0].studentId} onChange={(studentId) => change(family[0].key, { studentId })} />}

        {sections.before.map((field) => question(field, field.fieldId))}

        {several && family.map((child, i) => (
          <section key={child.key} id={`child-${child.key}`} aria-labelledby={`child-title-${child.key}`} className="scroll-mt-4 space-y-4 rounded-2xl bg-slate-100 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 id={`child-title-${child.key}`} className="truncate text-lg font-semibold text-slate-900">{nameOf(child, i)}</h2>
              {family.length > 1 && (
                <button type="button" onClick={() => removeChild(child)} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-slate-600 hover:text-red-600">
                  <XMarkIcon className="h-4 w-4" /> Remove<span className="sr-only"> {nameOf(child, i)}</span>
                </button>
              )}
            </div>
            <ChildPicker
              childrenList={kids}
              value={child.studentId}
              onChange={(studentId) => pickKid(child, studentId)}
              none="Another child"
              taken={family.flatMap((c) => (c.studentId ? [c.studentId] : []))}
              name={`child-${child.key}`}
            />
            {sections.each.map((field) => question(field, slotOf(child.key, field.fieldId)))}
            {waitingNote(child, i)}
          </section>
        ))}
        {several && family.length < several.max && (
          <button
            type="button"
            onClick={addChild}
            className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 text-sm font-medium text-cyan-700 hover:border-cyan-500 hover:bg-cyan-50/50"
          >
            <PlusIcon className="h-5 w-5" /> Add another child
          </button>
        )}

        {sections.after.map((field) => question(field, field.fieldId))}
        {!several && waitingNote(family[0], 0)}

        {/* Error message */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        {/* Submit */}
        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            disabled={submitting || redirecting || cantPay}
            className="px-8 py-3 text-sm font-medium text-white bg-accent hover:bg-accent-strong rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            {redirecting
              ? 'Opening the payment page…'
              : submitting
                ? 'Submitting...'
                : total > 0 && method === 'card'
                  ? `Submit and pay ${formatCents(total)}`
                  : allWait ? 'Join the waitlist' : 'Submit'}
          </button>
        </div>
      </form>

      {/* Footer */}
      <div className="mt-8 text-center">
        <p className="text-xs text-slate-400">
          Powered by{' '}
          <a href="https://schoolmule.ca" className="font-medium hover:text-slate-600">
            SchoolMule
          </a>
        </p>
      </div>
    </div>
  );
}
