'use client';

// The builder's controls: every choice a certificate design is made of, in
// three tabs. It only edits the design it is handed; the page owns saving and
// the preview follows the design.

import { useRef, useState } from 'react';
import type {
  CertificateDesign,
  CertificateSetup,
  CertificateSigner,
} from '@/services/types/certificateTemplate';
import {
  ACCENT_COLORS,
  BLANKS,
  DATE_FORMAT_LABEL,
  DATE_POSITION_LABEL,
  FRAME_LABEL,
  HEADER_CHOICES,
  HEADER_LABEL,
  LETTERING_LABEL,
  NAME_SIZE_LABEL,
  PAPER_LABEL,
  TEXT_COLORS,
  insertBlank,
  isHexColor,
  signersOf,
  todayIso,
  withSuggested,
} from '@/lib/certificateDesign';
import { inputClass, textareaClass } from '@/components/shared/modalKit';

type Tab = 'design' | 'wording' | 'signing';
const TABS: { id: Tab; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'wording', label: 'Wording' },
  { id: 'signing', label: 'Date and signing' },
];

interface Props {
  design: CertificateDesign;
  setup: CertificateSetup;
  onChange: (next: CertificateDesign) => void;
}

export default function CertificateControls({ design, setup, onChange }: Props) {
  const [tab, setTab] = useState<Tab>('design');
  const body = useRef<HTMLTextAreaElement>(null);
  const set = <K extends keyof CertificateDesign>(key: K, value: CertificateDesign[K]) => onChange({ ...design, [key]: value });
  const { first, second } = signersOf(design);
  const setSigners = (a: CertificateSigner, b: CertificateSigner | null) => set('signers', b ? [a, b] : [a]);

  const textColors = withSuggested(TEXT_COLORS, setup.suggested?.color, 'From your logo');
  const accentColors = withSuggested(ACCENT_COLORS, setup.suggested?.accent, 'From your logo');
  const header = design.header === 'logo' ? 'auto' : design.header;

  const addBlank = (key: string) => {
    const el = body.current;
    const at = el ? [el.selectionStart ?? design.body.length, el.selectionEnd ?? design.body.length] : [design.body.length, design.body.length];
    const next = insertBlank(design.body, key, at[0], at[1]);
    set('body', next.text);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(next.caret, next.caret);
    });
  };

  return (
    <div className="flex min-w-0 flex-col">
      <div role="tablist" aria-label="Certificate settings" className="flex flex-wrap gap-1 border-b border-slate-200 px-3 pt-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
              tab === t.id ? 'border-cyan-600 text-cyan-700' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'design' && (
        <div className="flex flex-col gap-5 p-4">
          <Group label="Top of the page" hint={setup.has.logo ? undefined : 'No logo on file yet, so the school name prints. Add one in School Assets.'}>
            <Segmented
              value={header}
              options={HEADER_CHOICES.map((h) => ({ value: h, label: HEADER_LABEL[h] }))}
              onChange={(v) => set('header', v)}
            />
          </Group>
          <Group label="Text colour">
            <Swatches value={design.color} options={textColors} onChange={(v) => set('color', v)} custom="Any text colour" />
          </Group>
          <Group label="Accent" hint="The thin line of the frame and the line under the name.">
            <Swatches
              value={design.accent}
              options={[...accentColors, { value: design.color, label: 'Same as the text' }]}
              onChange={(v) => set('accent', v)}
              custom="Any accent colour"
            />
          </Group>
          <Group label="Frame">
            <Segmented
              value={design.frame}
              options={setup.options.frames.map((f) => ({ value: f, label: FRAME_LABEL[f] }))}
              onChange={(v) => set('frame', v)}
            />
          </Group>
          <Group label="Lettering">
            <Segmented
              value={design.lettering}
              options={setup.options.letterings.map((l) => ({ value: l, label: LETTERING_LABEL[l] }))}
              onChange={(v) => set('lettering', v)}
            />
          </Group>
          <Group label="Student's name">
            <Segmented
              value={design.nameSize}
              options={(setup.options.nameSizes ?? ['small', 'medium', 'large']).map((n) => ({ value: n, label: NAME_SIZE_LABEL[n] }))}
              onChange={(v) => set('nameSize', v)}
            />
          </Group>
          <Group label="Paper">
            <Segmented
              value={design.paper}
              options={setup.options.papers.map((p) => ({ value: p, label: PAPER_LABEL[p] }))}
              onChange={(v) => set('paper', v)}
            />
          </Group>
        </div>
      )}

      {tab === 'wording' && (
        <div className="flex flex-col gap-5 p-4">
          <Group label="Award title" htmlFor="cert-title" hint="Leave it empty to print each Student View's own name.">
            <input
              id="cert-title"
              className={inputClass}
              value={design.title}
              maxLength={80}
              placeholder="The Student View's name"
              onChange={(e) => set('title', e.target.value)}
            />
          </Group>
          <Group label="Line above the name" htmlFor="cert-presented">
            <input
              id="cert-presented"
              className={inputClass}
              value={design.presented}
              maxLength={80}
              onChange={(e) => set('presented', e.target.value)}
            />
          </Group>
          <Group label="Message" htmlFor="cert-body" hint="Leave it empty to print the Student View's description. A blank is filled in for each student.">
            <textarea
              id="cert-body"
              ref={body}
              className={textareaClass}
              rows={3}
              value={design.body}
              maxLength={400}
              placeholder="The Student View's description"
              onChange={(e) => set('body', e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {BLANKS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => addBlank(b.key)}
                  className="rounded-full border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-solid hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                >
                  {b.label}
                </button>
              ))}
            </div>
          </Group>
          <hr className="border-slate-200" />
          <Toggle id="cert-grade" checked={design.showGrade} onChange={(v) => set('showGrade', v)} label="Show the grade under the name" />
          <Toggle id="cert-metric" checked={design.showMetric} onChange={(v) => set('showMetric', v)} label="Show the student's average" />
          {design.showMetric && (
            <Group label="Words before the average" htmlFor="cert-metric-label" hint="Leave it empty to print the number on its own.">
              <input
                id="cert-metric-label"
                className={inputClass}
                value={design.metricLabel}
                maxLength={40}
                placeholder="Achieved Average"
                onChange={(e) => set('metricLabel', e.target.value)}
              />
            </Group>
          )}
        </div>
      )}

      {tab === 'signing' && (
        <div className="flex flex-col gap-5 p-4">
          <Group label="Which date">
            <Segmented
              value={design.dateFixed ? 'fixed' : 'printed'}
              options={[
                { value: 'printed', label: 'The day it is printed' },
                { value: 'fixed', label: 'A date I choose' },
              ]}
              onChange={(v) => set('dateFixed', v === 'fixed' ? design.dateFixed || todayIso() : '')}
            />
            {design.dateFixed && (
              <input
                type="date"
                aria-label="The date on the certificate"
                className={`${inputClass} mt-2 max-w-52`}
                value={design.dateFixed}
                onChange={(e) => e.target.value && set('dateFixed', e.target.value)}
              />
            )}
          </Group>
          <Group label="Where and how it is written">
            <Segmented
              value={design.datePosition}
              options={setup.options.datePositions.map((p) => ({ value: p, label: DATE_POSITION_LABEL[p] }))}
              onChange={(v) => set('datePosition', v)}
            />
            <div className="mt-2">
              <Segmented
                value={design.dateFormat}
                options={setup.options.dateFormats.map((f) => ({ value: f, label: DATE_FORMAT_LABEL[f] }))}
                onChange={(v) => set('dateFormat', v)}
              />
            </div>
          </Group>
          <Group label="Word under the date's line" htmlFor="cert-date-label" hint="Leave it empty for no word.">
            <input
              id="cert-date-label"
              className={inputClass}
              value={design.dateLabel}
              maxLength={40}
              placeholder="Date"
              onChange={(e) => set('dateLabel', e.target.value)}
            />
          </Group>
          <hr className="border-slate-200" />
          <Group
            label="First signer"
            hint={
              first.principal
                ? setup.school.principal
                  ? 'Leave the name empty to print the principal from School Settings.'
                  : 'No principal in School Settings yet. Type a name here, or the line is left to sign by hand.'
                : undefined
            }
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                aria-label="First signer's name"
                className={inputClass}
                value={first.name}
                maxLength={60}
                placeholder={setup.school.principal || 'Name'}
                onChange={(e) => setSigners({ ...first, name: e.target.value }, second)}
              />
              <input
                aria-label="First signer's title"
                className={inputClass}
                value={first.title}
                maxLength={40}
                placeholder="Title"
                onChange={(e) => setSigners({ ...first, title: e.target.value }, second)}
              />
            </div>
            <div className="mt-3">
              <Toggle
                id="cert-signature"
                checked={first.principal && first.signature}
                onChange={(v) => setSigners({ ...first, principal: true, signature: v }, second)}
                label="Print the principal's signature in place of the name"
                disabled={!setup.has.principalSignature}
              />
              <p className="mt-1 text-xs text-slate-400">
                {setup.has.principalSignature
                  ? 'With the signature on, the line carries the signature alone. Turn it off to print the name.'
                  : 'No signature on file yet, so the name prints. Add one in School Assets.'}
              </p>
            </div>
          </Group>
          <div>
            <Toggle
              id="cert-second"
              checked={!!second}
              onChange={(v) => setSigners(first, v ? { principal: false, name: '', title: 'Homeroom Teacher', signature: false } : null)}
              label="Add a second signer"
            />
            {second && (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  aria-label="Second signer's name"
                  className={inputClass}
                  value={second.name}
                  maxLength={60}
                  placeholder="Name, or empty to sign by hand"
                  onChange={(e) => setSigners(first, { ...second, name: e.target.value })}
                />
                <input
                  aria-label="Second signer's title"
                  className={inputClass}
                  value={second.title}
                  maxLength={40}
                  placeholder="Title"
                  onChange={(e) => setSigners(first, { ...second, title: e.target.value })}
                />
              </div>
            )}
          </div>
          <hr className="border-slate-200" />
          <div>
            <Toggle id="cert-stamp" checked={design.stamp} onChange={(v) => set('stamp', v)} label="Print the school stamp" disabled={!setup.has.stamp} />
            {!setup.has.stamp && <p className="mt-1 text-xs text-slate-400">No stamp on file yet. Add one in School Assets.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function Group({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  const Label = htmlFor ? 'label' : 'div';
  return (
    <div className="min-w-0">
      <Label {...(htmlFor ? { htmlFor } : {})} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </Label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
            value === o.value
              ? 'border-cyan-600 bg-cyan-50 font-semibold text-cyan-700'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Swatches({ value, options, onChange, custom }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; custom: string }) {
  const current = value.toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {options.map((o) => {
        const on = o.value.toLowerCase() === current;
        return (
          <button
            key={`${o.label}:${o.value}`}
            type="button"
            title={o.label}
            aria-label={o.label}
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`h-8 w-8 rounded-full border-2 border-white transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 ${
              on ? 'shadow-[0_0_0_2px_#0891b2]' : 'shadow-[0_0_0_1px_#cbd5e1] hover:shadow-[0_0_0_2px_#94a3b8]'
            }`}
            style={{ backgroundColor: o.value }}
          />
        );
      })}
      <input
        type="color"
        aria-label={custom}
        title={custom}
        value={isHexColor(value) ? value : '#1f2937'}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-9 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
      />
    </div>
  );
}

export function Toggle({ id, checked, onChange, label, disabled = false }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label htmlFor={id} className={`flex items-center gap-2.5 text-sm ${disabled ? 'cursor-not-allowed text-slate-400' : 'cursor-pointer text-slate-800'}`}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
      />
      {label}
    </label>
  );
}
