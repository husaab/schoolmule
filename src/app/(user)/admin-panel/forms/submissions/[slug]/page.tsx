'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useFilterParams, type FilterPatch } from '@/hooks/useFilterParams';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import SubmissionFiltersComponent from '@/components/registration/Submissions/SubmissionFilters';
import SortControls from '@/components/registration/Submissions/SortControls';
import FieldValueFilters from '@/components/registration/Submissions/FieldValueFilters';
import FilterSummaryChip from '@/components/registration/Submissions/FilterSummaryChip';
import ExportButton from '@/components/registration/Submissions/ExportButton';
import FieldMappingEditor from '@/components/registration/Import/FieldMappingEditor';
import ImportPreviewModal from '@/components/registration/Import/ImportPreviewModal';
import ImportedBadge from '@/components/registration/Import/ImportedBadge';
import UndoImportModal from '@/components/registration/Import/UndoImportModal';
import LinkSheetModal from '@/components/googleSheets/LinkSheetModal';
import SheetSyncStatus from '@/components/googleSheets/SheetSyncStatus';
import AcceptDialog from '@/components/registration/Accept/AcceptDialog';
import SeatsPanel from '@/components/registration/Submissions/SeatsPanel';
import DeleteResponseModal from '@/components/registration/Submissions/DeleteResponseModal';
import GuardiansField from '@/components/registration/PublicForm/GuardiansField';
import { ACCEPT_AT_ONCE, familyLine, isForNewStudents } from '@/lib/acceptForm';
import Modal from '@/components/shared/modal';
import { ChangedAfterSigning, DownloadAllButton, FileList, SignatureCard, useSubmissionFiles } from '@/components/registration/Submissions/SubmissionAttachments';
import { TickBoxes } from '@/components/registration/PublicForm/FormField';
import { fromRemovedFields } from '@/lib/formFiles';
import { useNotificationStore } from '@/store/useNotificationStore';
import * as registrationService from '@/services/registrationService';
import { formSheetTarget } from '@/services/googleSheetsService';
import * as statusService from '@/services/registrationStatusService';
import { statusBadgeClass } from '@/lib/statusColors';
import type {
  AnswerValue,
  RegistrationForm,
  FormField,
  FormSubmission,
  SubmissionFilters as FiltersType,
  SubmissionPagination,
  SortSpec,
  FieldFilter,
  SubmissionStatus,
  ImportState,
  PaymentState,
  Guardian,
  SeatCounts,
} from '@/services/types/registration';
import PaymentChip from '@/components/payments/PaymentChip';
import { gradeLabel } from '@/lib/paymentRequests';
import ChargeDetailModal from '@/components/payments/ChargeDetailModal';
import OfficePaymentModal from '@/components/payments/OfficePaymentModal';
import { formatCents, paidWith, paymentFilterOptions } from '@/lib/paymentField';
import { fieldHasTax } from '@/lib/paymentTax';
import { useUserStore } from '@/store/useUserStore';
import { can } from '@/lib/permissions';
import type { ImportScope } from '@/services/types/registrationImport';
import type { SubmissionStatusDef } from '@/services/types/registrationStatus';
import {
  EyeIcon,
  TrashIcon,
  PencilIcon,
  UserPlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InboxStackIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  Cog6ToothIcon,
  ArrowDownTrayIcon,
  TagIcon,
  BanknotesIcon,
} from '@heroicons/react/24/outline';
import PageHeader, { PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'

// ─── URL (de)serialization ───────────────────────────────────────────
// Every list control lives in the query string (useFilterParams), so refresh,
// shared links, Back and the page's filter memory all restore the same view:
//   page=<n> (1 omitted) · limit=<n> (25 omitted) · status · importState ('all' omitted)
//   dateFrom · dateTo · sort=fieldId:dir,fieldId:dir · fieldFilters=<JSON [{ fieldId, values }]>
// Legacy single-sort links (sortFieldId / sortDir) are still read, never written.
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 25;

const parsePositiveInt = (raw: string, fallback: number): number => {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const parseSortsFromUrl = (sortRaw: string | null, legacyFieldId: string | null, legacyDir: string | null): SortSpec[] => {
  if (sortRaw) {
    return sortRaw
      .split(',')
      .map((pair) => {
        const [fieldId, dir] = pair.split(':');
        return { fieldId: (fieldId || '').trim(), dir: dir === 'desc' ? 'desc' : 'asc' } as SortSpec;
      })
      .filter((s) => s.fieldId);
  }
  // Back-compat with the old single-sort URL params.
  if (legacyFieldId) return [{ fieldId: legacyFieldId, dir: legacyDir === 'desc' ? 'desc' : 'asc' }];
  return [];
};

const parseFieldFiltersFromUrl = (raw: string | null): FieldFilter[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((f) => f && typeof f.fieldId === 'string' && Array.isArray(f.values))
      .map((f) => ({ fieldId: f.fieldId, values: f.values.map((v: unknown) => String(v)) }));
  } catch {
    return [];
  }
};

// The full query patch for a filter object. Every key is written (null clears
// it) so one setParams call replaces the whole view, and defaults stay out of
// the URL. Legacy sort keys are dropped the first time the view is rewritten.
const filtersToPatch = (f: FiltersType): FilterPatch => ({
  page: f.page && f.page !== DEFAULT_PAGE ? String(f.page) : null,
  limit: f.limit && f.limit !== DEFAULT_LIMIT ? String(f.limit) : null,
  sort: f.sorts && f.sorts.length > 0 ? f.sorts.map((s) => `${s.fieldId}:${s.dir}`).join(',') : null,
  sortFieldId: null,
  sortDir: null,
  // Keep rows the user added but has not picked a value for yet, otherwise
  // they would vanish from the UI the moment they were added.
  fieldFilters: f.fieldFilters && f.fieldFilters.length > 0 ? JSON.stringify(f.fieldFilters) : null,
  status: f.status || null,
  importState: f.importState && f.importState !== 'all' ? f.importState : null,
  payment: f.payment || null,
  dateFrom: f.dateFrom || null,
  dateTo: f.dateTo || null,
});

function FormSubmissionsContent() {
  const params = useParams();
  const router = useRouter();
  const showNotification = useNotificationStore((s) => s.showNotification);
  const slug = params.slug as string;

  // Form resolution
  const [form, setForm] = useState<RegistrationForm | null>(null);
  const [formLoading, setFormLoading] = useState(true);

  // The school's status vocabulary, shared by every form. Drives the row
  // dropdown, the filter, and each badge's colour.
  const [statuses, setStatuses] = useState<SubmissionStatusDef[]>([]);

  // Submissions data
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [fields, setFields] = useState<FormField[]>([]);
  const [seatCounts, setSeatCounts] = useState<SeatCounts | null>(null);
  const [pagination, setPagination] = useState<SubmissionPagination>({ total: 0, page: 1, limit: 25 });

  // Filters are derived from the URL (source of truth) rather than held in state.
  const { get, setParams } = useFilterParams();
  const pageRaw = get('page');
  const limitRaw = get('limit');
  const sortRaw = get('sort');
  const legacySortFieldId = get('sortFieldId');
  const legacySortDir = get('sortDir');
  const fieldFiltersRaw = get('fieldFilters');
  const statusRaw = get('status');
  const importStateRaw = get('importState');
  const paymentRaw = get('payment');
  const dateFromRaw = get('dateFrom');
  const dateToRaw = get('dateTo');

  const filters = useMemo<FiltersType>(() => ({
    page: parsePositiveInt(pageRaw, DEFAULT_PAGE),
    limit: parsePositiveInt(limitRaw, DEFAULT_LIMIT),
    sorts: parseSortsFromUrl(sortRaw || null, legacySortFieldId || null, legacySortDir || null),
    fieldFilters: parseFieldFiltersFromUrl(fieldFiltersRaw || null),
    status: (statusRaw || undefined) as SubmissionStatus | undefined,
    importState: importStateRaw && importStateRaw !== 'all' ? (importStateRaw as ImportState) : undefined,
    payment: (paymentRaw || undefined) as PaymentState | undefined,
    dateFrom: dateFromRaw || undefined,
    dateTo: dateToRaw || undefined,
  }), [pageRaw, limitRaw, sortRaw, legacySortFieldId, legacySortDir, fieldFiltersRaw, statusRaw, importStateRaw, paymentRaw, dateFromRaw, dateToRaw]);

  // Payments: a form with a payment field shows each response's payment; the
  // money actions are for holders of `finance` (Finance → Payments).
  const user = useUserStore((s) => s.user);
  const finance = can(user, 'finance');
  const [chargeOpen, setChargeOpen] = useState<string | null>(null);
  // Record a payment for a student whose family never filled the form in. The key gives each opening a fresh form.
  const [officeOpen, setOfficeOpen] = useState(false);
  const [officeKey, setOfficeKey] = useState(0);

  // Replace the whole view in one URL write (the child controls hand back a
  // full filter object, already reset to page 1 where that applies).
  const updateFilters = useCallback(
    (next: FiltersType) => setParams(filtersToPatch(next)),
    [setParams],
  );

  const [loading, setLoading] = useState(false);

  // Map fieldId → its sort level (1-based) + direction, for table header indicators.
  const sortByField = useMemo(() => {
    const m = new Map<string, { level: number; dir: 'asc' | 'desc' }>();
    (filters.sorts || []).forEach((s, i) => m.set(s.fieldId, { level: i + 1, dir: s.dir }));
    return m;
  }, [filters.sorts]);

  // Whether to show per-column sort levels (only meaningful with 2+ sorts).
  const showSortLevels = (filters.sorts?.length || 0) > 1;

  // Build the column list shown in the table: first 3 fields by default, plus any
  // field referenced by an active sort or filter so users always see those columns.
  const hasPaymentField = fields.some((f) => f.fieldType === 'payment');
  const paymentConfig = fields.find((f) => f.fieldType === 'payment')?.payment ?? null;
  // A signed-in parent said which child (or the office linked one): show who each response is for.
  const hasLinkedStudents = submissions.some((s) => s.studentName);
  const displayedFields = useMemo(() => {
    // The payment has its own column; its answer is the long summary.
    const columnFields = fields.filter((f) => f.fieldType !== 'payment');
    const baseColumns = columnFields.slice(0, 3);
    const extraIds = new Set<string>();
    (filters.sorts || []).forEach((s) => { if (s.fieldId !== 'submittedAt') extraIds.add(s.fieldId); });
    (filters.fieldFilters || []).forEach((f) => extraIds.add(f.fieldId));
    const extras = columnFields.filter(
      (f) => extraIds.has(f.fieldId) && !baseColumns.some((b) => b.fieldId === f.fieldId)
    );
    return [...baseColumns, ...extras];
  }, [fields, filters.sorts, filters.fieldFilters]);

  // ─── Import ────────────────────────────────────────────────────────
  // Row selection drives the "bulk" entry point; the batch entry point sends
  // the current filters to the server instead of a list of ids.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importScope, setImportScope] = useState<ImportScope | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [undoSubmissionId, setUndoSubmissionId] = useState<string | null>(null);

  // Accepting: the students are made, and the responses say Accepted.
  const mayAccept = can(user, 'students');
  const forNewStudents = useMemo(() => isForNewStudents(fields), [fields]);
  const [accepting, setAccepting] = useState<string[] | null>(null);
  const [setupVersion, setSetupVersion] = useState(0);
  const [deleting, setDeleting] = useState<FormSubmission | null>(null);

  // Google Sheet link. `sheetRefreshKey` nudges the status pill to refetch
  // after the modal changes the link.
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [sheetRefreshKey, setSheetRefreshKey] = useState(0);
  // Only rendered once the form has loaded; the fallback just keeps the hook unconditional.
  const sheetTarget = useMemo(
    () => formSheetTarget(form?.formId ?? '', form?.title ?? ''),
    [form?.formId, form?.title],
  );

  // Detail modal
  const [detailSubmission, setDetailSubmission] = useState<FormSubmission | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Answer editing
  const [isEditing, setIsEditing] = useState(false);
  const [editAnswers, setEditAnswers] = useState<Record<string, AnswerValue>>({});
  const [saving, setSaving] = useState(false);

  const submissionFiles = useSubmissionFiles(detailSubmission);

  // The list leaves out the drawing and the signed wording: a signed response is read in full once open.
  const showSubmission = useCallback((sub: FormSubmission) => {
    setDetailSubmission(sub);
    if (!sub.signatures?.length) return;
    registrationService.getSubmission(sub.formId, sub.submissionId)
      .then((res) => setDetailSubmission((d) => (d?.submissionId === sub.submissionId ? res.data : d)))
      .catch(() => showNotification('The signature couldn’t be loaded', 'error'));
  }, [showNotification]);

  const openDetail = (sub: FormSubmission) => {
    showSubmission(sub);
    setIsEditing(false);
    setDetailOpen(true);
  };

  // ?submission=<id>: a link from a spreadsheet or a student's profile opens that response.
  const linkedId = get('submission');
  const linkedFormId = form?.formId;
  useEffect(() => {
    if (!linkedId || !linkedFormId) return;
    let live = true;
    registrationService.getSubmission(linkedFormId, linkedId)
      .then((res) => {
        if (!live) return;
        setDetailSubmission(res.data);
        setIsEditing(false);
        setDetailOpen(true);
      })
      .catch(() => { if (live) showNotification('That submission isn’t here any more', 'error'); });
    return () => { live = false; };
  }, [linkedId, linkedFormId, showNotification]);

  const openOther = (submissionId: string) => {
    if (!form) return;
    setIsEditing(false);
    registrationService.getSubmission(form.formId, submissionId)
      .then((res) => setDetailSubmission(res.data))
      .catch(() => showNotification('That response isn’t here any more', 'error'));
  };

  const closeDetail = () => {
    setDetailOpen(false);
    if (linkedId) setParams({ submission: null });
  };

  // Files, signatures and the payment are never edited here.
  const editableAnswers = (sub: FormSubmission): Record<string, AnswerValue> => ({ ...sub.answers, ...sub.choices, ...sub.guardians });

  const startEditing = () => {
    if (!detailSubmission) return;
    setEditAnswers(editableAnswers(detailSubmission));
    setIsEditing(true);
  };

  // Open the detail modal directly in edit mode (from the Actions column).
  const openDetailEditing = (sub: FormSubmission) => {
    showSubmission(sub);
    setEditAnswers(editableAnswers(sub));
    setIsEditing(true);
    setDetailOpen(true);
  };

  const handleSaveAnswers = async () => {
    if (!detailSubmission) return;
    setSaving(true);
    try {
      const res = await registrationService.updateSubmissionAnswers(
        detailSubmission.submissionId,
        editAnswers
      );
      showSubmission(res.data);
      setIsEditing(false);
      fetchSubmissions();
      showNotification('Submission updated', 'success');
    } catch (err) {
      showNotification((err as Error).message || 'Error updating submission', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Resolve slug → form
  useEffect(() => {
    (async () => {
      try {
        const res = await registrationService.getForms();
        const match = res.data.find((f) => f.slug === slug || f.formId === slug);
        if (!match) {
          showNotification('Form not found', 'error');
          router.push('/admin-panel/forms/submissions');
          return;
        }
        setForm(match);
      } catch {
        showNotification('Error loading form', 'error');
        router.push('/admin-panel/forms/submissions');
      } finally {
        setFormLoading(false);
      }
    })();
  }, [slug, router, showNotification]);

  const loadStatuses = useCallback(async () => {
    try {
      const res = await statusService.getStatuses();
      setStatuses(res.data);
    } catch {
      // The table still works without labels — it falls back to the raw key —
      // so this shouldn't interrupt the page with an error toast.
    }
  }, []);

  useEffect(() => { loadStatuses(); }, [loadStatuses]);

  // Look up a status by the key stored on a submission. Falls back to showing
  // the raw key so a submission is never rendered blank.
  const statusFor = useCallback(
    (key: string) => statuses.find((s) => s.key === key),
    [statuses],
  );

  // Fetch submissions when form or filters change
  const fetchSubmissions = useCallback(async () => {
    if (!form) return;
    setLoading(true);
    try {
      const [subsRes, formRes] = await Promise.all([
        registrationService.getSubmissions(form.formId, filters),
        registrationService.getForm(form.formId),
      ]);
      setSubmissions(subsRes.data);
      setPagination(subsRes.pagination);
      setFields(formRes.data.fields);
      setSeatCounts(formRes.data.seatCounts ?? null);
    } catch {
      showNotification('Error loading submissions', 'error');
    } finally {
      setLoading(false);
    }
  }, [form, filters, showNotification]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  // Selecting rows only makes sense against the rows on screen, so clear the
  // selection whenever the underlying list changes.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [filters.page, filters.limit, filters.status, filters.importState, filters.payment, filters.dateFrom, filters.dateTo]);

  const toggleSelected = (submissionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(submissionId)) next.delete(submissionId);
      else next.add(submissionId);
      return next;
    });
  };

  const allOnPageSelected = submissions.length > 0 && submissions.every((s) => selectedIds.has(s.submissionId));

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      if (allOnPageSelected) {
        const next = new Set(prev);
        submissions.forEach((s) => next.delete(s.submissionId));
        return next;
      }
      return new Set([...prev, ...submissions.map((s) => s.submissionId)]);
    });
  };

  // Bulk: exactly the ticked rows.
  const openImportSelected = () => {
    setImportScope({ mode: 'selected', submissionIds: [...selectedIds] });
    setImportOpen(true);
  };

  // Batch: everything the current filters match, resolved server-side using the
  // same query builder the list itself uses.
  const openImportFiltered = () => {
    setImportScope({
      mode: 'filtered',
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      fieldFilters: filters.fieldFilters,
      importState: filters.importState,
      paymentState: filters.payment,
      sorts: filters.sorts,
    });
    setImportOpen(true);
  };

  const handleStatusChange = async (submissionId: string, status: string) => {
    try {
      await registrationService.updateSubmissionStatus(submissionId, status);
      fetchSubmissions();
    } catch {
      showNotification('Error updating status', 'error');
    }
  };

  // Picking Accepted on an application offers the rest of it: the student, their family, their classes.
  const pickStatus = (sub: FormSubmission, status: string) => {
    if (status === 'accepted' && mayAccept && forNewStudents && !sub.importedStudentId) setAccepting([sub.submissionId]);
    else void handleStatusChange(sub.submissionId, status);
  };

  const totalPages = Math.ceil(pagination.total / pagination.limit);

  // Renders an editable input for a field while in edit mode. Mirrors the
  // field-type branching used in PublicForm/FormField.tsx.
  const renderEditField = (field: FormField) => {
    if (field.fieldType === 'checkbox') {
      const current = editAnswers[field.fieldId];
      const ticked = Array.isArray(current) ? (current as string[]) : current === 'Yes' ? ['Yes'] : [];
      const set = (v: AnswerValue) => setEditAnswers((prev) => ({ ...prev, [field.fieldId]: v }));
      return <TickBoxes field={field} value={ticked} onChange={(v) => set(field.options?.length ? v : v.length ? 'Yes' : 'No')} />;
    }
    if (field.fieldType === 'guardians') {
      const people = editAnswers[field.fieldId];
      return (
        <GuardiansField
          idBase={`edit-${field.fieldId}`}
          value={Array.isArray(people) ? (people as Guardian[]) : []}
          onChange={(v) => setEditAnswers((prev) => ({ ...prev, [field.fieldId]: v }))}
        />
      );
    }
    const value = String(editAnswers[field.fieldId] ?? '');
    const onChange = (v: string) =>
      setEditAnswers((prev) => ({ ...prev, [field.fieldId]: v }));
    const inputClass =
      'w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-colors';

    if (field.fieldType === 'textarea') {
      return (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} resize-y`}
        />
      );
    }

    if (field.fieldType === 'select' || field.fieldType === 'radio') {
      return (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
          <option value="">— No answer —</option>
          {field.options?.map((opt, i) => (
            <option key={i} value={opt}>{opt}</option>
          ))}
        </select>
      );
    }

    const inputType =
      field.fieldType === 'date' ? 'date'
      : field.fieldType === 'email' || /email/i.test(field.label) ? 'email'
      : field.fieldType === 'phone' ? 'tel'
      : 'text';

    return (
      <input
        type={inputType}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    );
  };

  // Loading state while resolving slug
  if (formLoading) {
    return (
      <>
        <Navbar />
        <Sidebar />
        <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
          <div className="p-6 lg:p-8 max-w-6xl mx-auto">
            <div className="text-center py-20 text-slate-400">
              <div className="animate-spin h-8 w-8 border-2 border-cyan-500 border-t-transparent rounded-full mx-auto mb-3" />
              <p className="text-sm">Loading...</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (!form) return null;

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title={form.title}
          meta={`${pagination.total} submission${pagination.total !== 1 ? 's' : ''}`}
          back={<HeaderBack to="/admin-panel/forms/submissions">Form Submissions</HeaderBack>}
          actions={(
            <>
              <SheetSyncStatus target={sheetTarget} refreshKey={sheetRefreshKey} onOpenSettings={() => setSheetModalOpen(true)} />
              <Link href="/admin-panel/forms/statuses" className={headerButton} title="Add or rename submission statuses">
                <TagIcon className="h-4 w-4" />
                Statuses
              </Link>
              {finance && paymentConfig && (
                <button
                  type="button"
                  onClick={() => { setOfficeKey((k) => k + 1); setOfficeOpen(true); }}
                  className={headerButton}
                  title="Record cash or a cheque for a student whose family didn’t fill in the form"
                >
                  <BanknotesIcon className="h-4 w-4" />
                  Record a payment
                </button>
              )}
              <button type="button" onClick={() => setMappingOpen(true)} className={headerButton} title="Choose which form questions map to which student fields">
                <Cog6ToothIcon className="h-4 w-4" />
                Import setup
              </button>
              <ExportButton formId={form.formId} filters={filters} />
            </>
          )}
          primary={(
            <button
              type="button"
              onClick={openImportFiltered}
              disabled={pagination.total === 0}
              className={headerPrimary}
              title="Import every submission matching the current filters"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              Import all {pagination.total > 0 ? `(${pagination.total})` : ''}
            </button>
          )}
        />
        <div className={PAGE_BODY}>
          <div className="mb-3 empty:hidden">
            <FilterSummaryChip
              fieldFilters={filters.fieldFilters || []}
              fields={fields}
              total={pagination.total}
              onClear={() => updateFilters({ ...filters, fieldFilters: [], page: 1 })}
            />
          </div>

          <SeatsPanel counts={seatCounts} />

          {/* Filters + Sort */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col gap-4">
            <SubmissionFiltersComponent
              filters={filters}
              onChange={updateFilters}
              statuses={statuses}
              paymentOptions={hasPaymentField ? paymentFilterOptions(finance) : null}
            />

            <div className="flex flex-col lg:flex-row lg:items-start gap-6 border-t border-slate-100 pt-4">
              <div className="lg:w-1/2">
                <SortControls
                  fields={fields}
                  sorts={filters.sorts || []}
                  onChange={(sorts) => updateFilters({ ...filters, sorts, page: 1 })}
                />
              </div>
              <div className="lg:w-1/2 lg:border-l lg:border-slate-100 lg:pl-6">
                <FieldValueFilters
                  fields={fields}
                  fieldFilters={filters.fieldFilters || []}
                  onChange={(fieldFilters) => updateFilters({ ...filters, fieldFilters, page: 1 })}
                />
              </div>
            </div>
          </div>

          {/* Loading */}
          {loading && (
            <div className="text-center py-12 text-slate-400">
              <div className="animate-spin h-6 w-6 border-2 border-cyan-500 border-t-transparent rounded-full mx-auto mb-2" />
              <p className="text-sm">Loading submissions...</p>
            </div>
          )}

          {/* Empty */}
          {!loading && submissions.length === 0 && (
            <div className="text-center py-16">
              <InboxStackIcon className="w-14 h-14 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-slate-700 mb-1">No submissions found</h3>
              <p className="text-sm text-slate-500">
                {filters.status || filters.dateFrom || filters.dateTo ||
                 (filters.importState && filters.importState !== 'all') ||
                 (filters.fieldFilters?.some((f) => f.values.length > 0))
                  ? 'Try adjusting your filters.'
                  : 'Submissions will appear here once parents fill out this form.'}
              </p>
            </div>
          )}

          {/* Bulk import bar — only while rows are selected */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 bg-cyan-50 border border-cyan-200 rounded-xl">
              <p className="text-sm text-cyan-900">
                <span className="font-semibold">{selectedIds.size}</span>{' '}
                submission{selectedIds.size === 1 ? '' : 's'} selected
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-sm text-cyan-700 hover:text-cyan-900 font-medium transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  onClick={openImportSelected}
                  className="flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-1.5 text-sm font-medium text-cyan-800 transition-colors hover:bg-cyan-100 cursor-pointer"
                >
                  <ArrowDownTrayIcon className="w-4 h-4" />
                  Import only
                </button>
                {mayAccept && (
                  <button
                    onClick={() => setAccepting([...selectedIds])}
                    disabled={selectedIds.size > ACCEPT_AT_ONCE}
                    title={selectedIds.size > ACCEPT_AT_ONCE ? `Up to ${ACCEPT_AT_ONCE} at a time` : undefined}
                    className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-strong cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <UserPlusIcon className="h-4 w-4" />
                    Accept {selectedIds.size}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Table */}
          {!loading && submissions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80">
                      <th className="w-10 px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={allOnPageSelected}
                          onChange={toggleSelectAllOnPage}
                          title="Select all on this page"
                          className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                        />
                      </th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-slate-500">Date</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-slate-500">Status</th>
                      <th className="text-left px-5 py-3.5 text-xs font-semibold text-slate-500">Imported</th>
                      {hasLinkedStudents && (
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-slate-500">For</th>
                      )}
                      {hasPaymentField && (
                        <th className="text-left px-5 py-3.5 text-xs font-semibold text-slate-500">Payment</th>
                      )}
                      {displayedFields.map((f) => {
                        const sortInfo = sortByField.get(f.fieldId);
                        const isSorted = !!sortInfo;
                        return (
                          <th
                            key={f.fieldId}
                            className={`text-left px-5 py-3.5 text-xs font-semibold truncate max-w-[200px] ${isSorted ? 'text-cyan-700 bg-cyan-50/40' : 'text-slate-500'}`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {f.label}
                              {sortInfo && (
                                <span className="inline-flex items-center gap-0.5">
                                  {sortInfo.dir === 'desc'
                                    ? <ArrowDownIcon className="w-3 h-3" />
                                    : <ArrowUpIcon className="w-3 h-3" />}
                                  {showSortLevels && <span className="text-[10px]">{sortInfo.level}</span>}
                                </span>
                              )}
                            </span>
                          </th>
                        );
                      })}
                      <th className="text-right px-5 py-3.5 text-xs font-semibold text-slate-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr
                        key={sub.submissionId}
                        onClick={() => openDetail(sub)}
                        className={`border-b border-slate-50 hover:bg-cyan-50/30 cursor-pointer transition-colors ${
                          selectedIds.has(sub.submissionId) ? 'bg-cyan-50/50' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(sub.submissionId)}
                            onChange={() => toggleSelected(sub.submissionId)}
                            className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                          {new Date(sub.submittedAt).toLocaleDateString('en-CA')}
                          {familyLine(sub.family) && (
                            <span title={familyLine(sub.family)!} className="mt-0.5 block max-w-[12rem] truncate text-xs text-slate-500">{familyLine(sub.family)}</span>
                          )}
                          {sub.enteredByName && (
                            <span
                              title={`Entered by ${sub.enteredByName}`}
                              className="mt-1 block w-fit rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                            >
                              Entered by the office
                            </span>
                          )}
                          {sub.signatures?.some((s) => s.changedAnswers.length > 0) && (
                            <span className="mt-1 block w-fit rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              Changed after signing
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            value={sub.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => { e.stopPropagation(); pickStatus(sub, e.target.value); }}
                            className={`text-xs font-medium px-2.5 py-1 rounded-full border-0 cursor-pointer ${statusBadgeClass(statusFor(sub.status)?.color)}`}
                          >
                            {/* A submission can hold a status an admin has since
                                deleted from the list; keep it selectable rather
                                than silently showing the wrong one. */}
                            {!statusFor(sub.status) && (
                              <option value={sub.status}>{sub.status}</option>
                            )}
                            {statuses.map((st) => (
                              <option key={st.statusId} value={st.key}>{st.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-5 py-3.5">
                          <ImportedBadge
                            submission={sub}
                            onUndo={(s) => setUndoSubmissionId(s.submissionId)}
                          />
                        </td>
                        {hasLinkedStudents && (
                          <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                            {sub.studentName ? (
                              <>{sub.studentName}<span className="ml-1 text-xs text-slate-400">{gradeLabel(sub.studentGrade)}</span></>
                            ) : <span className="text-slate-300">—</span>}
                          </td>
                        )}
                        {hasPaymentField && (
                          <td className="px-5 py-3.5 whitespace-nowrap" onClick={(e) => { if (finance && sub.payment) { e.stopPropagation(); setChargeOpen(sub.payment.chargeId); } }}>
                            {sub.payment ? (
                              <span className={`inline-flex items-center gap-2 ${finance ? 'cursor-pointer hover:opacity-80' : ''}`} title={finance ? 'Open this payment' : undefined}>
                                <PaymentChip status={sub.payment.status} offline={sub.payment.chosenMethod === 'offline'} disputeStatus={sub.payment.disputeStatus} />
                                <span className="text-xs tabular-nums text-slate-600">{formatCents(sub.payment.amountCents)}</span>
                                {sub.payment.lastPayment && <span className="text-xs text-slate-400">{paidWith(sub.payment.lastPayment)}</span>}
                                {sub.family?.paidWith && <span className="text-xs text-slate-500">same payment as {sub.family.others.find((o) => o.submissionId === sub.family?.paidWith)?.name ?? 'the first child'}</span>}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">Nothing to pay</span>
                            )}
                          </td>
                        )}
                        {displayedFields.map((f) => {
                          const isSorted = sortByField.has(f.fieldId);
                          return (
                            <td
                              key={f.fieldId}
                              className={`px-5 py-3.5 truncate max-w-[200px] ${isSorted ? 'bg-cyan-50/40 text-slate-900 font-medium' : 'text-slate-600'}`}
                            >
                              {sub.answers[f.fieldId] || '—'}
                            </td>
                          );
                        })}
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={(e) => { e.stopPropagation(); openDetail(sub); }}
                              title="View"
                              className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors"
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); openDetailEditing(sub); }}
                              title="Edit"
                              className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors"
                            >
                              <PencilIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setDeleting(sub); }}
                              title="Delete"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination + page size */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 border-t border-slate-100 bg-slate-50/50">
                {/* Page size selector */}
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <span>Show</span>
                  <select
                    value={filters.limit || 25}
                    onChange={(e) => updateFilters({ ...filters, limit: parseInt(e.target.value, 10), page: 1 })}
                    className="px-2 py-1 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-500 bg-white"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={250}>250</option>
                    <option value={500}>500</option>
                  </select>
                  <span>per page</span>
                  <span className="hidden sm:inline text-slate-400">·</span>
                  <span className="hidden sm:inline">
                    Showing {Math.min(((filters.page || 1) - 1) * (filters.limit || 25) + 1, pagination.total)}–
                    {Math.min((filters.page || 1) * (filters.limit || 25), pagination.total)} of {pagination.total}
                  </span>
                </div>

                {/* Page navigation */}
                {totalPages > 1 && (
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => updateFilters({ ...filters, page: (filters.page || 1) - 1 })}
                      disabled={(filters.page || 1) <= 1}
                      className="flex items-center gap-1 text-sm text-slate-600 hover:text-cyan-600 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeftIcon className="w-4 h-4" /> Previous
                    </button>
                    <span className="text-sm text-slate-500">
                      Page {filters.page || 1} of {totalPages}
                    </span>
                    <button
                      onClick={() => updateFilters({ ...filters, page: (filters.page || 1) + 1 })}
                      disabled={(filters.page || 1) >= totalPages}
                      className="flex items-center gap-1 text-sm text-slate-600 hover:text-cyan-600 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
                    >
                      Next <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Google Sheet link */}
      <LinkSheetModal
        target={sheetTarget}
        isOpen={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        onChanged={() => setSheetRefreshKey((k) => k + 1)}
      />

      {/* Accept, under the import setup it can open */}
      <AcceptDialog
        formId={form.formId}
        submissionIds={accepting}
        setupVersion={setupVersion}
        onClose={() => setAccepting(null)}
        onAccepted={() => { setSelectedIds(new Set()); closeDetail(); fetchSubmissions(); }}
        onSetUp={() => setMappingOpen(true)}
      />

      <DeleteResponseModal
        submission={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          setDeleting(null);
          closeDetail();
          setDetailSubmission(null);
          fetchSubmissions();
          showNotification('Response deleted', 'success');
        }}
      />

      {/* Import field mapping */}
      <Modal
        isOpen={mappingOpen}
        onClose={() => setMappingOpen(false)}
        title="Student import mapping"
        size="2xl"
      >
        {mappingOpen && (
          <FieldMappingEditor
            formId={form.formId}
            onSaved={() => { setMappingOpen(false); setSetupVersion((v) => v + 1); }}
            onCancel={() => setMappingOpen(false)}
          />
        )}
      </Modal>

      {/* Import preview + run */}
      <ImportPreviewModal
        formId={form.formId}
        scope={importScope}
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => { setSelectedIds(new Set()); fetchSubmissions(); }}
        onConfigureMapping={() => setMappingOpen(true)}
      />

      {/* Undo a previous import */}
      <UndoImportModal
        submissionId={undoSubmissionId}
        isOpen={!!undoSubmissionId}
        onClose={() => setUndoSubmissionId(null)}
        onUndone={fetchSubmissions}
      />

      {/* Cash for a student who never submitted the form */}
      {finance && paymentConfig && (
        <OfficePaymentModal
          key={officeKey}
          isOpen={officeOpen}
          formId={form.formId}
          formTitle={form.title}
          config={paymentConfig}
          onClose={() => setOfficeOpen(false)}
          onRecorded={() => { setOfficeOpen(false); fetchSubmissions(); }}
          onOpenCharge={(chargeId) => { setOfficeOpen(false); setChargeOpen(chargeId); }}
        />
      )}

      {/* Detail Modal */}
      <ChargeDetailModal
        chargeId={chargeOpen}
        taxContext={fieldHasTax(paymentConfig)}
        onClose={() => setChargeOpen(null)}
        onChanged={(c) => {
          fetchSubmissions();
          setDetailSubmission((d) => (d && d.payment && d.payment.chargeId === c.chargeId
            ? {
                ...d,
                studentId: c.studentId, studentName: c.studentName, studentGrade: c.studentGrade,
                payment: { ...d.payment, status: c.status, amountPaidCents: c.amountPaidCents, amountRefundedCents: c.amountRefundedCents },
              }
            : d));
        }}
      />

      <Modal isOpen={detailOpen} onClose={closeDetail} title="Submission Detail" size="lg">
        {detailSubmission && (
          <div className="flex flex-col">
            <div className="space-y-4 px-6 py-4">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>
                Submitted: {new Date(detailSubmission.submittedAt).toLocaleString('en-CA')}
                {detailSubmission.enteredByName && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    Entered by the office · {detailSubmission.enteredByName}
                  </span>
                )}
              </span>
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusBadgeClass(statusFor(detailSubmission.status)?.color)}`}>
                {statusFor(detailSubmission.status)?.label || detailSubmission.status}
              </span>
            </div>

            {detailSubmission.studentName && (
              <p className="flex items-center gap-2 text-sm text-slate-700">
                <span className="text-xs font-semibold text-slate-500">For</span>
                <span className="font-medium text-slate-900">{detailSubmission.studentName}</span>
                {detailSubmission.studentGrade && <span className="text-slate-500">{gradeLabel(detailSubmission.studentGrade)}</span>}
              </p>
            )}

            {detailSubmission.family && detailSubmission.family.others.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                <span className="text-xs font-semibold text-slate-500">On the same form</span>
                {detailSubmission.family.others.map((o) => (
                  <button key={o.submissionId} type="button" onClick={() => openOther(o.submissionId)} className="cursor-pointer font-medium text-cyan-700 hover:underline">
                    {o.name}<span className="ml-1 font-normal text-slate-500">{statusFor(o.status)?.label ?? o.status}</span>
                  </button>
                ))}
              </div>
            )}

            {detailSubmission.payment && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2 text-sm text-slate-700">
                  <PaymentChip status={detailSubmission.payment.status} offline={detailSubmission.payment.chosenMethod === 'offline'} disputeStatus={detailSubmission.payment.disputeStatus} />
                  <span className="tabular-nums">{formatCents(detailSubmission.payment.amountPaidCents)} of {formatCents(detailSubmission.payment.amountCents)} paid</span>
                  {detailSubmission.payment.lastPayment && <span className="text-slate-400">· {paidWith(detailSubmission.payment.lastPayment)}</span>}
                </div>
                {finance && (
                  <button
                    type="button"
                    onClick={() => setChargeOpen(detailSubmission.payment!.chargeId)}
                    className="text-sm font-medium text-cyan-700 hover:text-cyan-800"
                  >
                    Open payment
                  </button>
                )}
              </div>
            )}

            <ChangedAfterSigning submission={detailSubmission} />
            {isEditing && Boolean(detailSubmission.signatures?.length) && (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                This response is signed. The signature stays as it is, and anything you change here is marked as changed after signing.
              </p>
            )}
            {isEditing && detailSubmission.family && (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">What you change here is for this child only. The other children on the form keep their answers.</p>
            )}
            <DownloadAllButton submission={detailSubmission} />

            <div className="divide-y divide-slate-100">
              {fields.map((field) => (
                <div key={field.fieldId} className="py-3">
                  <p className="text-xs font-semibold text-slate-500 mb-1">
                    {field.label}
                    {field.isRequired && <span className="text-rose-500 ml-1">*</span>}
                  </p>
                  {field.fieldType === 'file' ? (
                    <FileList
                      files={(detailSubmission.files ?? []).filter((f) => f.fieldId === field.fieldId)}
                      onView={submissionFiles.view}
                      onSave={submissionFiles.save}
                    />
                  ) : field.fieldType === 'signature' ? (
                    detailSubmission.signatures?.filter((s) => s.fieldId === field.fieldId).map((s) => <SignatureCard key={s.signatureId} signature={s} />)[0]
                      ?? <p className="text-sm italic text-slate-400">Not signed</p>
                  ) : isEditing && field.fieldType !== 'payment' ? (
                    renderEditField(field)
                  ) : detailSubmission.guardians?.[field.fieldId]?.length ? (
                    <ul className="space-y-2 text-sm text-slate-900">
                      {detailSubmission.guardians[field.fieldId].map((g, i) => (
                        <li key={i}>
                          <bdi className="font-medium">{g.name}</bdi>{g.relation && <span className="text-slate-500"> · {g.relation}</span>}
                          <span className="block break-words text-slate-600">{[g.email, g.phone].filter(Boolean).join(' · ')}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-900">
                      {detailSubmission.answers[field.fieldId] || <span className="text-slate-400 italic">No answer</span>}
                    </p>
                  )}
                </div>
              ))}
              {/* What a family sent to a question the form no longer asks. */}
              {fromRemovedFields(detailSubmission.files ?? [], fields).map((group) => (
                <div key={group.fieldId} className="py-3">
                  <p className="mb-1 text-xs font-semibold text-slate-500">{group.label} <span className="font-normal normal-case">(no longer on the form)</span></p>
                  <FileList files={group.rows} onView={submissionFiles.view} onSave={submissionFiles.save} />
                </div>
              ))}
              {fromRemovedFields(detailSubmission.signatures ?? [], fields).map((group) => (
                <div key={group.fieldId} className="py-3">
                  <p className="mb-1 text-xs font-semibold text-slate-500">{group.label} <span className="font-normal normal-case">(no longer on the form)</span></p>
                  <SignatureCard signature={group.rows[0]} />
                </div>
              ))}
            </div>
            </div>

            <div className="sticky -bottom-px bg-white px-6 py-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
              {isEditing ? (
                <>
                  <span />
                  <div className="flex gap-2">
                    <button
                      onClick={() => setIsEditing(false)}
                      disabled={saving}
                      className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveAnswers}
                      disabled={saving}
                      className="px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-strong rounded-lg transition-colors disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setDeleting(detailSubmission)}
                    className="mr-auto px-4 py-2 text-sm font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    Delete
                  </button>
                  <div className="contents">
                    <button
                      onClick={startEditing}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors"
                    >
                      <PencilIcon className="w-4 h-4" /> Edit
                    </button>
                    {detailSubmission.status === 'new' && statusFor('reviewed') && (
                      <button
                        onClick={() => {
                          handleStatusChange(detailSubmission.submissionId, 'reviewed');
                          closeDetail();
                        }}
                        className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                          mayAccept && forNewStudents ? 'text-emerald-700 hover:bg-emerald-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        Mark as {statusFor('reviewed')!.label}
                      </button>
                    )}
                    {mayAccept && forNewStudents && !detailSubmission.importedStudentId && (
                      <button
                        onClick={() => setAccepting([detailSubmission.submissionId])}
                        className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-strong cursor-pointer"
                      >
                        <UserPlusIcon className="h-4 w-4" /> Accept
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>
      {submissionFiles.viewer}
    </>
  );
}

export default function FormSubmissionsPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <FormSubmissionsContent />
    </Suspense>
  );
}
