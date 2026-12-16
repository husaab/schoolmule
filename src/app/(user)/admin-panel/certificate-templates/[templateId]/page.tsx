'use client';

// The certificate builder: one template's design on the right, the
// certificate as it will print on the left. /new starts a template from the
// school's own colours; nothing exists until it is saved.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeftIcon, ArrowTopRightOnSquareIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import Spinner from '@/components/Spinner';
import { Button, inputClass } from '@/components/shared/modalKit';
import CertificatePreview from '@/components/certificates/CertificatePreview';
import CertificateControls from '@/components/certificates/CertificateControls';
import CertificateSuggest from '@/components/certificates/CertificateSuggest';
import { useNotificationStore } from '@/store/useNotificationStore';
import {
  createCertificateTemplate,
  getCertificateSetup,
  getCertificateTemplate,
  previewCertificatePdf,
  updateCertificateTemplate,
} from '@/services/certificateTemplateService';
import type { CertificateDesign, CertificateSetup } from '@/services/types/certificateTemplate';
import { PAPER_LABEL, STARTING_LOOKS, sameDesign } from '@/lib/certificateDesign';

const LIST = '/admin-panel/certificate-templates';
const NEW_NAME = 'Untitled certificate';

function CertificateBuilderContent() {
  const { templateId } = useParams<{ templateId: string }>();
  const search = useSearchParams();
  const notify = useNotificationStore((s) => s.showNotification);
  const isNew = templateId === 'new';
  const look = search.get('look');

  const [setup, setSetup] = useState<CertificateSetup | null>(null);
  const [design, setDesign] = useState<CertificateDesign | null>(null);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<{ name: string; design: CertificateDesign } | null>(null);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  // The template being edited: none until a new one is first saved.
  const [savedId, setSavedId] = useState<string | null>(isNew ? null : templateId);
  const top = useRef<HTMLDivElement>(null);
  // A template first saved here is already on screen: its new address needs no reload.
  const alreadyOpen = useRef<string | null>(null);

  useEffect(() => {
    if (templateId === alreadyOpen.current) return;
    let alive = true;
    (async () => {
      try {
        const [setupData, template] = await Promise.all([
          getCertificateSetup(),
          isNew ? Promise.resolve(null) : getCertificateTemplate(templateId),
        ]);
        if (!alive) return;
        setSetup(setupData);
        if (template) {
          setDesign(template.design);
          setName(template.name);
          setSaved({ name: template.name, design: template.design });
        } else {
          const start = STARTING_LOOKS.find((l) => l.name === look);
          setDesign(start ? { ...setupData.defaultDesign, frame: start.frame, lettering: start.lettering } : setupData.defaultDesign);
          setName(NEW_NAME);
          setSaved(null);
        }
      } catch {
        if (alive) setMissing(true);
      }
    })();
    return () => {
      alive = false;
    };
    // `look` only chooses where a new template starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, isNew]);

  const dirty = useMemo(
    () => !!design && (!saved || saved.name !== name.trim() || !sameDesign(saved.design, design)),
    [design, saved, name],
  );

  // Leaving with unsaved changes asks first (closing the tab or reloading).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!design || saving) return;
    const cleanName = name.trim();
    if (!cleanName) {
      notify('Give the template a name.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (!savedId) {
        const created = await createCertificateTemplate({ name: cleanName, design });
        setSaved({ name: created.name, design: created.design });
        setDesign(created.design);
        setName(created.name);
        setSavedId(created.templateId);
        alreadyOpen.current = created.templateId;
        notify(created.isDefault ? 'Saved. It is now your school’s default certificate.' : 'Saved.', 'success');
        // The address becomes the template's own without reloading the builder.
        window.history.replaceState(null, '', `${LIST}/${created.templateId}`);
      } else {
        const updated = await updateCertificateTemplate(savedId, { name: cleanName, design });
        setSaved({ name: updated.name, design: updated.design });
        setDesign(updated.design);
        setName(updated.name);
        notify('Saved.', 'success');
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save the template', 'error');
    } finally {
      setSaving(false);
    }
  }, [design, saving, name, savedId, notify]);

  const openPdf = async () => {
    if (!design || printing) return;
    setPrinting(true);
    // Opened before the wait so the browser keeps it a user-opened tab.
    const tab = window.open('', '_blank');
    try {
      const url = await previewCertificatePdf({ design });
      if (tab) tab.location.href = url;
      else window.location.href = url;
      // The tab has the PDF by then; the copy in memory can go.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      notify(e instanceof Error ? e.message : 'Could not make the PDF', 'error');
    } finally {
      setPrinting(false);
    }
  };

  if (missing) {
    return (
      <Shell>
        <p className="text-sm text-slate-600">This certificate template could not be opened. It may have been deleted.</p>
        <Link href={LIST} className="mt-3 inline-flex text-sm font-medium text-cyan-700 hover:text-cyan-800">
          Back to Certificate Templates
        </Link>
      </Shell>
    );
  }

  if (!setup || !design) {
    return (
      <Shell>
        <div className="flex justify-center py-24">
          <Spinner size="lg" />
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div ref={top} className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
          <input
            aria-label="Template name"
            className={`${inputClass} max-w-md !bg-white text-base font-semibold`}
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
          />
          <span className="hidden shrink-0 items-center gap-1 text-xs text-slate-500 sm:inline-flex" aria-live="polite">
            {dirty ? (
              'Unsaved changes'
            ) : (
              <>
                <CheckCircleIcon className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Saved
              </>
            )}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openPdf} loading={printing}>
            {!printing && <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />} Preview PDF
          </Button>
          <Button onClick={save} loading={saving} disabled={!dirty} data-testid="save-certificate-template">
            {savedId ? 'Save changes' : 'Save template'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4 bg-slate-100 p-4 sm:p-6">
          <div className="lg:sticky lg:top-24">
            <CertificatePreview request={{ design }} label={`Preview of ${name || 'the certificate'}`} />
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
              <span>{PAPER_LABEL[design.paper]}, landscape</span>
              <span>Sample student and average</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {STARTING_LOOKS.map((l) => {
                const on = design.frame === l.frame && design.lettering === l.lettering;
                return (
                  <button
                    key={l.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setDesign({ ...design, frame: l.frame, lettering: l.lettering })}
                    className={`flex min-w-0 flex-col gap-1.5 rounded-xl border-2 bg-white p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                      on ? 'border-cyan-600' : 'border-transparent hover:border-cyan-200'
                    }`}
                  >
                    <CertificatePreview
                      request={{ design: { ...design, frame: l.frame, lettering: l.lettering } }}
                      debounceMs={400}
                      className="!shadow-none ring-1 ring-slate-200"
                      label={`${l.name} look`}
                    />
                    <span className="px-0.5 text-xs font-medium text-slate-700">{l.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="min-w-0 border-t border-slate-200 lg:border-l lg:border-t-0">
          <CertificateControls design={design} setup={setup} onChange={setDesign} />
        </div>
      </div>

      <div className="mt-6">
        <CertificateSuggest
          design={design}
          onUse={(next, title) => {
            setDesign(next);
            if (!savedId && (name.trim() === '' || name === NEW_NAME) && title) setName(title);
            top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            notify('Loaded into the builder. Save to keep it.', 'info');
          }}
        />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-slate-50 pt-20 lg:ml-72">
        <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
          <Link
            href={LIST}
            className="mb-4 inline-flex items-center gap-1.5 rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <ArrowLeftIcon className="h-4 w-4" /> Certificate Templates
          </Link>
          {children}
        </div>
      </main>
    </>
  );
}

export default function CertificateBuilderPage() {
  return (
    <Suspense fallback={null}>
      <CertificateBuilderContent />
    </Suspense>
  );
}
