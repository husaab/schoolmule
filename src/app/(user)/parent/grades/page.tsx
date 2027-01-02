'use client'

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpenIcon,
  ChevronDownIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  ListBulletIcon,
} from '@heroicons/react/24/outline'
import { ChildLite, useVisibleChildren } from '@/store/useSelectedChildStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { getChildGrades, getChildHighSchool } from '@/services/parentPortalService'
import { getThreadStubs } from '@/services/messagingService'
import type { ThreadStub } from '@/services/types/messaging'
import { ChildGrades, ChildClassGrades } from '@/services/types/parentPortal'
import ParentPageShell from '@/components/parent/ParentPageShell'
import ChildSections from '@/components/parent/ChildSections'
import ChildJumpNav from '@/components/parent/ChildJumpNav'
import ParentFilterBar from '@/components/parent/ParentFilterBar'
import ParentEmptyState from '@/components/parent/ParentEmptyState'
import ParentAssessmentTable from '@/components/parent/ParentAssessmentTable'
import { modifiedCountLine } from '@/lib/modifiedMark'
import { formatAssessmentDate } from '@/lib/assessmentDate'
import Link from 'next/link'
import { ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline'
import ClassGradesBarChart from '@/components/parent/ClassGradesBarChart'
import TermPicker, { PARENT_SELECT_TRIGGER } from '@/components/parent/TermPicker'
import Spinner from '@/components/Spinner'
import SearchableSelect from '@/components/ui/SearchableSelect'
import TrendLineChart from '@/app/(user)/analytics/_components/charts/TrendLineChart'
import { gradeTextColor } from '@/components/parent/childColors'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useFamilyMark, useSchoolGrading } from '@/hooks/useSchoolGrading'
import { onlineShow } from '@/reportkit/grading'
import FamilyRecordCard from '@/components/highSchool/family/FamilyRecordCard'
import { isSecondaryGrade } from '@/lib/grades'

