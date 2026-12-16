'use client';

// The Certificates window on a Student View: pick the template and paper,
// see the certificate with the first selected student, then download the PDF
// or go on to email it. Whoever may edit the view has their pick remembered
// on it; for everyone else it lasts for this print.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownTrayIcon, ArrowTopRightOnSquareIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import Modal from '@/components/shared/modal';
import { Button, ModalBody, ModalFooter } from '@/components/shared/modalKit';
import CertificatePreview from '@/components/certificates/CertificatePreview';
import { listCertificateTemplates, setStudentViewCertificateTemplate } from '@/services/certificateTemplateService';
import type { CertificatePaper, CertificateTemplateList } from '@/services/types/certificateTemplate';
import type { CertificatePrintOptions, EvaluatedStudent, StudentViewPayload } from '@/services/types/studentView';
import { PAPER_LABEL } from '@/lib/certificateDesign';

/** The school's default, whatever the view remembers. */
const SCHOOL_DEFAULT = 'default';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  view: StudentViewPayload;
  /** The students selected on the page. */
  students: EvaluatedStudent[];
  /** May this person change the view (so their pick is remembered on it)? */
  canEdit: boolean;
  busy: boolean;
  onDownload: (print: CertificatePrintOptions) => void;
  onEmail: (print: CertificatePrintOptions) => void;
  /** The view now remembers this template (null = the school's default). */
  onRemembered: (templateId: string | null) => void;
}

export default function CertificatesModal({ isOpen, onClose, view, students, canEdit, busy, onDownload, onEmail, onRemembered }: Props) {
  const [data, setData] = useState<CertificateTemplateList | null>(null);
  const [failed, setFailed] = useState(false);
  // A template id, or SCHOOL_DEFAULT.
  const [picked, setPicked] = useState<string>(view.certificateTemplateId ?? SCHOOL_DEFAULT);
  // '' = as the template was designed.
  const [paper, setPaper] = useState<CertificatePaper | ''>('');

  useEffect(() => {
    if (!isOpen) return;
    setPicked(view.certificateTemplateId ?? SCHOOL_DEFAULT);
    setPaper('');
    setFailed(false);
    listCertificateTemplates()
      .then(setData)
      .catch(() => setFailed(true));
    // Reset when the window opens, not when the remembered template changes under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const templates = useMemo(() => data?.templates ?? [], [data]);
  const schoolDefault = templates.find((t) => t.isDefault) ?? null;
  // A remembered template that was deleted since reads as the default.
  const choice = picked === SCHOOL_DEFAULT || templates.some((t) => t.templateId === picked) || !data ? picked : SCHOOL_DEFAULT;
  const others = templates.filter((t) => !t.isDefault);
  const first = students[0];

  const print: CertificatePrintOptions = { templateId: choice, ...(paper ? { paper } : {}) };

  const pick = (templateId: string) => {
    setPicked(templateId);
    if (!canEdit) return;
    const remembered = templateId === SCHOOL_DEFAULT ? null : templateId;
    if ((view.certificateTemplateId ?? null) === remembered) return;
    // Best effort: the print carries the pick either way.
    setStudentViewCertificateTemplate(view.viewId, remembered)
      .then(() => onRemembered(remembered))
      .catch(() => {});
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Certificates" size="4xl" closeOnEscape>
      <ModalBody>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <fieldset className="min-w-0">
              <legend className="mb-1.5 text-sm font-medium text-slate-700">Template</legend>
              {!data && !failed && <div className="h-24 animate-pulse rounded-xl bg-slate-100" />}
              {failed && <p className="text-sm text-slate-500">The templates could not be loaded. Certificates print in the school&apos;s default.</p>}
              {data && (
                <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200">
                  <TemplateOption
                    checked={choice === SCHOOL_DEFAULT}
                    onChange={() => pick(SCHOOL_DEFAULT)}
                    name={schoolDefault ? schoolDefault.name : 'Built-in design'}
                    note="School default"
                    first
                  />
                  {others.map((t) => (
                    <TemplateOption key={t.templateId} checked={choice === t.templateId} onChange={() => pick(t.templateId)} name={t.name} />
                  ))}
                </div>
              )}
              <p className="mt-1.5 text-xs text-slate-400">
                {canEdit ? 'This view remembers the template you pick.' : 'Your pick is used for this print.'}
              </p>
              {data?.canDesign && (
                <Link
                  href="/admin-panel/certificate-templates"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 rounded text-xs font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                >
                  Design templates <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </fieldset>

            <div>
              <div className="mb-1.5 text-sm font-medium text-slate-700" id="cert-paper-label">
                Paper
              </div>
              <div role="group" aria-labelledby="cert-paper-label" className="flex flex-wrap gap-1.5">
                {([['', 'As designed'], ['letter', PAPER_LABEL.letter], ['a4', PAPER_LABEL.a4]] as const).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={paper === value}
                    onClick={() => setPaper(value)}
                    className={`rounded-lg border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                      paper === value ? 'border-cyan-600 bg-cyan-50 font-semibold text-cyan-700' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <div className="rounded-xl bg-slate-100 p-3 sm:p-4">
              <CertificatePreview
                request={{
                  templateId: choice,
                  ...(paper ? { paper } : {}),
                  sample: {
                    viewName: view.name,
                    viewDescription: view.description,
                    ...(first ? { studentName: first.studentName, grade: first.grade, metric: first.displayMetric } : {}),
                  },
                }}
                debounceMs={0}
                label={first ? `Certificate for ${first.studentName}` : 'Certificate preview'}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {first
                ? students.length > 1
                  ? `Shown for ${first.studentName}. The other ${students.length - 1} get their own name, grade and average.`
                  : `Shown for ${first.studentName}.`
                : 'Select at least one student to print.'}
            </p>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button variant="secondary" onClick={() => onEmail(print)} disabled={busy || students.length === 0}>
          <EnvelopeIcon className="h-4 w-4" aria-hidden="true" /> Email to parents ({students.length})
        </Button>
        <Button onClick={() => onDownload(print)} loading={busy} disabled={students.length === 0} data-testid="download-certificates">
          {!busy && <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />} Download PDF ({students.length})
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function TemplateOption({ checked, onChange, name, note, first = false }: { checked: boolean; onChange: () => void; name: string; note?: string; first?: boolean }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors ${first ? '' : 'border-t border-slate-200'} ${
        checked ? 'bg-cyan-50 text-cyan-800' : 'text-slate-800 hover:bg-slate-50'
      }`}
    >
      <input type="radio" name="certificate-template" checked={checked} onChange={onChange} className="h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500" />
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      {note && <span className="shrink-0 text-xs text-slate-500">{note}</span>}
    </label>
  );
}
