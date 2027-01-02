'use client';

// The guardians question: one person a row, with how they are related to the
// child and how to reach them. Also used by the office when it edits a response.

import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { emptyGuardian, MAX_GUARDIANS, RELATIONS } from '@/lib/familyForm';
import type { Guardian } from '@/services/types/registration';

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500';

interface Props {
  value: Guardian[];
  onChange: (rows: Guardian[]) => void;
  /** Makes the ids of the boxes unique on the page. */
  idBase: string;
}

export default function GuardiansField({ value, onChange, idBase }: Props) {
  const rows = value.length ? value : [emptyGuardian()];
  const set = (i: number, change: Partial<Guardian>) => onChange(rows.map((g, at) => (at === i ? { ...g, ...change } : g)));
  // A relation typed in an older way stays choosable.
  const relations = (g: Guardian) => (!g.relation || RELATIONS.includes(g.relation) ? RELATIONS : [...RELATIONS, g.relation]);

  return (
    <div className="space-y-4">
      {rows.map((g, i) => {
        const id = (part: string) => `${idBase}-${i}-${part}`;
        return (
          <div key={i} role="group" aria-label={g.name || `Person ${i + 1}`} className={i > 0 ? 'border-t border-slate-200 pt-4' : ''}>
            {rows.length > 1 && (
              <div className="mb-2 flex items-center justify-between">
                <p className="truncate text-sm font-medium text-slate-700">{g.name || `Person ${i + 1}`}</p>
                <button
                  type="button"
                  onClick={() => onChange(rows.filter((_, at) => at !== i))}
                  className="-mr-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-slate-500 hover:text-red-600"
                >
                  <XMarkIcon className="h-4 w-4" /> Remove<span className="sr-only"> {g.name || `person ${i + 1}`}</span>
                </button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={id('name')} className="mb-1 block text-sm text-slate-600">Full name</label>
                <input id={id('name')} type="text" autoComplete="off" maxLength={120} value={g.name} onChange={(e) => set(i, { name: e.target.value })} className={INPUT} />
              </div>
              <div>
                <label htmlFor={id('relation')} className="mb-1 block text-sm text-slate-600">Relation to the child</label>
                <select id={id('relation')} value={g.relation} onChange={(e) => set(i, { relation: e.target.value })} className={INPUT}>
                  <option value="" disabled>Choose</option>
                  {relations(g).map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor={id('email')} className="mb-1 block text-sm text-slate-600">Email</label>
                <input id={id('email')} type="email" autoComplete="off" maxLength={200} value={g.email} onChange={(e) => set(i, { email: e.target.value })} className={INPUT} />
              </div>
              <div>
                <label htmlFor={id('phone')} className="mb-1 block text-sm text-slate-600">Phone</label>
                <input id={id('phone')} type="tel" autoComplete="off" maxLength={40} value={g.phone} onChange={(e) => set(i, { phone: e.target.value })} className={INPUT} />
              </div>
            </div>
          </div>
        );
      })}
      {rows.length < MAX_GUARDIANS && (
        <button
          type="button"
          onClick={() => onChange([...rows, emptyGuardian()])}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <PlusIcon className="h-4 w-4" /> Add another person
        </button>
      )}
    </div>
  );
}
