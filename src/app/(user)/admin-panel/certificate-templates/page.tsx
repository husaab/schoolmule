'use client';

// Certificate Templates: the school's saved certificate designs for Student
// Views. One is the default; a Student View can remember another. With none
// saved, certificates print in the built-in design shown here.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowTopRightOnSquareIcon,
  DocumentDuplicateIcon,
  PencilSquareIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import Spinner from '@/components/Spinner';
import AdminBackLink from '@/components/adminPanel/AdminBackLink';
import CertificatePreview from '@/components/certificates/CertificatePreview';
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog';
import { useNotificationStore } from '@/store/useNotificationStore';
import {
  createCertificateTemplate,
  deleteCertificateTemplate,
  listCertificateTemplates,
  updateCertificateTemplate,
} from '@/services/certificateTemplateService';
import type { CertificateTemplate, CertificateTemplateList } from '@/services/types/certificateTemplate';
import { STARTING_LOOKS, copyName } from '@/lib/certificateDesign';

const BASE = '/admin-panel/certificate-templates';
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export default function CertificateTemplatesPage() {
  const router = useRouter();
  const notify = useNotificationStore((s) => s.showNotification);
  const [data, setData] = useState<CertificateTemplateList | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await listCertificateTemplates());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (templateId: string, work: () => Promise<string | void>) => {
    setBusyId(templateId);
    try {
      const message = await work();
      await load();
      if (message) notify(message, 'success');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work. Try again.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const makeDefault = (t: CertificateTemplate) =>
    run(t.templateId, async () => {
      await updateCertificateTemplate(t.templateId, { isDefault: true });
      return `${t.name} is now the default certificate.`;
    });

  const duplicate = (t: CertificateTemplate) =>
    run(t.templateId, async () => {
      const copy = await createCertificateTemplate({
        name: copyName(t.name, (data?.templates ?? []).map((x) => x.name)),
        design: t.design,
      });
      router.push(`${BASE}/${copy.templateId}`);
    });

  const remove = (t: CertificateTemplate) =>
    setConfirm({
      title: 'Delete this template?',
      message: (
        <>
          <strong>{t.name}</strong> will be deleted.
        </>
      ),
      consequences: [
        t.viewCount > 0
          ? `${plural(t.viewCount, 'Student View')} that print with it go back to the school's default certificate.`
          : 'No Student View prints with it.',
        ...(t.isDefault ? ['It is the default. Until you pick another, certificates print in the built-in design.'] : []),
        'Certificates already printed or emailed are not changed.',
      ],
      confirmLabel: 'Delete template',
      tone: 'danger',
      onConfirm: () => run(t.templateId, async () => {
        await deleteCertificateTemplate(t.templateId);
        return `${t.name} was deleted.`;
      }),
    });

  const templates = data?.templates ?? [];
  const hasDefault = templates.some((t) => t.isDefault);

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-slate-50 pt-20 lg:ml-72">
        <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
          <AdminBackLink />
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold text-slate-900">Certificate templates</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-500">
                Design the certificates printed and emailed from Student Views. The default prints everywhere unless a view picks another.
              </p>
              <Link
                href="/student-views"
                className="mt-2 inline-flex items-center gap-1 rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              >
                Open Student Views <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <Link
              href={`${BASE}/new`}
              data-testid="new-certificate-template"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:from-cyan-600 hover:to-teal-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" /> New template
            </Link>
          </div>

          {!data && !failed && (
            <div className="flex justify-center py-24">
              <Spinner size="lg" />
            </div>
          )}
          {failed && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              The templates could not be loaded.{' '}
              <button type="button" onClick={() => void load()} className="font-medium text-cyan-700 hover:text-cyan-800">
                Try again
              </button>
            </div>
          )}

          {data && (
            <div className="space-y-8">
              {templates.length > 0 && (
                <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {templates.map((t) => (
                    <li key={t.templateId} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <Link
                        href={`${BASE}/${t.templateId}`}
                        aria-label={`Edit ${t.name}`}
                        className="block bg-slate-100 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500"
                      >
                        <CertificatePreview request={{ design: t.design }} debounceMs={0} label={`${t.name} certificate`} />
                      </Link>
                      <div className="flex flex-1 flex-col gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="truncate text-base font-semibold text-slate-900">{t.name}</h2>
                            {t.isDefault && (
                              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Default</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {t.isDefault
                              ? 'Prints for every Student View that has not picked another.'
                              : t.viewCount > 0
                                ? `Picked by ${plural(t.viewCount, 'Student View')}.`
                                : 'Not picked by a Student View yet.'}
                          </p>
                        </div>
                        <div className="mt-auto flex flex-wrap gap-2">
                          <CardLink href={`${BASE}/${t.templateId}`} icon={PencilSquareIcon} label="Edit" />
                          <CardButton icon={DocumentDuplicateIcon} label="Duplicate" disabled={busyId === t.templateId} onClick={() => duplicate(t)} />
                          {!t.isDefault && (
                            <CardButton icon={StarIcon} label="Make default" disabled={busyId === t.templateId} onClick={() => makeDefault(t)} />
                          )}
                          <CardButton icon={TrashIcon} label="Delete" tone="danger" disabled={busyId === t.templateId} onClick={() => remove(t)} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {!hasDefault && (
                <section aria-labelledby="built-in-title" className="grid grid-cols-1 gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
                  <div className="rounded-xl bg-slate-100 p-4">
                    <CertificatePreview request={{ design: data.builtIn.design }} debounceMs={0} label="The built-in certificate" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="built-in-title" className="text-base font-semibold text-slate-900">
                      {templates.length === 0 ? 'What prints today' : 'What prints without a default'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {templates.length === 0
                        ? 'Your school has no certificate template yet, so Student Views print this built-in design with your logo, principal and today’s date. Start from a look below and make it yours: the first template you save becomes the default.'
                        : 'None of your templates is the default, so a Student View that has not picked one prints this built-in design. Use Make default on a template to change that.'}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {STARTING_LOOKS.map((l) => (
                        <Link
                          key={l.name}
                          href={`${BASE}/new?look=${encodeURIComponent(l.name)}`}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                        >
                          Start from {l.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </main>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

const cardAction =
  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-50';
const cardTone = {
  neutral: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
  danger: 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50',
} as const;
type IconType = React.ComponentType<React.SVGProps<SVGSVGElement>>;

function CardButton({ icon: Icon, label, onClick, disabled, tone = 'neutral' }: { icon: IconType; label: string; onClick: () => void; disabled?: boolean; tone?: keyof typeof cardTone }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`${cardAction} ${cardTone[tone]}`}>
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  );
}

function CardLink({ href, icon: Icon, label }: { href: string; icon: IconType; label: string }) {
  return (
    <Link href={href} className={`${cardAction} ${cardTone.neutral}`}>
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </Link>
  );
}
