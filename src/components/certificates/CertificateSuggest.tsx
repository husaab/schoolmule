'use client';

// "Describe it and Muley designs it": three certificates for the occasion,
// built on the design the builder has open (so they keep the school's
// colours, paper and signers). Picking one loads it into the builder; nothing
// is saved until the person saves.

import { useState } from 'react';
import { aiFailure, type AiFailure } from '@/lib/aiFailure';
import { SparklesIcon } from '@heroicons/react/24/outline';
import CertificatePreview from './CertificatePreview';
import { Button, inputClass } from '@/components/shared/modalKit';
import { suggestCertificateDesigns } from '@/services/certificateTemplateService';
import { useUserStore } from '@/store/useUserStore';
import { wordingOf, type ReportWording } from '@/lib/reportWording';
import type { CertificateDesign, CertificateSuggestion } from '@/services/types/certificateTemplate';

const IDEAS = ['Honour roll for Term 1', 'Perfect attendance', 'Kindness award'];
const OWN_IDEA: Record<ReportWording, string> = { islamic: "Qur'an memorization, Juz' 30", neutral: 'Most improved in reading' };

interface Props {
  design: CertificateDesign;
  onUse: (design: CertificateDesign, title: string) => void;
}

export default function CertificateSuggest({ design, onUse }: Props) {
  const ideas = [OWN_IDEA[useUserStore((s) => wordingOf(s.user))], ...IDEAS];
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AiFailure | null>(null);
  const [results, setResults] = useState<CertificateSuggestion[]>([]);

  const ask = async (text: string) => {
    const about = text.trim();
    if (about.length < 3 || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const res = await suggestCertificateDesigns(about, design);
      setResults(res.designs);
    } catch (e) {
      setFailure(aiFailure(e, e instanceof Error ? e.message : 'The designs could not be made. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="cert-suggest-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <SparklesIcon className="h-5 w-5 text-cyan-600" aria-hidden="true" />
          <h2 id="cert-suggest-title" className="text-base font-semibold text-slate-900">
            Describe it and Muley designs it
          </h2>
        </div>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(prompt);
          }}
        >
          <input
            aria-label="Describe the certificate"
            className={`${inputClass} min-w-0 flex-1 basis-60`}
            value={prompt}
            maxLength={200}
            placeholder="What is the certificate for?"
            onChange={(e) => setPrompt(e.target.value)}
          />
          <Button type="submit" loading={busy} disabled={prompt.trim().length < 3}>
            {busy ? 'Designing' : 'Design it'}
          </Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={busy}
              onClick={() => {
                setPrompt(idea);
                void ask(idea);
              }}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:opacity-50"
            >
              {idea}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">
          Muley is told your school&apos;s name and what you type here, never a student. It writes the wording and picks a frame and lettering in your colours.
        </p>
        {failure && (
          <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${failure.paused ? 'bg-fill text-slate-700' : 'bg-rose-50 text-rose-700'}`}>
            {failure.text}
          </p>
        )}
      </div>

      {(busy || results.length > 0) && (
        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-slate-100 p-4 sm:grid-cols-3">
          {busy && results.length === 0
            ? [0, 1, 2].map((i) => <div key={i} className="aspect-[11/8.5] animate-pulse rounded-xl bg-white" />)
            : results.map((r, i) => (
                <div key={`${r.name}-${i}`} className={`flex min-w-0 flex-col gap-2.5 rounded-xl bg-white p-2.5 transition-opacity ${busy ? 'opacity-50' : ''}`}>
                  <CertificatePreview request={{ design: r.design }} debounceMs={0} label={`${r.name} design: ${r.design.title}`} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{r.name}</span>
                    <Button variant="secondary" className="shrink-0 !px-3 !py-1.5" disabled={busy} onClick={() => onUse(r.design, r.design.title)}>
                      Use this design
                    </Button>
                  </div>
                </div>
              ))}
        </div>
      )}
    </section>
  );
}