const ClassCard: React.FC<{
  cls: ChildClassGrades
  missingCount: number
  child: ChildLite
  threadStubs: Record<string, ThreadStub>
  /** False when the grades on screen belong to a past term: no "Ask the teacher" (new threads are current-term only). */
  canAsk: boolean
}> = ({ cls, missingCount, child, threadStubs, canAsk }) => {
  const [expanded, setExpanded] = useState(false)
  const { grading } = useSchoolGrading()
  const mark = useFamilyMark(child.grade)

  // Only graded cells are points on the trend line: blank cells are "not yet
  // graded", flagged-missing ones have no score of their own, excused never count.
  const scored = cls.assessmentScores.filter(
    (s) => s.status === 'graded' && s.score != null && s.maxScore,
  )
  const coverage = cls.coverage
  // Chronological only when every assessment is dated; otherwise keep the
  // teacher's gradebook order (rows already arrive sorted by sort_order).
  const ordered = scored.every((s) => s.date)
    ? scored.slice().sort((a, b) => (a.date as string).localeCompare(b.date as string))
    : scored
  const trendData = ordered.map((s) => ({
    label: s.name,
    value: Math.round(((s.score as number) / (s.maxScore as number)) * 1000) / 10,
  }))
  const openThreads = cls.assessmentScores.filter((s) => threadStubs[s.assessmentId]?.status === 'open').length
  // Everything the API returns here is published; categories are wrappers,
  // so count the items a parent can actually open.
  const publishedCount = cls.assessmentScores.filter((s) => !s.isParent).length
  const canExpand = publishedCount > 0

  return (
    <div
      className={`bg-white rounded-2xl shadow-sm border overflow-hidden ${
        missingCount > 0 ? 'border-amber-200' : 'border-stone-200/70'
      }`}
    >
      <button
        onClick={() => canExpand && setExpanded(!expanded)}
        disabled={!canExpand}
        aria-expanded={canExpand ? expanded : undefined}
        className={`w-full flex items-center justify-between gap-4 p-5 text-left transition-colors ${
          canExpand ? 'hover:bg-stone-50/60 cursor-pointer' : 'cursor-default'
        }`}
      >
        <div className="min-w-0">
          <h4 className="text-base font-semibold text-slate-900 truncate">{cls.subject}</h4>
          <p className="text-sm text-slate-500 truncate flex items-center gap-2">
            <span className="truncate">
              {cls.teacherName || 'Teacher TBD'}
              {cls.classAvg != null && ` · Class average: ${mark(cls.classAvg)}`}
            </span>
            {openThreads > 0 && (
              <Link
                href="/parent/messages"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-px text-[11px] font-medium text-amber-800 hover:bg-amber-100"
              >
                <ChatBubbleLeftRightIcon className="h-3 w-3" />
                {openThreads} {openThreads === 1 ? 'conversation' : 'conversations'}
              </Link>
            )}
          </p>
          {/* What is behind the row, and that it opens right here — a bare
              chevron reads as "go to another page". */}
          {canExpand ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-medium text-amber-700">
              <ListBulletIcon className="w-4 h-4" aria-hidden />
              <span>
                {publishedCount} {publishedCount === 1 ? 'mark' : 'marks'} published
              </span>
              {missingCount > 0 && (
                <span className="rounded-full bg-rose-50 border border-rose-100 px-2 py-px text-xs text-rose-700">
                  {missingCount} missing
                </span>
              )}
              <span className="font-normal text-slate-400">
                · {expanded ? 'tap to hide' : 'tap to see each one'}
              </span>
            </p>
          ) : (
            <p className="mt-1.5 text-[13px] text-slate-400">
              Nothing published yet — the teacher hasn&apos;t shared any marks for this class.
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {/* "—" (never 0%) until something counts; the coverage line says how
              much of the class's work the number rests on. */}
          <span className="flex flex-col items-end">
            <span className={`text-xl font-bold ${gradeTextColor(cls.finalPct)}`}>
              {mark(cls.finalPct)}
            </span>
            {coverage && coverage.total > 0 && (
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {cls.finalPct == null
                  ? 'Not yet graded'
                  : `Based on ${coverage.assessed} of ${coverage.total} ${
                      coverage.total === 1 ? 'assessment' : 'assessments'
                    }`}
              </span>
            )}
            {(cls.modifiedCount ?? 0) > 0 && (
              <span className="text-[11px] text-violet-700 whitespace-nowrap">{modifiedCountLine(cls.modifiedCount ?? 0)}</span>
            )}
          </span>
          {canExpand && (
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-700 transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
              aria-hidden
            >
              <ChevronDownIcon className="w-4.5 h-4.5" />
            </span>
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-5 pb-5 border-t border-stone-100">
          {trendData.length >= 2 && (
            <div className="pt-4">
              <TrendLineChart
                data={trendData}
                height={180}
                seriesName="Score"
                referenceValue={cls.classAvg}
                referenceLabel={cls.classAvg != null ? `Class avg ${mark(cls.classAvg)}` : undefined}
                formatValue={mark}
                hideScale={onlineShow(child.grade, grading) === 'letter'}
              />
            </div>
          )}
          <div className="pt-3">
            <ParentAssessmentTable
              firstName={child.name.split(' ')[0]}
              grade={child.grade}
              scores={cls.assessmentScores}
              threadStubs={threadStubs}
              ask={
                // A staff member in parent view never asks themself about a class they teach.
                canAsk && !cls.taughtByViewer
                  ? {
                      studentId: child.studentId,
                      studentFirstName: child.name.split(' ')[0],
                      classId: cls.classId,
                      teacherName: cls.teacherName,
                    }
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  )
}

interface ChildGradesSectionProps {
  child: ChildLite
  termId: string
  /** The year's active term, or null when none is active (then every term is askable). */
  /** The term that is on, or both where the high school has its own. */
  activeTermIds: string[]
  subjectFilter: string
  onSubjectsLoaded: (studentId: string, subjects: string[]) => void
}

const ChildGradesSection: React.FC<ChildGradesSectionProps> = ({
  child,
  termId,
  activeTermIds,
  subjectFilter,
  onSubjectsLoaded,
}) => {
  const [grades, setGrades] = useState<ChildGrades | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [threadStubs, setThreadStubs] = useState<Record<string, ThreadStub>>({})
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId) // refetch when the selected school year changes
  // Loading is derived: the grades on screen belong to `loadedFor`, so any
  // other child/term/year combination is still in flight.
  const fetchKey = `${child.studentId}|${termId}|${selectedYearId ?? ''}`
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const loading = loadedFor !== fetchKey
  const mark = useFamilyMark(child.grade)

  // Existing conversations drive the chips on each row. Informational: a
  // failure here must never hide the grades.
  useEffect(() => {
    let cancelled = false
    getThreadStubs({ studentId: child.studentId })
      .then((res) => {
        if (cancelled) return
        const byAssessment: Record<string, ThreadStub> = {}
        for (const stub of res.data ?? []) if (stub.assessmentId) byAssessment[stub.assessmentId] = stub
        setThreadStubs(byAssessment)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [child.studentId, selectedYearId])

  useEffect(() => {
    // ChildSections keys on studentId, so this component survives a term
    // change — two quick TermPicker clicks can otherwise resolve out of order
    // and leave the previous term's grades on screen.
    let cancelled = false
    getChildGrades(child.studentId, termId || undefined)
      .then((res) => {
        if (cancelled) return
        const data = res.data || null
        setGrades(data)
        setError(null)
        onSubjectsLoaded(child.studentId, data?.classes.map((c) => c.subject) ?? [])
      })
      .catch((err) => {
        if (cancelled) return
        console.error(err)
        setError('Failed to load grades.')
      })
      .finally(() => {
        if (!cancelled) setLoadedFor(fetchKey)
      })
    return () => {
      cancelled = true
    }
  }, [child.studentId, termId, selectedYearId, fetchKey, onSubjectsLoaded])

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="md" />
      </div>
    )
  }
  if (error) {
    return <ParentEmptyState icon={BookOpenIcon} title="Something went wrong" message={error} />
  }
  if (!grades || grades.classes.length === 0) {
    return (
      <ParentEmptyState
        icon={BookOpenIcon}
        title="No grades yet"
        message="There are no graded assessments for this term yet. Check back soon!"
      />
    )
  }

  const classes = subjectFilter
    ? grades.classes.filter((c) => c.subject === subjectFilter)
    : grades.classes
  // Categories are never real missing work — a category has no score of its
  // own, so it looks ungraded even when every item under it is marked.
  const missingWork = (
    subjectFilter
      ? grades.missingWork.filter((m) => m.subject === subjectFilter)
      : grades.missingWork
  ).filter((m) => !m.isParent)

  if (classes.length === 0) {
    return (
      <ParentEmptyState
        icon={FunnelIcon}
        title={`No ${subjectFilter} class`}
        message={`${child.name.split(' ')[0]} doesn't have a ${subjectFilter} class this term.`}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Overall stat row only makes sense unfiltered */}
      {!subjectFilter && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200/70 p-4">
            <p className="text-xs font-medium text-slate-500 mb-1">
              Overall Average
            </p>
            <p className={`text-2xl font-bold ${gradeTextColor(grades.overall?.avg)}`}>
              {mark(grades.overall?.avg)}
            </p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200/70 p-4">
            <p className="text-xs font-medium text-slate-500 mb-1">
              Classes
            </p>
            <p className="text-2xl font-bold text-slate-900">{grades.overall?.classCount ?? 0}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200/70 p-4">
            <p className="text-xs font-medium text-slate-500 mb-1">
              Marked Missing
            </p>
            <p
              className={`text-2xl font-bold ${missingWork.length > 0 ? 'text-rose-600' : 'text-slate-900'}`}
            >
              {missingWork.length}
            </p>
          </div>
        </div>
      )}

      {/* Grades-by-class chart (unfiltered view only — one bar is no chart) */}
      {!subjectFilter && <ClassGradesBarChart classes={grades.classes} grade={child.grade} />}

      {/* Missing work callout */}
      {missingWork.length > 0 && (
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-600" />
            <h4 className="text-sm font-semibold text-amber-800">Missing work (marked by the teacher)</h4>
          </div>
          <p className="text-xs text-amber-800/80 mb-2">
            These count as 0 until they are handed in. Work the teacher hasn&apos;t graded yet is not
            listed here and doesn&apos;t affect the average.
          </p>
          <ul className="space-y-1">
            {missingWork.map((m) => {
              const date = formatAssessmentDate(m.assessmentDate)
              return (
                <li key={`${m.classId}-${m.assessmentId}`} className="text-sm text-slate-700">
                  <span className="font-medium">{m.subject}:</span> {m.assessmentName}
                  {date && <span className="text-slate-500"> · {date}</span>}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Class cards. "Ask the teacher" is hidden while a past term is on screen; under
          "All terms" the rows stay askable and the server refuses past-term ones. */}
      {classes.map((cls) => (
        <ClassCard
          key={cls.classId}
          cls={cls}
          missingCount={missingWork.filter((m) => m.classId === cls.classId).length}
          child={child}
          threadStubs={threadStubs}
          canAsk={!activeTermIds.length || !grades.termId || grades.termId === 'all' || activeTermIds.includes(grades.termId)}
        />
      ))}
    </div>
  )
}

const ParentGradesContent: React.FC = () => {
  // Filters live in the URL (?termId=&subject=) so Back, refresh and the
  // sidebar's filter memory all restore them.
  const { get, setParams } = useFilterParams()
  const termId = get('termId')
  const subjectFilter = get('subject')
  const [activeTermIds, setActiveTermIds] = useState<string[]>([])
  const [subjectsByChild, setSubjectsByChild] = useState<Record<string, string[]>>({})
  const visibleChildren = useVisibleChildren()
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)

  // A term from one year is meaningless in another — snap back to the
  // year's default term whenever the selected school year changes (not on
  // the first render, where the URL may already carry this year's term).
  const seenYearRef = useRef(selectedYearId)
  useEffect(() => {
    if (seenYearRef.current === selectedYearId) return
    seenYearRef.current = selectedYearId
    setParams({ termId: null })
  }, [selectedYearId, setParams])

  const onSubjectsLoaded = useCallback((studentId: string, subjects: string[]) => {
    setSubjectsByChild((prev) =>
      prev[studentId]?.join('|') === subjects.join('|')
        ? prev
        : { ...prev, [studentId]: subjects },
    )
  }, [])

  const subjects = useMemo(() => {
    const all = visibleChildren.flatMap((c) => subjectsByChild[c.studentId] ?? [])
    return [...new Set(all)].sort((a, b) => a.localeCompare(b))
  }, [visibleChildren, subjectsByChild])

  // Drop a stale subject filter when it no longer exists (term/year/child
  // change) — only once the subject list has loaded, so a deep link survives.
  useEffect(() => {
    if (subjectFilter && subjects.length > 0 && !subjects.includes(subjectFilter)) {
      setParams({ subject: null })
    }
  }, [subjects, subjectFilter, setParams])

  return (
    <>
      <ParentFilterBar>
        <SearchableSelect
          value={subjectFilter}
          onChange={(v) => setParams({ subject: v || null })}
          options={subjects.map((s) => ({ value: s, label: s }))}
          allLabel="All classes"
          ariaLabel="Class"
          triggerClassName={PARENT_SELECT_TRIGGER}
        />
        <TermPicker
          value={termId}
          onChange={(next) => setParams({ termId: next || null })}
          grades={visibleChildren.map((c) => c.grade)}
          onTermsLoaded={(terms) => setActiveTermIds(terms.filter((t) => t.isActive).map((t) => t.termId))}
        />
      </ParentFilterBar>

      <ChildSections
        renderChild={(child) => (
          <div className="space-y-4">
            {isSecondaryGrade(child.grade) && (
              <FamilyRecordCard of={`${child.studentId}|${selectedYearId ?? ''}`} load={() => getChildHighSchool(child.studentId)} tone="parent" />
            )}
            <ChildGradesSection
              child={child}
              termId={termId}
              activeTermIds={activeTermIds}
              subjectFilter={subjectFilter}
              onSubjectsLoaded={onSubjectsLoaded}
            />
          </div>
        )}
      />
      <ChildJumpNav />
    </>
  )
}

const ParentGradesPage: React.FC = () => (
  <ParentPageShell
    title="Grades"
    lead="These marks come straight from your child's teacher's gradebook."
  >
    <Suspense fallback={<div className="h-[520px] rounded-2xl border border-stone-200/70 bg-white" />}>
      <ParentGradesContent />
    </Suspense>
  </ParentPageShell>
)

export default ParentGradesPage
