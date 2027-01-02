'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import AdminBackLink from '@/components/adminPanel/AdminBackLink';
import StatusBadge from '@/components/registration/FormBuilder/StatusBadge';
import { useNotificationStore } from '@/store/useNotificationStore';
import * as registrationService from '@/services/registrationService';
import { openWords } from '@/lib/formSeats';
import { todayIso } from '@/lib/paymentRequests';
import type { RegistrationForm } from '@/services/types/registration';
import {
  PlusIcon,
  DocumentTextIcon,
  TrashIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import PageHeader, { PAGE_BODY, headerPrimary } from '@/components/shell/PageHeader'

export default function RegistrationFormsPage() {
  const router = useRouter();
  const showNotification = useNotificationStore((s) => s.showNotification);
  const [forms, setForms] = useState<RegistrationForm[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchForms = useCallback(async () => {
    try {
      const res = await registrationService.getForms();
      setForms(res.data);
    } catch {
      showNotification('Error loading forms', 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification]);

  useEffect(() => {
    fetchForms();
  }, [fetchForms]);

  const handleCreate = async () => {
    try {
      const res = await registrationService.createForm({ title: 'Untitled Form' });
      router.push(`/admin-panel/forms/${res.data.formId}`);
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Error creating form', 'error');
    }
  };

  const handleDelete = async (formId: string) => {
    if (!confirm('Are you sure you want to delete this draft form?')) return;
    try {
      await registrationService.deleteForm(formId);
      showNotification('Form deleted', 'success');
      fetchForms();
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Only draft forms can be deleted', 'error');
    }
  };

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title="Forms"
          back={<AdminBackLink />}
          primary={(
            <button type="button" onClick={handleCreate} className={headerPrimary}>
              <PlusIcon className="h-4 w-4" />
              New Form
            </button>
          )}
        />
        <div className={`${PAGE_BODY} max-w-5xl`}>

          {/* Loading */}
          {loading && (
            <div className="text-center py-20 text-slate-400">
              <div className="animate-spin h-8 w-8 border-2 border-cyan-500 border-t-transparent rounded-full mx-auto mb-3" />
              <p className="text-sm">Loading forms...</p>
            </div>
          )}

          {/* Empty State */}
          {!loading && forms.length === 0 && (
            <div className="text-center py-20">
              <DocumentTextIcon className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-slate-700 mb-1">No forms yet</h3>
              <p className="text-sm text-slate-500 mb-6">
                Create your first registration form to start collecting submissions from parents.
              </p>
              <button
                onClick={handleCreate}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-accent hover:bg-accent-strong rounded-xl transition-colors"
              >
                <PlusIcon className="w-4 h-4" />
                Create First Form
              </button>
            </div>
          )}

          {/* Forms List */}
          {!loading && forms.length > 0 && (
            <div className="space-y-3">
              {forms.map((form) => (
                <div
                  key={form.formId}
                  className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-sm transition-shadow group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <Link
                          href={`/admin-panel/forms/${form.formId}`}
                          className="text-lg font-semibold text-slate-900 hover:text-cyan-600 transition-colors truncate"
                        >
                          {form.title}
                        </Link>
                        <StatusBadge status={form.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        <span>Created {new Date(form.createdAt).toLocaleDateString()}</span>
                        <span>/{form.slug}</span>
                        {form.status === 'published' && openWords(form, todayIso()) && <span className="text-slate-600">{openWords(form, todayIso())}</span>}
                        {form.newSubmissionsCount > 0 && (
                          <span className="flex items-center gap-1 text-cyan-600 font-medium">
                            <span className="h-1.5 w-1.5 bg-cyan-500 rounded-full animate-pulse" />
                            {form.newSubmissionsCount} new submission{form.newSubmissionsCount !== 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {form.status === 'draft' && (
                        <button
                          onClick={() => handleDelete(form.formId)}
                          className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      )}
                      <Link
                        href={`/admin-panel/forms/${form.formId}`}
                        className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors"
                      >
                        <ArrowRightIcon className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
