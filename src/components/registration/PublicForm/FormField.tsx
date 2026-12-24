'use client';

import type { FormField as FormFieldType } from '@/services/types/registration';
import type { ReactNode } from 'react';
import type { UseFormRegister, FieldErrors } from 'react-hook-form';

interface Props {
  field: FormFieldType;
  register: UseFormRegister<Record<string, string>>;
  errors: FieldErrors<Record<string, string>>;
  index: number;
}

/** A question's card: its number, label, instructions, the way to answer, and what is wrong with it. */
export function QuestionCard({ field, index, error, children }: { field: FormFieldType; index: number; error?: string | null; children: ReactNode }) {
  return (
    <div id={`question-${field.fieldId}`} role="group" aria-labelledby={`label-${field.fieldId}`} className="scroll-mt-4 bg-white rounded-xl border border-slate-200 p-6">
      <p id={`label-${field.fieldId}`} className="text-sm font-medium text-slate-800 mb-3">
        {index + 1}. {field.label}
        {field.isRequired && <span className="text-red-500 ml-1">*</span>}
      </p>
      {field.helpText && <p className="-mt-1.5 mb-3 whitespace-pre-line text-sm text-slate-600">{field.helpText}</p>}
      {children}
      {error && <p role="alert" className="mt-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}

/** Ticks: one box to agree to, or a list to tick from. */
export function TickBoxes({ field, value, onChange }: { field: FormFieldType; value: string[]; onChange: (value: string[]) => void }) {
  const options = field.options?.length ? field.options : null;
  return (
    <div className="space-y-1">
      {(options ?? ['Yes']).map((option) => (
        <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-700 hover:text-slate-900">
          <input
            type="checkbox"
            checked={value.includes(option)}
            onChange={(e) => onChange(e.target.checked ? [...value, option] : value.filter((v) => v !== option))}
            className="h-5 w-5 shrink-0 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          {options ? option : field.label}
        </label>
      ))}
    </div>
  );
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export default function FormField({ field, register, errors, index }: Props) {
  const error = errors[field.fieldId];
  const label = `${index + 1}. ${field.label}`;

  // Validate as email if the field type is 'email' OR the label contains 'email'
  const isEmailField = field.fieldType === 'email' || /email/i.test(field.label);

  const baseInputClass =
    'w-full px-4 py-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-colors';
  const errorClass = error ? 'border-red-400 focus:ring-red-500' : '';

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      <label className="block text-sm font-medium text-slate-800 mb-3">
        {label}
        {field.isRequired && <span className="text-red-500 ml-1">*</span>}
      </label>

      {field.helpText && <p className="-mt-1.5 mb-3 whitespace-pre-line text-sm text-slate-600">{field.helpText}</p>}

      {/* Text / Email / Phone */}
      {(field.fieldType === 'text' || field.fieldType === 'email' || field.fieldType === 'phone') && (
        <input
          type={isEmailField ? 'email' : field.fieldType === 'phone' ? 'tel' : 'text'}
          placeholder={field.placeholder || (isEmailField ? 'example@email.com' : 'Your answer')}
          {...register(field.fieldId, {
            required: field.isRequired ? 'This field is required' : false,
            ...(isEmailField && {
              pattern: { value: EMAIL_REGEX, message: 'Please enter a valid email address' },
            }),
          })}
          className={`${baseInputClass} ${errorClass}`}
        />
      )}

      {/* Date */}
      {field.fieldType === 'date' && (
        <input
          type="date"
          {...register(field.fieldId, { required: field.isRequired ? 'This field is required' : false })}
          className={`${baseInputClass} ${errorClass}`}
        />
      )}

      {/* Textarea */}
      {field.fieldType === 'textarea' && (
        <textarea
          rows={4}
          placeholder={field.placeholder || 'Your answer'}
          {...register(field.fieldId, { required: field.isRequired ? 'This field is required' : false })}
          className={`${baseInputClass} ${errorClass} resize-y`}
        />
      )}

      {/* Select (Dropdown) */}
      {field.fieldType === 'select' && (
        <select
          {...register(field.fieldId, { required: field.isRequired ? 'This field is required' : false })}
          className={`${baseInputClass} ${errorClass}`}
          defaultValue=""
        >
          <option value="" disabled>Select an option</option>
          {field.options?.map((opt, i) => (
            <option key={i} value={opt}>{opt}</option>
          ))}
        </select>
      )}

      {/* Radio */}
      {field.fieldType === 'radio' && (
        <div className="space-y-3 mt-1">
          {field.options?.map((opt, i) => (
            <label key={i} className="flex items-center gap-3 cursor-pointer group">
              <input
                type="radio"
                value={opt}
                {...register(field.fieldId, { required: field.isRequired ? 'This field is required' : false })}
                className="w-4 h-4 text-cyan-600 border-slate-300 focus:ring-cyan-500"
              />
              <span className="text-sm text-slate-700 group-hover:text-slate-900">{opt}</span>
            </label>
          ))}
        </div>
      )}

      {/* Error message */}
      {error && (
        <p className="mt-2 text-xs text-red-500">{error.message as string}</p>
      )}
    </div>
  );
}
