'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import DOMPurify from 'dompurify';
import Link from 'next/link';
import Image from 'next/image';
import type { FormField as FormFieldType, PublicAnswer, PublicFormChildren, PublicFormData } from '@/services/types/registration';
import { getPublicFormChildren, PublicFormError, submitPublicForm } from '@/services/registrationPublicService';
import { formatCents } from '@/lib/paymentField';
import { priceWithTax } from '@/lib/paymentTax';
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
import EmbeddedStripePayment from '@/components/payments/EmbeddedStripePayment';
import { canPayHere, stripePublishableKey } from '@/lib/stripeEmbedded';

interface Props {
  form: PublicFormData;
  /** Reads the form again, when the school changed it while it was open. */
  onReload?: () => Promise<void>;
}

export default function PublicFormRenderer({ form, onReload }: Props) {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The payment field, if the form has one: optional items ticked, and how the family will pay.
  const paymentField = form.fields.find((f) => f.fieldType === 'payment' && f.payment) ?? null;
  const online = Boolean(form.payments?.online);
  const [picked, setPicked] = useState<string[]>([]);
  const [method, setMethod] = useState<'card' | 'offline'>(online || !paymentField?.payment?.allowOffline ? 'card' : 'offline');
  // What the family pays, with any added tax (the server prices it again).
  const price = paymentField ? priceWithTax(paymentField.payment, picked) : null;
  const total = price?.totalCents ?? 0;
  const cantPay = total > 0 && !online && !paymentField?.payment?.allowOffline;
  // Set when the family chose the office, for the confirmation.
  const [owedAtOffice, setOwedAtOffice] = useState<{ totalCents: number; payPath: string; taxes?: ChargeTax[] } | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  // Paying inside this page (Stripe's embedded form) after the form is sent.
  const payHere = online && canPayHere(stripePublishableKey(), form.payments?.testMode);
  const [paying, setPaying] = useState<{ token: string; totalCents: number; payPath: string } | null>(null);
  // A signed-in parent's children at this school, and the one it is for.
  const [kids, setKids] = useState<PublicFormChildren['children']>([]);
  const [studentId, setStudentId] = useState<string | null>(null);

  // Tick boxes, files and signatures keep their own answers beside the text ones.
  const [ticks, setTicks] = useState<Record<string, string[]>>({});
  const [signatures, setSignatures] = useState<Record<string, SignatureDraft>>({});
  const uploads = useFormUploads(form.schoolSlug, form.slug, form.uploads);
  // Shown once the family has pressed Submit, then kept up to date.
  const [checked, setChecked] = useState(false);
  const filesOf = (fieldId: string) => uploads.items.filter((i) => i.fieldId === fieldId);
  const problemWith = (field: FormFieldType): string | null => {
    if (field.fieldType === 'file') return uploadsProblem(field, filesOf(field.fieldId));
    if (field.fieldType === 'signature') return signatureProblem(signatures[field.fieldId] ?? EMPTY_SIGNATURE, field.isRequired);
    if (field.fieldType === 'checkbox' && field.isRequired && !ticks[field.fieldId]?.length) {
      return field.options?.length ? 'Tick at least one' : 'Tick this box to continue';
    }
    return null;
  };
  /** Shows what is wrong and goes to the first of it. True when nothing is. */
  const checkOwnAnswers = (alsoInvalid: string[] = []): boolean => {
    setChecked(true);
    const first = form.fields.find((f) => alsoInvalid.includes(f.fieldId) || problemWith(f));
    if (first && problemWith(first)) document.getElementById(`question-${first.fieldId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return !form.fields.some(problemWith);
  };

  useEffect(() => {
    let live = true;
    getPublicFormChildren(form.schoolSlug, form.slug).then((r) => {
      if (!live || !r.signedIn) return;
      setKids(r.children);
      if (r.children.length === 1) setStudentId(r.children[0].studentId);
    });
    return () => { live = false; };
  }, [form.schoolSlug, form.slug]);

  const { register, handleSubmit, formState: { errors } } = useForm<Record<string, string>>();

  // Check if user is logged in (has auth token)
  const isLoggedIn = typeof window !== 'undefined' && !!localStorage.getItem('auth_token');

  if (submitted) {
    return <SuccessMessage schoolName={form.schoolName} payAtOffice={owedAtOffice} />;
  }

  if (paying) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-cyan-500 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium text-emerald-700">Your form was received.</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Pay {formatCents(paying.totalCents)}</h1>
          <p className="mb-5 text-sm text-slate-500">{form.title} · {form.schoolName}</p>
          <EmbeddedStripePayment
            token={paying.token}
            onPaid={() => window.location.assign(paying.payPath)}
            onUnavailable={() => window.location.assign(paying.payPath)}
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
      const answers: Record<string, PublicAnswer> = { ...data };
      for (const field of form.fields) {
        const id = field.fieldId;
        if (field.fieldType === 'checkbox') answers[id] = field.options?.length ? ticks[id] ?? [] : ticks[id]?.length ? 'Yes' : 'No';
        if (field.fieldType === 'file') answers[id] = uploadedFiles(filesOf(id));
        if (field.fieldType === 'signature') answers[id] = signatureAnswer(signatures[id] ?? EMPTY_SIGNATURE) ?? '';
      }
      const paysCard = total > 0 && method === 'card';
      const choice = paymentField
        ? { itemIds: picked, method: total > 0 ? method : 'card' as const, ...(paysCard && payHere ? { ui: 'embedded' as const } : {}) }
        : null;
      const res = await submitPublicForm(form.schoolSlug, form.slug, answers, {}, choice, studentId, form.wordingVersion);
      const payment = res.data?.payment;
      if (payment && payment.method === 'card' && payHere) {
        // Stripe's form right here; if it can't load, the family's own link offers Stripe's page.
        setPaying({ token: payment.token, totalCents: payment.totalCents, payPath: payment.payPath });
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
        const taxes = price && price.totalCents === payment.totalCents ? price.taxes : [];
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
      if (err instanceof PublicFormError && err.code === 'FILES_GONE') uploads.markGone(err.data.fileIds ?? []);
      if (err instanceof PublicFormError && err.code === 'FORM_CHANGED') {
        // New words need a new signature; every other answer stays.
        setSignatures({});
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

        <ChildPicker childrenList={kids} value={studentId} onChange={setStudentId} />

        {form.fields.map((field, index) => (
          field.fieldType === 'payment' ? (
            <PaymentFieldInput
              key={field.fieldId}
              field={field}
              index={index}
              picked={picked}
              onPick={setPicked}
              method={method}
              onMethod={setMethod}
              online={online}
              schoolName={form.schoolName}
            />
          ) : field.fieldType === 'file' || field.fieldType === 'checkbox' || field.fieldType === 'signature' ? (
            <QuestionCard key={field.fieldId} field={field} index={index} error={checked ? problemWith(field) : null}>
              {field.fieldType === 'checkbox' && (
                <TickBoxes field={field} value={ticks[field.fieldId] ?? []} onChange={(value) => setTicks((all) => ({ ...all, [field.fieldId]: value }))} />
              )}
              {field.fieldType === 'file' && form.uploads && (
                <FileUploadField
                  rules={form.uploads}
                  items={filesOf(field.fieldId)}
                  labelledBy={`label-${field.fieldId}`}
                  onAdd={(files) => uploads.add(field.fieldId, files)}
                  onRetry={uploads.retry}
                  onRemove={uploads.remove}
                />
              )}
              {field.fieldType === 'signature' && (
                <SignatureField
                  value={signatures[field.fieldId] ?? EMPTY_SIGNATURE}
                  onChange={(update) => setSignatures((all) => ({ ...all, [field.fieldId]: update(all[field.fieldId] ?? EMPTY_SIGNATURE) }))}
                  labelledBy={`label-${field.fieldId}`}
                  inputId={`signer-${field.fieldId}`}
                />
              )}
            </QuestionCard>
          ) : (
            <FormField
              key={field.fieldId}
              field={field}
              register={register}
              errors={errors}
              index={index}
            />
          )
        ))}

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
                  : 'Submit'}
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
