'use client';

import { useState } from 'react';
import DOMPurify from 'dompurify';
import { ArrowDownTrayIcon, ExclamationTriangleIcon, EyeIcon, PaperClipIcon } from '@heroicons/react/24/outline';
import SignatureDrawing, { TYPED_SIGNATURE } from '../SignatureDrawing';
import { useMediaViewer } from '@/components/media/useMediaViewer';
import { useNotificationStore } from '@/store/useNotificationStore';
import { downloadUrl, type ViewerFile } from '@/lib/mediaViewer';
import { canOpen, formatBytes, isHeic } from '@/lib/formFiles';
import { downloadSubmissionFiles, getSubmissionFileUrl } from '@/services/registrationService';
import type { FormSubmission, SubmissionFile, SubmissionSignature } from '@/services/types/registration';

const stamp = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'long', timeStyle: 'short' });

/** An iPhone photo as a picture every browser can show. The original stays as it was sent. */
async function heicAsJpeg(url: string): Promise<string> {
  const [{ heicTo }, response] = await Promise.all([import('heic-to/next'), fetch(url)]);
  if (!response.ok) throw new Error('The photo couldn’t be opened');
  return URL.createObjectURL(await heicTo({ blob: await response.blob(), type: 'image/jpeg', quality: 0.9 }));
}

const viewerFile = (submissionId: string, file: SubmissionFile): ViewerFile => {
  const link = () => getSubmissionFileUrl(submissionId, file.fileId);
  const heic = isHeic(file.fileName);
  return {
    id: file.fileId,
    name: file.fileName,
    fileName: heic ? file.fileName.replace(/\.[^.]+$/, '.jpg') : file.fileName,
    mimeType: heic ? 'image/jpeg' : file.mimeType,
    resolve: heic ? async () => heicAsJpeg(await link()) : link,
  };
};

/** Opening and saving a response's files. Render `viewer` once; pass the rest to each FileList. */
export function useSubmissionFiles(submission: FormSubmission | null) {
  const { open, viewer } = useMediaViewer();
  const notify = useNotificationStore((s) => s.showNotification);
  const files = submission?.files ?? [];
  const id = submission?.submissionId ?? '';

  const save = async (file: SubmissionFile) => {
    try {
      const a = document.createElement('a');
      a.href = downloadUrl(await getSubmissionFileUrl(id, file.fileId), file.fileName);
      a.download = file.fileName;
      a.click();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The file couldn’t be downloaded', 'error');
    }
  };
  // Previous and next go through every file of the response, not only this question's.
  const view = (file: SubmissionFile) => open(files.filter(canOpen).map((f) => viewerFile(id, f)), file.fileId);
  return { view, save, viewer };
}

export function FileList({ files, onView, onSave }: { files: SubmissionFile[]; onView: (f: SubmissionFile) => void; onSave: (f: SubmissionFile) => void }) {
  if (files.length === 0) return <p className="text-sm italic text-slate-400">No files</p>;
  const tool = 'inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-cyan-50 hover:text-cyan-700';
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {files.map((file) => {
        const viewable = canOpen(file);
        return (
          <li key={file.fileId} className="flex items-center gap-2 py-1 pl-3 pr-1">
            <PaperClipIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <button
              type="button"
              onClick={() => (viewable ? onView(file) : onSave(file))}
              className="min-w-0 flex-1 cursor-pointer py-1.5 text-left hover:text-cyan-700"
            >
              <span className="block truncate text-sm font-medium">{file.fileName}</span>
              <span className="block text-xs text-slate-400">{formatBytes(file.sizeBytes)}</span>
            </button>
            {viewable && (
              <button type="button" onClick={() => onView(file)} aria-label={`Open ${file.fileName}`} title="Open" className={tool}>
                <EyeIcon className="h-4 w-4" />
              </button>
            )}
            <button type="button" onClick={() => onSave(file)} aria-label={`Download ${file.fileName}`} title="Download" className={tool}>
              <ArrowDownTrayIcon className="h-4 w-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Every file of the response as a zip; shown from two files up. */
export function DownloadAllButton({ submission }: { submission: FormSubmission }) {
  const [busy, setBusy] = useState(false);
  const notify = useNotificationStore((s) => s.showNotification);
  const count = submission.files?.length ?? 0;
  if (count < 2) return null;
  const go = async () => {
    setBusy(true);
    try {
      await downloadSubmissionFiles(submission.submissionId, `form-files-${submission.submittedAt.slice(0, 10)}.zip`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The files couldn’t be downloaded', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={go} disabled={busy} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-cyan-700 hover:text-cyan-800 disabled:cursor-wait disabled:opacity-60">
      <ArrowDownTrayIcon className="h-4 w-4" />
      {busy ? 'Preparing the files…' : `Download all ${count} files`}
    </button>
  );
}

/** Answers staff changed after the family signed: what they signed, and what it says now. */
export function ChangedAfterSigning({ submission }: { submission: FormSubmission }) {
  const byField = new Map((submission.signatures ?? []).flatMap((s) => s.changedAnswers).map((c) => [c.fieldId, c]));
  if (byField.size === 0) return null;
  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="flex items-center gap-2 font-semibold">
        <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
        Changed after signing
      </p>
      <p className="mt-1">
        The signature covers the answers as they were first sent.
        {submission.answersEditedAt && ` Last changed${submission.answersEditedByName ? ` by ${submission.answersEditedByName}` : ''}: ${stamp(submission.answersEditedAt)}`}
      </p>
      <ul className="mt-2 space-y-1">
        {[...byField.values()].map((c) => (
          <li key={c.fieldId}>
            <span className="font-medium">{c.label}</span> · signed as “{c.before || 'no answer'}”, now “{c.after || 'no answer'}”
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SignatureCard({ signature }: { signature: SubmissionSignature }) {
  const { wording, drawing } = signature;
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      {signature.method === 'typed' ? (
        <p className={`break-words ${TYPED_SIGNATURE}`}>{signature.signerName}</p>
      ) : drawing ? (
        <SignatureDrawing drawing={drawing} label={`Signature of ${signature.signerName}`} />
      ) : (
        <p className="text-sm text-slate-400">Loading the signature…</p>
      )}
      <p className="mt-2 border-t border-slate-200 pt-2 text-sm font-medium text-slate-900">{signature.signerName}</p>
      <p className="text-xs text-slate-500">{signature.method === 'typed' ? 'Typed' : 'Drawn'} · {stamp(signature.signedAt)}</p>
      {wording && (
        <details className="mt-2 text-sm text-slate-700">
          <summary className="cursor-pointer font-medium text-cyan-700">What was signed</summary>
          <div className="mt-2 space-y-3 rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-900">{wording.title}</p>
            {wording.description && (
              <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(wording.description) }} />
            )}
            <ol className="list-decimal space-y-2 pl-5">
              {wording.fields.map((f) => (
                <li key={f.fieldId}>
                  {f.label}
                  {f.helpText && <span className="block whitespace-pre-line text-slate-500">{f.helpText}</span>}
                  {f.options && <span className="block text-slate-500">{f.options.join(' · ')}</span>}
                </li>
              ))}
            </ol>
          </div>
        </details>
      )}
    </div>
  );
}
