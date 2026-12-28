'use client';

// The payment page made to sit inside the SchoolMule app (/pay/<token>/app):
// one line saying what is being paid and how much, the Test mode note, and
// Stripe's embedded form (EmbeddedStripePayment), on a white ground with no
// header or footer. It tells the app what is happening through
// window.ReactNativeWebView.postMessage (lib/payInApp): ready, unavailable
// (the app then opens Stripe's own page), nothing_owed, cancelled or error.
// Once paid, Stripe sends the page on to /pay/<token>?session_id=…; the app
// stops that load and reads the payment again, and an ordinary browser simply
// goes on to the normal payment page. /pay/<token> itself is unchanged.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from '@heroicons/react/24/outline';
import { getPublicPayment } from '@/services/registrationPublicService';
import type { PublicPayment } from '@/services/types/payments';
import { formatCents } from '@/lib/paymentField';
import { payInAppState, payMessage, payRefusal, type PayMessage } from '@/lib/payInApp';
import { stripePublishableKey } from '@/lib/stripeEmbedded';
import EmbeddedStripePayment from '@/components/payments/EmbeddedStripePayment';

declare global {
  interface Window {
    /** Set by the app's WebView (react-native-webview); absent in a browser. */
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

const inApp = () => typeof window !== 'undefined' && Boolean(window.ReactNativeWebView);

const tellApp = (message: PayMessage) => {
  try {
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  } catch {
    // The app went away; nothing to tell.
  }
};

const BROWSER_WORDS: Record<PayMessage['status'], string> = {
  ready: '',
  unavailable: 'The payment form can’t open here.',
  nothing_owed: 'Nothing is left to pay on this.',
  cancelled: 'This order was cancelled.',
  error: 'Something went wrong. Please try again.',
};

export default function PayInAppPage() {
  const { token } = useParams<{ token: string }>();
  const payPath = `/pay/${encodeURIComponent(token)}`;
  const [payment, setPayment] = useState<PublicPayment | null>(null);
  // Where it ended up when Stripe's form isn't the answer (or no longer is).
  const [outcome, setOutcome] = useState<PayMessage | null>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    getPublicPayment(token)
      .then((data) => {
        if (!live) return;
        setPayment(data);
        setOutcome(payInAppState(data, stripePublishableKey()));
      })
      .catch((err) => {
        if (live) setOutcome(payRefusal(err));
      });
    return () => { live = false; };
  }, [token]);

  // Tell the app; in a browser, nothing owed goes on to the normal payment page.
  useEffect(() => {
    if (!outcome) return;
    tellApp(outcome);
    if (outcome.status === 'nothing_owed' && !inApp()) window.location.replace(payPath);
  }, [outcome, payPath]);

  // The page's own height then (Stripe's form may still grow).
  const onReady = useCallback(() => tellApp(payMessage.ready(content.current?.scrollHeight)), []);

  const page = (children: React.ReactNode) => (
    <main className="min-h-screen bg-white text-slate-900">
      <div ref={content} className="mx-auto w-full max-w-xl px-4 pb-8 pt-4">{children}</div>
    </main>
  );

  if (outcome) {
    const words = outcome.status === 'cancelled' || outcome.status === 'error' ? outcome.message : BROWSER_WORDS[outcome.status];
    const Icon = outcome.status === 'nothing_owed' ? CheckCircleIcon : outcome.status === 'cancelled' ? XCircleIcon : ExclamationTriangleIcon;
    return page(
      <div role="status" className="py-10 text-center">
        <Icon className={`mx-auto h-10 w-10 ${outcome.status === 'nothing_owed' ? 'text-emerald-500' : 'text-slate-300'}`} />
        <p className="mx-auto mt-3 max-w-sm text-sm font-medium text-slate-800">{words}</p>
        {!inApp() && (
          <Link href={payPath} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent-strong">
            Go to the payment page
          </Link>
        )}
      </div>,
    );
  }

  if (!payment) {
    return page(
      <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
        Loading…
      </div>,
    );
  }

  const order = payment.order ?? null;
  const what = order ? `Order #${order.orderNumber}` : payment.formTitle;
  const from = order ? order.shopName : payment.schoolName;

  return page(
    <>
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-3">
        <p className="min-w-0 truncate text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{what}</span>
          {from ? ` · ${from}` : ''}
        </p>
        <p className="shrink-0 text-base font-semibold tabular-nums text-slate-900">{formatCents(payment.balanceCents)}</p>
      </div>
      {payment.testMode && (
        <p className="mt-3 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600">
          Test mode: no real card is charged.
        </p>
      )}
      <div className="mt-4">
        <EmbeddedStripePayment
          token={token}
          onReady={onReady}
          onPaid={() => setOutcome(payMessage.nothingOwed())}
          onRefused={(err) => setOutcome(payRefusal(err))}
          onUnavailable={() => setOutcome(payMessage.unavailable('stripe_failed'))}
        />
      </div>
    </>,
  );
}
