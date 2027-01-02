'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getPublicForm, PublicFormError } from '@/services/registrationPublicService';
import PublicFormRenderer from '@/components/registration/PublicForm/PublicFormRenderer';
import type { PublicFormData } from '@/services/types/registration';
import { CalendarDaysIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';

// A school's public form (e.g. its registration form), at /<school>/<form>.
// app/(public)/[schoolSlug]/[formSlug]/page.tsx renders it.
export default function PublicFormPage() {
  const params = useParams();
  const schoolSlug = params.schoolSlug as string;
  const formSlug = params.formSlug as string;

  const [form, setForm] = useState<PublicFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The form is there, and takes no responses now: before its first day, after its last, or full.
  const [notNow, setNotNow] = useState<{ title: string; schoolName: string; message: string } | null>(null);

  useEffect(() => {
    const fetchForm = async () => {
      try {
        const res = await getPublicForm(schoolSlug, formSlug);
        setForm(res.data);
      } catch (err) {
        if (err instanceof PublicFormError && err.code && ['NOT_OPEN_YET', 'CLOSED', 'FULL'].includes(err.code)) {
          setNotNow({ title: err.data.title ?? 'This form', schoolName: err.data.schoolName ?? '', message: err.message });
        }
        setError(err instanceof Error ? err.message : 'Form not found');
      } finally {
        setLoading(false);
      }
    };
    fetchForm();
  }, [schoolSlug, formSlug]);

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-2 border-cyan-500 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-slate-400">Loading form...</p>
        </div>
      </div>
    );
  }

  if (notNow) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md text-center">
          <CalendarDaysIcon className="mx-auto mb-4 h-16 w-16 text-slate-300" />
          <h1 className="text-xl font-bold text-slate-900">{notNow.title}</h1>
          {notNow.schoolName && <p className="mt-1 text-sm text-slate-500">{notNow.schoolName}</p>}
          <p className="mt-4 text-sm text-slate-700">{notNow.message}</p>
        </div>
      </div>
    );
  }

  // Error / Not Found state
  if (error || !form) {
    return (
      <div className="flex items-center justify-center min-h-screen px-4">
        <div className="text-center max-w-md">
          <ExclamationTriangleIcon className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">Form Not Found</h2>
          <p className="text-sm text-slate-500">
            This form may no longer be available or the link may be incorrect.
            Please contact the school for more information.
          </p>
        </div>
      </div>
    );
  }

  return <PublicFormRenderer form={form} onReload={async () => setForm((await getPublicForm(schoolSlug, formSlug)).data)} />;
}
