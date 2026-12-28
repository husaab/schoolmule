'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import BackLink from '@/components/shared/BackLink'
import { useParams, useRouter } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { useNotificationStore } from '@/store/useNotificationStore'
import {
  evaluateStudentView,
  downloadStudentViewCsv,
  downloadStudentViewCertificates } from '@/services/studentViewService'
import type { CertificatePrintOptions, EvaluatedStudent, StudentViewPayload } from '@/services/types/studentView'
import {
    ArrowDownTrayIcon,
  DocumentTextIcon,
  DocumentArrowDownIcon,
  DocumentDuplicateIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
  LockClosedIcon,
  UsersIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  EnvelopeIcon,
  EyeIcon,
  PaintBrushIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { useUserStore } from '@/store/useUserStore'
import { can, canManageAllStudentViews } from '@/lib/permissions'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import EmailCertificatesModal from '@/components/student-views/email/EmailCertificatesModal'
import SingleEmailCertificateModal from '@/components/student-views/email/SingleEmailCertificateModal'
import CertificatesModal from '@/components/student-views/CertificatesModal'
import CertificatePreviewModal from '@/components/student-views/CertificatePreviewModal'
import Modal from '@/components/shared/modal'
import { ModalBody } from '@/components/shared/modalKit'
import { listCertificateTemplates } from '@/services/certificateTemplateService'
import type { CertificateTemplateList } from '@/services/types/certificateTemplate'
import PageHeader, { PAGE, PAGE_BODY, headerBack, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import KebabMenu from '@/components/classes/shared/KebabMenu'

export default function StudentViewDetailPage() {
  const { viewId } = useParams<{ viewId: string }>()
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [view, setView] = useState<StudentViewPayload | null>(null)
  const [students, setStudents] = useState<EvaluatedStudent[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [downloadingStudentId, setDownloadingStudentId] = useState<string | null>(null)
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [certificatesOpen, setCertificatesOpen] = useState(false)
  // The student whose certificate is shown on the page.
  const [previewStudent, setPreviewStudent] = useState<EvaluatedStudent | null>(null)
  // When the list was worked out, and whether a Refresh is under way.
  const [evaluatedAt, setEvaluatedAt] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  // The school's certificate templates: which one this view prints with, by name.
  const [certificates, setCertificates] = useState<CertificateTemplateList | null>(null)
  const [certificateChoice, setCertificateChoice] = useState(false)
  useEffect(() => {
    listCertificateTemplates()
      .then(setCertificates)
      .catch(() => setCertificates(null))
  }, [])
  // The template and paper picked in the Certificates window, for the email step.
  const [emailPrint, setEmailPrint] = useState<CertificatePrintOptions | undefined>(undefined)
  const [emailStudentTarget, setEmailStudentTarget] = useState<EvaluatedStudent | null>(null)

  useEffect(() => {
    if (!viewId) return
    setLoading(true)
    evaluateStudentView(viewId)
      .then((r) => {
        setView(r.data.view)
        setStudents(r.data.students)
        setEvaluatedAt(r.data.evaluatedAt ?? null)
        setSelected(new Set(r.data.students.map((s) => s.studentId)))
      })
      .catch(() => showNotification('Failed to evaluate view', 'error'))
      .finally(() => setLoading(false))
  }, [viewId, showNotification, selectedYearId]) // refetch when the selected school year changes

  // Work the list out again from today's grades. The page stays as it is
  // while that runs; whoever was unticked stays unticked.
  const refresh = useCallback(async () => {
    if (!viewId || refreshing) return
    setRefreshing(true)
    try {
      const r = await evaluateStudentView(viewId, { fresh: true })
      const before = new Set(students.map((s) => s.studentId))
      setView(r.data.view)
      setStudents(r.data.students)
      setEvaluatedAt(r.data.evaluatedAt ?? null)
      setSelected((old) => new Set(r.data.students.filter((s) => !before.has(s.studentId) || old.has(s.studentId)).map((s) => s.studentId)))
    } catch {
      showNotification('The list could not be refreshed', 'error')
    } finally {
      setRefreshing(false)
    }
  }, [viewId, refreshing, students, showNotification])

  const toggleSelect = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }
  const selectAll = () => setSelected(new Set(students.map((s) => s.studentId)))
  const clearAll = () => setSelected(new Set())

  const handleCsv = async () => {
    if (!view) return
    setBusy(true)
    try {
      await downloadStudentViewCsv(view.viewId, view.name.replace(/\s+/g, '_'))
    } catch {
      showNotification('CSV download failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleSingleCertificate = async (s: EvaluatedStudent) => {
    if (!view) return
    setDownloadingStudentId(s.studentId)
    try {
      const safeStudent = s.studentName.replace(/\s+/g, '_')
      const safeView = view.name.replace(/\s+/g, '_')
      await downloadStudentViewCertificates(
        view.viewId,
        [s.studentId],
        `${safeView}_${safeStudent}`,
      )
    } catch {
      showNotification('Certificate download failed', 'error')
    } finally {
      setDownloadingStudentId(null)
    }
  }

  const handleCertificates = async (print: CertificatePrintOptions) => {
    if (!view) return
    const ids = Array.from(selected)
    if (ids.length === 0) {
      showNotification('Select at least one student', 'error')
      return
    }
    setBusy(true)
    try {
      await downloadStudentViewCertificates(view.viewId, ids, view.name.replace(/\s+/g, '_'), print)
    } catch {
      showNotification('Certificate generation failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <>
        <Navbar />
        <Sidebar />
        <main className={PAGE}>
          <PageHeader title="Student Views" />
          <div className="flex flex-col items-center justify-center py-32">
            <Spinner size="lg" />
            <p className="mt-6 text-sm text-slate-500">Evaluating view…</p>
            <p className="mt-1 text-xs text-slate-500">This can take a few seconds for large schools.</p>
          </div>
        </main>
      </>
    )
  }

  if (!view) {
    return (
      <>
        <Navbar />
        <Sidebar />
        <main className={PAGE}>
          <PageHeader title="Student Views" />
          <p className={`${PAGE_BODY} text-sm text-slate-500`}>View not found.</p>
        </main>
      </>
    )
  }

  // Admins with `students` can edit system views; everyone else can only edit views they own.
  const canEdit =
    (!view.isSystem && view.ownerUserId === user?.id) ||
    (view.isSystem && canManageAllStudentViews(user))
  // Whoever designs certificates gets a way to the design from every view.
  const canDesign = can(user, 'school_setup')
  // The certificate this view prints with: its own, else the school's default, else the built-in design.
  const ownTemplate = certificates?.templates.find((t) => t.templateId === view.certificateTemplateId) ?? null
  const defaultTemplate = certificates?.templates.find((t) => t.isDefault) ?? null
  const certificateLine = !certificates
    ? null
    : ownTemplate
      ? `Certificate: ${ownTemplate.name}`
      : `Certificate: ${defaultTemplate ? defaultTemplate.name : 'Built-in design'} (school default)`
  const ownCertificateHref = `/admin-panel/certificate-templates/new?forView=${encodeURIComponent(view.viewId)}&viewName=${encodeURIComponent(view.name)}${
    defaultTemplate ? `&from=${encodeURIComponent(defaultTemplate.templateId)}` : ''
  }`

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader
          title={view.name}
          meta={view.isSystem ? <Badge icon={ShieldCheckIcon} label="System" tone="amber" />
            : view.isShared ? <Badge icon={UsersIcon} label="Shared" tone="cyan" />
            : <Badge icon={LockClosedIcon} label="Private" tone="slate" />}
          back={<BackLink to="/student-views" className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" /> Student Views</BackLink>}
          actions={(
            <>
              <KebabMenu
                label="More for this view"
                triggerText="More"
                width={200}
                className="!h-10 bg-fill !text-slate-900 hover:!bg-slate-200 lg:!h-9"
                items={[
                  { key: 'csv', label: 'Export CSV', icon: ArrowDownTrayIcon, onSelect: () => { if (!busy) void handleCsv() } },
                  { key: 'duplicate', label: 'Duplicate', icon: DocumentDuplicateIcon, onSelect: () => router.push(`/student-views/new?duplicateFrom=${encodeURIComponent(view.viewId)}`) },
                  ...(canEdit ? [{ key: 'edit', label: 'Edit view', icon: PencilSquareIcon, onSelect: () => router.push(`/student-views/${view.viewId}/edit`) }] : []),
                  ...(canDesign ? [{ key: 'certificate', label: 'Edit certificate', icon: PaintBrushIcon, onSelect: () => (ownTemplate ? router.push(`/admin-panel/certificate-templates/${ownTemplate.templateId}`) : setCertificateChoice(true)) }] : []),
                ]}
              />
              <button type="button" onClick={() => setCertificatesOpen(true)} disabled={busy || selected.size === 0} className={headerButton}>
                <DocumentTextIcon className="h-4 w-4" />
                Certificates ({selected.size})
              </button>
            </>
          )}
          primary={(
            <button
              type="button"
              onClick={() => {
                if (selected.size === 0) {
                  showNotification('Select at least one student', 'error')
                  return
                }
                setEmailPrint(undefined)
                setEmailModalOpen(true)
              }}
              disabled={busy || selected.size === 0}
              className={headerPrimary}
            >
              <EnvelopeIcon className="h-4 w-4" />
              Email Parents ({selected.size})
            </button>
          )}
        />
        <div className={PAGE_BODY}>
          <div className="mb-5 text-sm text-slate-500">
            {view.description && <p className="max-w-[68ch] text-slate-600">{view.description}</p>}
            <p className="mt-0.5">
              ≥{view.criteria.thresholdPercent}% · {view.criteria.aggregationMode.replace('_', ' ')} ·{' '}
              {view.criteria.termScope.replace('_', ' ')}
              {certificateLine && ` · ${certificateLine}`}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50">
              <div className="text-sm text-slate-600">
                <span className="font-semibold text-slate-900">{students.length}</span> students match
                {evaluatedAt && (
                  <span className="ml-2 text-xs text-slate-400">
                    as of {new Date(evaluatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs">
                <button
                  onClick={refresh}
                  disabled={refreshing}
                  title="Work the list out again from the latest grades"
                  className="inline-flex items-center gap-1 text-cyan-700 hover:underline disabled:opacity-60 disabled:no-underline"
                >
                  <ArrowPathIcon className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  {refreshing ? 'Refreshing' : 'Refresh'}
                </button>
                <button onClick={selectAll} className="text-cyan-700 hover:underline">
                  Select all
                </button>
                <button onClick={clearAll} className="text-slate-500 hover:underline">
                  Clear
                </button>
              </div>
            </div>
            {students.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No students currently match these criteria.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr className="text-left text-xs text-slate-500">
                    <th className="px-5 py-2 w-10"></th>
                    <th className="px-5 py-2">Name</th>
                    <th className="px-5 py-2">Grade</th>
                    <th className="px-5 py-2 text-right">Metric</th>
                    <th className="px-5 py-2 w-32"></th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => {
                    const isDownloading = downloadingStudentId === s.studentId
                    return (
                      <tr key={s.studentId} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="px-5 py-2">
                          <input
                            type="checkbox"
                            checked={selected.has(s.studentId)}
                            onChange={() => toggleSelect(s.studentId)}
                            className="rounded text-cyan-600"
                          />
                        </td>
                        <td className="px-5 py-2 font-medium text-slate-900">{s.studentName}</td>
                        <td className="px-5 py-2 text-slate-600">{s.grade}</td>
                        <td className="px-5 py-2 text-right text-slate-700">
                          {s.displayMetric == null ? '—' : `${s.displayMetric.toFixed(1)}%`}
                        </td>
                        <td className="px-5 py-2 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              onClick={() => setPreviewStudent(s)}
                              title="Preview this student's certificate"
                              aria-label={`Preview ${s.studentName}'s certificate`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 cursor-pointer hover:bg-cyan-50 hover:text-cyan-700"
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEmailStudentTarget(s)}
                              disabled={busy}
                              title="Email this student's certificate to a parent"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 cursor-pointer hover:bg-cyan-50 hover:text-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <EnvelopeIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleSingleCertificate(s)}
                              disabled={isDownloading || busy}
                              title="Download this student's certificate"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 cursor-pointer hover:bg-cyan-50 hover:text-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isDownloading ? (
                                <Spinner size="sm" />
                              ) : (
                                <DocumentArrowDownIcon className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      <CertificatesModal
        isOpen={certificatesOpen}
        onClose={() => setCertificatesOpen(false)}
        view={view}
        students={students.filter((s) => selected.has(s.studentId))}
        canEdit={canEdit}
        busy={busy}
        onDownload={handleCertificates}
        onEmail={(print) => {
          setEmailPrint(print)
          setCertificatesOpen(false)
          setEmailModalOpen(true)
        }}
        onRemembered={(templateId) => setView((v) => (v ? { ...v, certificateTemplateId: templateId } : v))}
      />

      <Modal isOpen={certificateChoice} onClose={() => setCertificateChoice(false)} title="Edit certificate" size="md" closeOnEscape>
        <ModalBody>
          <p className="text-sm text-slate-600">
            {view.name} prints the school&apos;s default certificate{defaultTemplate ? `, ${defaultTemplate.name}` : ''}. Which do you want to change?
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Link
              href={ownCertificateHref}
              className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-left transition-colors hover:border-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            >
              <span className="block text-sm font-semibold text-cyan-800">Design one just for this view</span>
              <span className="block text-xs text-cyan-900/70">
                Starts as a copy of the default. Saving it makes {view.name} print with it; other views keep the default.
              </span>
            </Link>
            <Link
              href={defaultTemplate ? `/admin-panel/certificate-templates/${defaultTemplate.templateId}` : '/admin-panel/certificate-templates'}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            >
              <span className="block text-sm font-semibold text-slate-900">Change the school&apos;s default</span>
              <span className="block text-xs text-slate-500">Every view that hasn&apos;t picked its own certificate changes with it.</span>
            </Link>
          </div>
        </ModalBody>
      </Modal>

      <CertificatePreviewModal
        student={previewStudent}
        view={view}
        onClose={() => setPreviewStudent(null)}
        downloading={!!previewStudent && downloadingStudentId === previewStudent.studentId}
        onDownload={handleSingleCertificate}
        onEmail={(s) => {
          setPreviewStudent(null)
          setEmailStudentTarget(s)
        }}
      />

      <EmailCertificatesModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        viewId={view.viewId}
        viewName={view.name}
        students={students.filter((s) => selected.has(s.studentId))}
        print={emailPrint}
      />

      {emailStudentTarget && (
        <SingleEmailCertificateModal
          isOpen={!!emailStudentTarget}
          onClose={() => setEmailStudentTarget(null)}
          viewId={view.viewId}
          viewName={view.name}
          studentId={emailStudentTarget.studentId}
          studentName={emailStudentTarget.studentName}
        />
      )}
    </>
  )
}

function Badge({
  icon: Icon,
  label,
  tone,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  label: string
  tone: 'amber' | 'cyan' | 'slate'
}) {
  const styles = {
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    slate: 'bg-slate-50 text-slate-600 border-slate-200',
  } as const
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${styles[tone]}`}
    >
      <Icon className="w-3 h-3" />
      {label}
    </span>
  )
}
