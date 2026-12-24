'use client';

import { useId, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowUpTrayIcon, CameraIcon, CheckCircleIcon, DocumentIcon, ExclamationCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { formatBytes, type UploadItem } from '@/lib/formFiles';
import type { UploadRules } from '@/services/types/registration';

interface Props {
  rules: UploadRules;
  items: UploadItem[];
  labelledBy: string;
  onAdd: (files: File[]) => void;
  onRetry: (id: string) => void;
  onRemove: (item: UploadItem) => void;
}

const statusText = (item: UploadItem): string => {
  if (item.status === 'failed') return item.error ?? 'The upload didn’t work.';
  if (item.status === 'done') return `${formatBytes(item.size)} · Uploaded`;
  if (item.status === 'waiting') return `${formatBytes(item.size)} · Waiting`;
  return `${formatBytes(item.size)} · ${item.progress >= 1 ? 'Checking' : `${Math.round(item.progress * 100)}%`}`;
};

// A file question: pick many, drop them on, or take a photo on a phone. Each
// file has its own progress, Try again and Remove.
export default function FileUploadField({ rules, items, labelledBy, onAdd, onRetry, onRemove }: Props) {
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const hintId = useId();

  const take = (list: FileList | null) => {
    if (list && list.length > 0) onAdd(Array.from(list));
  };
  const input = (ref: typeof picker, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      ref={ref}
      type="file"
      className="hidden"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        take(e.target.files);
        // So picking the same file again still counts.
        e.target.value = '';
      }}
      {...props}
    />
  );
  const button = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700';

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${over ? 'border-cyan-500 bg-cyan-50' : 'border-slate-300 bg-slate-50/60'}`}
      >
        {input(picker, { multiple: true, accept: ['image/*', ...rules.accept].join(',') })}
        {input(camera, { accept: 'image/*', capture: 'environment' })}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" aria-describedby={`${labelledBy} ${hintId}`} onClick={() => picker.current?.click()} className={button}>
            <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />
            Choose files
          </button>
          <button type="button" onClick={() => camera.current?.click()} className={`${button} not-pointer-coarse:hidden`}>
            <CameraIcon className="h-4 w-4" aria-hidden="true" />
            Take a photo
          </button>
        </div>
        <p id={hintId} className="mt-2 text-xs text-slate-500">
          <span className="pointer-coarse:hidden">Or drop files here. </span>
          PDF, photos, Word, Excel and similar. Up to {formatBytes(rules.maxBytes)} each, as many as you need.
        </p>
      </div>

      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
              {item.status === 'done' ? (
                <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
              ) : item.status === 'failed' ? (
                <ExclamationCircleIcon className="h-5 w-5 shrink-0 text-red-500" aria-hidden="true" />
              ) : (
                <DocumentIcon className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-800">{item.name}</p>
                <p role={item.status === 'failed' ? 'alert' : undefined} className={`text-xs ${item.status === 'failed' ? 'text-red-600' : 'text-slate-500'}`}>{statusText(item)}</p>
                {item.status === 'uploading' && (
                  <div
                    role="progressbar"
                    aria-label={`Uploading ${item.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(item.progress * 100)}
                    className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100"
                  >
                    <div className="h-full rounded-full bg-cyan-500 transition-[width]" style={{ width: `${item.progress * 100}%` }} />
                  </div>
                )}
              </div>
              {item.status === 'failed' && item.canRetry && (
                <button type="button" onClick={() => onRetry(item.id)} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 px-2 text-sm font-medium text-cyan-700 hover:text-cyan-800">
                  <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              )}
              <button
                type="button"
                aria-label={`Remove ${item.name}`}
                title="Remove"
                onClick={() => onRemove(item)}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XMarkIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">
        {items.length > 0 ? `${items.filter((i) => i.status === 'done').length} of ${items.length} files uploaded` : ''}
      </p>
    </div>
  );
}
