// src/components/gradebook/workspace/ProgressCommentsWorkspace.tsx
// Grades → Progress report comments on the class page (it was
// /gradebook/[classId]/progress). The progress report ratings and comment of every
// student for the class's own term, with AI-assisted comments. The grades
// under each name come from the Scores sub-tab (bulkFeedbackGrades).
// Ratings and comments autosave (D17, useCommentAutosave): a second after the
// teacher stops, at once on leaving a field, and on every way out of the tab,
// with the same bulk payloads Save All sends (Save All is now a manual flush).
// Picking a Core Standards level and Work Habits builds the comment from the
// class's standard comments (src/lib/commentBank.ts); a comment the teacher
// typed or edited is never replaced. A goals-and-comment class (Salaat) asks
// for one rating (Excellent … Needs Improvement, saved as work habits) that
// fills in the comment; the report prints the class's goals and the comment.
// When the school requires every field (Report templates → Comments), a row
// with only some of its fields filled in is held, not saved, and says what it
// still needs (useCommentAutosave heldKeys).
'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Spinner from '@/components/Spinner'
import ProgressReportModal from '@/components/progress-report/ProgressReportModal'

import { getStudentsInClass } from '@/services/classService'
import { getClassProgressReportFeedback } from '@/services/progressReportService'
import type { ClassProgressReportFeedbackEntry } from '@/services/progressReportService'
import { useCommentAutosave } from '@/hooks/useCommentAutosave'
import { commentChange, feedbackEntry, PROGRESS_FIELDS, type FeedbackEntry } from '@/lib/commentAutosave'
import {
  COMMENT_RATINGS,
  CORE_STANDARDS_LEVELS,
  STARTER_COMMENT_BANK,
  buildStandardComment,
  isStandardComment,
  standardCommentAction,
  standardCommentUsesPronouns,
  suggestCoreStandards,
  withStandardComment,
  type StandardCommentContext,
} from '@/lib/commentBank'
import { firstNameOf } from '@/lib/classroomText'
import { getClassCommentBank } from '@/services/commentBankService'
import type { CommentBank } from '@/services/types/commentBank'
import { RatingButtons, type RatingOption } from './RatingButtons'
import {
  aiLimitsPayload,
  commentFinished,
  heldForLength,
  incompleteLine,
  isReadOnly,
  missingProgressFields,
  wordState,
  type CommentRule,
} from '@/lib/commentRules'
import { CommentRulesNotice, CommentWordCount, overLimitBox } from './CommentRulesNotice'
import StandardCommentsModal from './StandardCommentsModal'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'

import type { ClassPayload } from '@/services/types/class'
import type { StudentPayload } from '@/services/types/student'
import { gradeBand, readStoredGrades, type StoredGrades } from '@/lib/bulkFeedbackGrades'
import { formatCoverage } from '@/lib/gradeEngine'

import {
  UserGroupIcon,
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
  InformationCircleIcon,
  CalendarDaysIcon,
  PencilSquareIcon,
  ChatBubbleBottomCenterTextIcon,
} from '@heroicons/react/24/outline'
import { aiFetch } from '@/services/aiClient'

// Core Standards options (the stored value is the full level name)
const CORE_STANDARDS_OPTIONS: RatingOption[] = CORE_STANDARDS_LEVELS.map((l) => ({ value: l.value, label: l.label, title: l.value }))

// Rating options for Work Habits and Behavior
const RATING_OPTIONS: RatingOption[] = [
  { value: 'E', label: 'E', title: 'E - Excellent' },
  { value: 'G', label: 'G', title: 'G - Good' },
  { value: 'S', label: 'S', title: 'S - Satisfactory' },
  { value: 'N', label: 'N', title: 'N - Needs Improvement' },
]

// A goals-and-comment class's one rating, in words (stored as E/G/S/N).
const COMMENT_RATING_OPTIONS: RatingOption[] = COMMENT_RATINGS.map((r) => ({ value: r.key, label: r.label, title: r.label }))

type ProgressField = 'coreStandards' | 'workHabit' | 'behavior' | 'comment'


interface ProgressCommentsWorkspaceProps {
  classId: string
  classData: ClassPayload
  /** Goals and comment only (Settings → On reports): one rating that fills the comment, no others. */
  commentsOnly?: boolean
  /** The school's word limits for progress report comments and whether they are locked (lib/commentRules.ts). */
  rule: CommentRule
  /** The signed-in person reviews comments: a lock doesn't stop them. */
  canEditLocked: boolean
  /** A save was refused as locked: read the rules again. */
  onLocked: () => void
}

export default function ProgressCommentsWorkspace({ classId, classData, commentsOnly = false, rule, canEditLocked, onLocked }: ProgressCommentsWorkspaceProps) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  // Locked for review: everything on the page can be read, nothing changed.
  const readOnly = isReadOnly(rule, canEditLocked)
  const user = useUserStore((s) => s.user)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  // A class belongs to exactly one term: comments are always entered for it.
  const selectedTerm = classData.termName ?? ''

  // Data state
  const [students, setStudents] = useState<StudentPayload[]>([])

  // Progress feedback state: Map of studentId -> feedback data
  const [existingFeedback, setExistingFeedback] = useState<Map<string, ClassProgressReportFeedbackEntry>>(new Map())

  // UI state
  const [loading, setLoading] = useState(true)
  // Nothing to load for a class without a term (it shows a note instead).
  const [loadingFeedback, setLoadingFeedback] = useState(() => Boolean(classData.termName))
  // The saved comments must load before anything autosaves: the upsert nulls
  // every field it is not sent, so an entry built on nothing would erase them.
  const [feedbackLoaded, setFeedbackLoaded] = useState(false)
  const [feedbackError, setFeedbackError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generatingAI, setGeneratingAI] = useState<Set<string>>(new Set())
  const [modalStudent, setModalStudent] = useState<{ id: string; name: string } | null>(null)
  // The class's standard comments; nothing builds itself until they've loaded.
  const [bank, setBank] = useState<CommentBank>(STARTER_COMMENT_BANK)
  const [bankState, setBankState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [bankSaved, setBankSaved] = useState(false)
  // The student whose "Rebuild from standard comments" is waiting for Replace.
  const [confirmRebuild, setConfirmRebuild] = useState<string | null>(null)
  const [bankOpen, setBankOpen] = useState(false)

  // Student grades from localStorage (computed in the gradebook by the grade
  // engine). pct is null when nothing has been graded yet — never 0.
  const [studentGrades] = useState<StoredGrades>(() => readStoredGrades(classId))

  // Autosave: latest wins per student; a failed save keeps the text and the
  // Grades toolbar's pill offers Retry. Saved entries fold into the saved
  // comments, as Save All did.
  const comments = useCommentAutosave({
    classId,
    kind: 'progress',
    maxWords: rule.maxWords,
    commentsOnly,
    onLocked,
    onSaved: (entries) =>
      setExistingFeedback((prev) => {
        const updated = new Map(prev)
        for (const entry of entries) {
          const current: ClassProgressReportFeedbackEntry = updated.get(entry.studentId) || {
            studentId: entry.studentId,
            studentName: students.find((s) => s.studentId === entry.studentId)?.name || '',
            classId,
            term: selectedTerm,
            coreStandards: null,
            workHabit: null,
            behavior: null,
            comment: null,
          }
          const next = { ...current }
          for (const field of PROGRESS_FIELDS) if (entry[field] !== undefined) next[field] = entry[field] as string
          updated.set(entry.studentId, next)
        }
        return updated
      }),
  })
  const hasUnsavedChanges = comments.unsavedCount > 0

  // Calculate progress — complete when the ratings are picked and the comment
  // is written within the school's word limits
  const calculateProgress = () => {
    let completed = 0
    students.forEach((stu) => {
      const existing = existingFeedback.get(stu.studentId)
      const edited = comments.entryFor(stu.studentId)

      const coreStandards = edited?.coreStandards ?? existing?.coreStandards
      const workHabit = edited?.workHabit ?? existing?.workHabit
      const behavior = edited?.behavior ?? existing?.behavior
      const comment = edited?.comment ?? existing?.comment

      const written = commentFinished(comment, rule)
      if (commentsOnly ? workHabit && written : coreStandards && workHabit && behavior && written) {
        completed++
      }
    })
    return { completed, total: students.length }
  }

  // Initial data load (the class itself comes from the Grades tab)
  useEffect(() => {
    if (!classId || !user?.school) return

    getStudentsInClass(classId)
      .then((stuRes) => {
        if (stuRes.status !== 'success') {
          throw new Error(stuRes.message || 'Failed to load students')
        }
        setStudents(stuRes.data)

      })
      .catch((err) => {
        console.error(err)
        setError(err.message || 'Failed to load data')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [classId, user?.school, selectedYearId]) // refetch when the selected school year changes

  // Load the saved comments for the class's term
  const loadFeedback = useCallback(() => {
    if (!classId || !selectedTerm) return

    getClassProgressReportFeedback(classId, selectedTerm)
      .then((res) => {
        if (res.status !== 'success') throw new Error(res.message || "The saved comments couldn't be loaded")
        const feedbackMap = new Map<string, ClassProgressReportFeedbackEntry>()
        res.data.forEach((entry) => {
          feedbackMap.set(entry.studentId, entry)
        })
        setExistingFeedback(feedbackMap)
        setFeedbackLoaded(true)
        setFeedbackError(false)
      })
      .catch((err) => {
        console.error('Error loading progress feedback:', err)
        setFeedbackError(true)
      })
      .finally(() => {
        setLoadingFeedback(false)
      })
  }, [classId, selectedTerm])

  useEffect(() => {
    loadFeedback()
  }, [loadFeedback])

  const loadBank = useCallback(() => {
    setBankState('loading')
    getClassCommentBank(classId)
      .then((res) => {
        if (res.status !== 'success') throw new Error(res.message || "The standard comments couldn't be loaded")
        setBank(res.data ?? STARTER_COMMENT_BANK)
        setBankSaved(res.data !== null)
        setBankState('ready')
      })
      .catch((err) => {
        console.error('Error loading standard comments:', err)
        setBankState('error')
      })
  }, [classId])

  useEffect(() => {
    loadBank()
  }, [loadBank])

  const commentContext = (studentId: string): StandardCommentContext => {
    const stu = students.find((s) => s.studentId === studentId)
    return { bank, student: { name: stu?.name ?? '', gender: stu?.gender ?? null }, subject: classData.subject, commentsOnly }
  }

  // The student's entry as saved (what Save All sent for an untouched field).
  const savedEntry = (studentId: string): FeedbackEntry<ProgressField> =>
    feedbackEntry({ studentId, classId, term: selectedTerm }, PROGRESS_FIELDS, existingFeedback.get(studentId))

  // Get the current value for a field (not yet saved, else saved)
  const getFieldValue = (studentId: string, field: ProgressField): string => {
    const local = comments.entryFor(studentId)
    if (local) return local[field] ?? ''
    const existing = existingFeedback.get(studentId)
    return existing?.[field] || ''
  }

  // A field whose new value is not saved yet
  const isFieldEdited = (studentId: string, field: ProgressField): boolean => {
    const local = comments.entryFor(studentId)
    return local !== null && (local[field] ?? '') !== (existingFeedback.get(studentId)?.[field] ?? '')
  }

  // Queue the student's whole entry (the class needs a term to save anything)
  const handleFieldChange = (studentId: string, field: ProgressField, value: string) => {
    if (readOnly) return
    const next = commentChange(
      { term: selectedTerm, savedLoaded: feedbackLoaded, saved: savedEntry(studentId), local: comments.entryFor(studentId) },
      field,
      value,
    )
    if (next) comments.queue(studentId, next.entry, next.saved)
  }

  // A rating picked: Core Standards and Work Habits also rebuild a comment
  // that is empty or still SchoolMule's text (once the standard comments loaded).
  const handleRatingChange = (studentId: string, field: 'coreStandards' | 'workHabit' | 'behavior', value: string) => {
    if (readOnly) return
    const local = comments.entryFor(studentId)
    const saved = savedEntry(studentId)
    const next = commentChange({ term: selectedTerm, savedLoaded: feedbackLoaded, saved, local }, field, value)
    if (!next) return
    const entry =
      field !== 'behavior' && bankState === 'ready'
        ? withStandardComment(local ?? saved, next.entry, commentContext(studentId))
        : next.entry
    comments.queue(studentId, entry, next.saved)
    void comments.flush()
  }

  // Save All: send whatever has not saved yet, now
  const handleSaveAll = () => {
    void comments.flush()
  }

  // Generate AI comment for a student
  const handleGenerateAIComment = async (studentId: string, studentName: string) => {
    if (readOnly) return
    const coreStandards = getFieldValue(studentId, 'coreStandards')
    const workHabit = getFieldValue(studentId, 'workHabit')
    const behavior = getFieldValue(studentId, 'behavior')

    if (!coreStandards || !workHabit || !behavior) {
      showNotification('Please select Core Standards, Work Habits, and Behavior ratings first', 'error')
      return
    }

    setGeneratingAI((prev) => new Set(prev).add(studentId))

    // undefined: the gradebook never handed us this student's grade (direct
    // visit, other device), so say nothing about it. null: the gradebook
    // confirmed nothing is graded yet, and the route tells the model so.
    const stored = studentGrades[studentId]
    const grade = stored ? stored.pct : undefined
    const coverage = stored?.coverage ?? undefined

    try {
      const response = await aiFetch('/api/ai/generate-progress-comment', {
        studentName,
        gender: students.find((s) => s.studentId === studentId)?.gender ?? null,
        subject: classData?.subject || 'this class',
        coreStandards,
        workHabits: workHabit,
        behavior,
        term: selectedTerm,
        grade,
        coverage,
        // The school's word limits, when it has any, so the draft aims inside them.
        ...aiLimitsPayload(rule),
      })

      if (!response.ok) {
        throw new Error('Failed to generate comment')
      }

      const data = await response.json()

      if (data.comment) {
        handleFieldChange(studentId, 'comment', data.comment)
        showNotification('Comment generated successfully', 'success')
      } else {
        throw new Error('No comment returned')
      }
    } catch (err) {
      console.error('AI generation failed:', err)
      showNotification('Failed to generate comment. Please try again.', 'error')
    } finally {
      setGeneratingAI((prev) => {
        const updated = new Set(prev)
        updated.delete(studentId)
        return updated
      })
    }
  }

  // Close the single-student modal and refresh feedback so modal saves show in the table
  const handleModalClose = () => {
    setModalStudent(null)
    if (!classId || !selectedTerm) return
    getClassProgressReportFeedback(classId, selectedTerm)
      .then((res) => {
        if (res.status === 'success') {
          const feedbackMap = new Map<string, ClassProgressReportFeedbackEntry>()
          res.data.forEach((entry) => {
            feedbackMap.set(entry.studentId, entry)
          })
          setExistingFeedback(feedbackMap)
        }
      })
      .catch((err) => {
        console.error('Error refreshing progress feedback:', err)
      })
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Spinner size="lg" />
      </div>
    )
  }

  // Error state
  if (error) {
    return (
        <div className="bg-white rounded-2xl shadow-sm border border-red-100 p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
            <ExclamationTriangleIcon className="h-8 w-8 text-red-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 mb-2">Error Loading Page</h3>
          <p className="text-red-600 mb-6">{error}</p>
        </div>
    )
  }

  const { completed, total } = calculateProgress()
  const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0

  return (
    <>
        <div>
          {/* Header */}
          <div className="bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl shadow-lg p-6 lg:p-8 text-white mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl lg:text-3xl font-bold">
                  Progress report comments
                </h2>
                <p className="text-white/80 mt-1">
                  Grade {classData.grade} - {classData.subject}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Term — fixed to the class's term (progress feedback is always for this term) */}
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white/10 border border-white/20 rounded-xl text-white text-sm"
                  title="Feedback is saved for this class's term"
                >
                  <CalendarDaysIcon className="h-4 w-4" />
                  <span>{classData.termName}</span>
                </div>

                {/* The class's standard comments */}
                <button
                  type="button"
                  onClick={() => setBankOpen(true)}
                  disabled={bankState !== 'ready'}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-medium bg-white/10 border border-white/30 text-white hover:bg-white/20 transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChatBubbleBottomCenterTextIcon className="h-4 w-4" />
                  Standard comments
                </button>

                {/* Save Button */}
                <button
                  onClick={handleSaveAll}
                  disabled={comments.status === 'saved' || readOnly}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all shadow-sm cursor-pointer ${
                    comments.status === 'saved' || readOnly
                      ? 'bg-white/20 text-white/50 cursor-not-allowed'
                      : 'bg-white text-emerald-600 hover:bg-white/90 shadow-lg hover:shadow-xl'
                  }`}
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  {comments.status === 'saving' ? 'Saving…' : 'Save All'}
                </button>
              </div>
            </div>

            {/* Statistics Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                    <UserGroupIcon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{students.length}</p>
                    <p className="text-xs text-white/70">Students</p>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                    <DocumentTextIcon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{completed}/{total}</p>
                    <p className="text-xs text-white/70">Completed</p>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                    <ClipboardDocumentListIcon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{progressPercent}%</p>
                    <p className="text-xs text-white/70">Progress</p>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    hasUnsavedChanges ? 'bg-amber-400/30' : 'bg-white/20'
                  }`}>
                    <CheckCircleIcon className={`w-5 h-5 ${
                      hasUnsavedChanges ? 'text-amber-200' : 'text-white/70'
                    }`} />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{comments.unsavedCount}</p>
                    <p className="text-xs text-white/70">Unsaved</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-4">
              <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <CommentRulesNotice
            kind="progress_report"
            rule={rule}
            canEditLocked={canEditLocked}
            unsavedCount={readOnly ? comments.failedKeys.size : 0}
            commentsOnly={commentsOnly}
          />

          {commentsOnly && (
            <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-900">
              This class prints its goals paragraph and each student&apos;s comment, with no ratings. Pick a rating to fill in
              the comment from <span className="font-medium">Standard comments</span>, then edit it. The goals paragraph is in
              Settings → On reports.
            </div>
          )}

          {/* AI Feature Info Banner (nothing to generate while the comments are locked) */}
          {!commentsOnly && !readOnly && (
          <div className="mb-6 relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-500/5 via-purple-500/5 to-fuchsia-500/5 border border-purple-200/40 p-5">
            <div className="absolute top-0 left-0 w-32 h-32 bg-gradient-to-br from-purple-300/20 to-transparent rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
            <div className="absolute bottom-0 right-0 w-40 h-40 bg-gradient-to-tl from-fuchsia-300/20 to-transparent rounded-full blur-3xl translate-x-1/3 translate-y-1/3" />

            <div className="relative flex items-start gap-4">
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-purple-200/50">
                <SparklesIcon className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-purple-900 mb-1.5 flex items-center gap-2">
                  AI-Powered Comment Generation
                </h3>
                <p className="text-sm text-purple-800/70 leading-relaxed max-w-3xl">
                  Click the <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-purple-100 rounded text-purple-700 font-medium text-xs"><SparklesIcon className="w-3 h-3" />sparkle</span> button next to each comment field to generate personalized progress comments.
                  The AI combines <span className="font-medium text-purple-800">Core Standards</span>, <span className="font-medium text-purple-800">Work Habits</span>, <span className="font-medium text-purple-800">Behavior</span> ratings, and the student&apos;s <span className="font-medium text-purple-800">current grade</span> to craft appropriate comments.
                </p>
                <div className="mt-3 flex items-center gap-4 text-xs text-purple-600/80">
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                    <span>Select all three ratings first</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                    <span>Grades shown under each name</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                    <span>Edit generated text as needed</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          )}

          {!selectedTerm && (

            <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">

              This class has no term yet, so comments can&apos;t be saved. Set its term in the class&apos;s Settings.

            </div>

          )}

          {feedbackError && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
              The saved comments couldn&apos;t be loaded, so changes can&apos;t be saved yet.
              <button
                type="button"
                onClick={() => {
                  setLoadingFeedback(true)
                  loadFeedback()
                }}
                className="cursor-pointer rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-medium hover:bg-rose-100"
              >
                Try again
              </button>
            </div>
          )}

          {bankState === 'error' && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
              Standard comments couldn&apos;t be loaded. Ratings still save, but comments won&apos;t fill in by themselves.
              <button
                type="button"
                onClick={loadBank}
                className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-medium hover:bg-amber-100"
              >
                Try again
              </button>
            </div>
          )}

          {/* Progress Table: editable only once the saved comments have loaded */}
          <div
            className={`bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden ${feedbackError ? 'opacity-60' : ''}`}
            inert={feedbackError}
          >
            {loadingFeedback ? (
              <div className="flex justify-center items-center py-16">
                <Spinner size="md" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="sticky left-0 z-20 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-700 min-w-[180px]">
                        Student Name
                      </th>
                      {commentsOnly ? (
                        <th className="px-3 py-3 text-left text-sm font-semibold text-slate-700 min-w-[420px]">
                          Rating
                        </th>
                      ) : (
                        <>
                          <th className="px-3 py-3 text-left text-sm font-semibold text-slate-700 min-w-[260px]">
                            Core Standards
                          </th>
                          <th className="px-3 py-3 text-left text-sm font-semibold text-slate-700 min-w-[196px]">
                            Work Habits
                          </th>
                          <th className="px-3 py-3 text-left text-sm font-semibold text-slate-700 min-w-[196px]">
                            Behavior
                          </th>
                        </>
                      )}
                      <th className="px-3 py-3 text-left text-sm font-semibold text-slate-700 min-w-[380px]">
                        <div className="flex items-center gap-2">
                          <span>Comment</span>
                          {!commentsOnly && <span className="text-xs text-slate-400 font-normal">(AI-assisted)</span>}
                        </div>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan={commentsOnly ? 3 : 5} className="px-4 py-12 text-center">
                          <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center">
                            <UserGroupIcon className="h-8 w-8 text-slate-400" />
                          </div>
                          <h3 className="text-lg font-semibold text-slate-900 mb-2">No Students Enrolled</h3>
                          <p className="text-sm text-slate-500">No students are currently enrolled in this class.</p>
                        </td>
                      </tr>
                    ) : (
                      students
                        .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
                        .map((stu) => {
                          const hasEdits = comments.entryFor(stu.studentId) !== null
                          const saveFailed = comments.failedKeys.has(stu.studentId)
                          // Only some fields filled in: held, not saved, until the rest are.
                          const heldLine = comments.heldKeys.has(stu.studentId)
                            ? incompleteLine(missingProgressFields(comments.entryFor(stu.studentId), commentsOnly), commentsOnly)
                            : null
                          const isGenerating = generatingAI.has(stu.studentId)
                          const coreStandardsValue = getFieldValue(stu.studentId, 'coreStandards')
                          const workHabitValue = getFieldValue(stu.studentId, 'workHabit')
                          const behaviorValue = getFieldValue(stu.studentId, 'behavior')
                          const commentValue = getFieldValue(stu.studentId, 'comment')
                          const pct = studentGrades[stu.studentId]?.pct
                          const suggestion = suggestCoreStandards(pct, bank.cutoffs)
                          const picks = { coreStandards: coreStandardsValue, workHabit: workHabitValue }
                          const ctx = commentContext(stu.studentId)
                          const standardText = bankState === 'ready' ? buildStandardComment(picks, ctx) : ''
                          const isStandard = bankState === 'ready' && isStandardComment(commentValue, picks, ctx)
                          // Nothing fills or rebuilds a locked comment.
                          const action = bankState === 'ready' && !readOnly ? standardCommentAction(commentValue, picks, ctx) : null
                          const commentState = wordState(commentValue, rule)
                          const savedComment = existingFeedback.get(stu.studentId)?.comment

                          return (
                            <tr
                              key={stu.studentId}
                              className={`hover:bg-slate-50/50 transition-colors ${
                                saveFailed ? 'bg-rose-50/40' : hasEdits ? 'bg-amber-50/30' : ''
                              }`}
                            >
                              {/* Student Name */}
                              <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-slate-100">
                                <div className="flex flex-col">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-slate-900">
                                      {stu.name}
                                    </span>
                                    <button
                                      onClick={() => {
                                        // The window saves this student itself: send what was typed here first.
                                        void comments.flush()
                                        setModalStudent({ id: stu.studentId, name: stu.name })
                                      }}
                                      className="p-1 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                      title={readOnly ? "See this student's progress report feedback" : "Edit this student's progress report feedback"}
                                    >
                                      <PencilSquareIcon className="h-4 w-4" />
                                    </button>
                                    {hasEdits && (
                                      <span
                                        className={`w-2 h-2 rounded-full ${saveFailed ? 'bg-rose-500' : 'bg-amber-400'}`}
                                        title={
                                          heldLine
                                            ? heldLine
                                            : !saveFailed
                                              ? 'Saving…'
                                              : heldForLength(commentValue, savedComment, rule)
                                                ? 'Not saved: the comment is over the word limit. Shorten it to save.'
                                                : "Didn't save. Use Retry above."
                                        }
                                      />
                                    )}
                                  </div>
                                  {heldLine && (
                                    <p className="mt-0.5 max-w-[11rem] text-xs font-medium text-amber-700" aria-live="polite">
                                      {heldLine}
                                    </p>
                                  )}
                                  <div className="mt-0.5">
                                    {studentGrades[stu.studentId]?.pct != null ? (
                                      <>
                                        <span className={`text-xs font-medium ${gradeBand(studentGrades[stu.studentId].pct).color}`}>
                                          {(studentGrades[stu.studentId].pct as number).toFixed(1)}%
                                        </span>
                                        {studentGrades[stu.studentId].coverage && (
                                          <span className="block text-[10px] text-slate-400 tabular-nums">
                                            {formatCoverage(studentGrades[stu.studentId].coverage)}
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-xs text-slate-400">No grades yet</span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {commentsOnly ? (
                              <td className="px-3 py-2">
                                <RatingButtons
                                  label={`Rating for ${stu.name}`}
                                  options={COMMENT_RATING_OPTIONS}
                                  value={workHabitValue}
                                  disabled={readOnly}
                                  onChange={(v) => handleRatingChange(stu.studentId, 'workHabit', v)}
                                />
                              </td>
                              ) : (
                              <>
                              {/* Core Standards */}
                              <td className="px-3 py-2">
                                <RatingButtons
                                  label={`Core Standards for ${stu.name}`}
                                  options={CORE_STANDARDS_OPTIONS}
                                  value={coreStandardsValue}
                                  suggested={readOnly ? null : suggestion}
                                  disabled={readOnly}
                                  onChange={(v) => handleRatingChange(stu.studentId, 'coreStandards', v)}
                                />
                                {!readOnly && !coreStandardsValue && suggestion && typeof pct === 'number' && (
                                  <p className="mt-1 text-xs text-violet-600">Suggested from {pct.toFixed(1)}%. Pick it to confirm.</p>
                                )}
                              </td>

                              {/* Work Habits */}
                              <td className="px-3 py-2">
                                <RatingButtons
                                  label={`Work Habits for ${stu.name}`}
                                  options={RATING_OPTIONS}
                                  value={workHabitValue}
                                  disabled={readOnly}
                                  onChange={(v) => handleRatingChange(stu.studentId, 'workHabit', v)}
                                />
                              </td>

                              {/* Behavior */}
                              <td className="px-3 py-2">
                                <RatingButtons
                                  label={`Behavior for ${stu.name}`}
                                  options={RATING_OPTIONS}
                                  value={behaviorValue}
                                  disabled={readOnly}
                                  onChange={(v) => handleRatingChange(stu.studentId, 'behavior', v)}
                                />
                              </td>
                              </>
                              )}

                              {/* Comment with AI Generate Button */}
                              <td className="px-3 py-2">
                                <div className="flex gap-2">
                                  <textarea
                                    value={commentValue}
                                    aria-label={`Comment for ${stu.name}`}
                                    onChange={(e) => handleFieldChange(stu.studentId, 'comment', e.target.value)}
                                    onBlur={() => void comments.flush()}
                                    readOnly={readOnly}
                                    placeholder={readOnly ? 'No comment' : commentsOnly ? 'Pick a rating, or write a comment...' : 'Enter comment or use AI to generate...'}
                                    rows={4}
                                    className={`flex-1 px-3 py-2 text-sm border rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent transition-all ${
                                      readOnly
                                        ? 'border-slate-200 bg-slate-50 text-slate-600'
                                        : overLimitBox(commentState) ||
                                          (isFieldEdited(stu.studentId, 'comment')
                                            ? 'border-amber-300 bg-amber-50/50'
                                            : 'border-slate-200 hover:border-slate-300')
                                    }`}
                                  />
                                  {/* AI Generate Button with Tooltip */}
                                  {!commentsOnly && (
                                  <div className="relative group/ai flex-shrink-0">
                                    <button
                                      onClick={() => handleGenerateAIComment(stu.studentId, stu.name)}
                                      disabled={isGenerating || readOnly || !coreStandardsValue || !workHabitValue || !behaviorValue}
                                      aria-label={`Write ${stu.name}'s comment with AI`}
                                      className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all cursor-pointer ${
                                        isGenerating
                                          ? 'bg-purple-100 text-purple-400'
                                          : readOnly || !coreStandardsValue || !workHabitValue || !behaviorValue
                                          ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                          : 'bg-purple-100 text-purple-600 hover:bg-purple-200'
                                      }`}
                                    >
                                      {isGenerating ? (
                                        <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                                      ) : (
                                        <SparklesIcon className="w-5 h-5" />
                                      )}
                                    </button>
                                    {/* Tooltip - shows when ratings are still needed */}
                                    {!readOnly && (!coreStandardsValue || !workHabitValue || !behaviorValue) && (
                                      <div className="absolute bottom-full right-0 mb-2 px-3 py-2 bg-slate-800 text-white text-xs rounded-lg shadow-lg opacity-0 group-hover/ai:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50">
                                        <div className="flex items-center gap-1.5">
                                          <InformationCircleIcon className="w-4 h-4 text-amber-400 flex-shrink-0" />
                                          <span>Please select Core Standards, Work Habits, and Behavior first</span>
                                        </div>
                                        <div className="absolute top-full right-3 border-4 border-transparent border-t-slate-800" />
                                      </div>
                                    )}
                                  </div>
                                  )}
                                </div>
                                <CommentWordCount text={commentValue} limits={rule} saved={savedComment} />
                                {isStandard && !ctx.student.gender && standardCommentUsesPronouns(picks, ctx) && (
                                  <p className="mt-1 text-xs text-amber-700">
                                    No gender on file for {firstNameOf(stu.name)}: check the pronouns.
                                  </p>
                                )}
                                {action === 'fill' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleFieldChange(stu.studentId, 'comment', standardText)
                                      void comments.flush()
                                    }}
                                    className="mt-1 cursor-pointer text-xs font-medium text-emerald-700 hover:text-emerald-900"
                                  >
                                    Fill from standard comments
                                  </button>
                                )}
                                {action === 'rebuild' &&
                                  (confirmRebuild === stu.studentId ? (
                                    <div className="mt-1 flex items-center gap-2 text-xs">
                                      <span className="text-slate-600">Replace your comment?</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleFieldChange(stu.studentId, 'comment', standardText)
                                          void comments.flush()
                                          setConfirmRebuild(null)
                                        }}
                                        className="cursor-pointer rounded-md bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-700"
                                      >
                                        Replace
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRebuild(null)}
                                        className="cursor-pointer rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRebuild(stu.studentId)}
                                      className="mt-1 cursor-pointer text-xs font-medium text-emerald-700 hover:text-emerald-900"
                                    >
                                      Rebuild from standard comments
                                    </button>
                                  ))}
                              </td>
                            </tr>
                          )
                        })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>

      {modalStudent && (
        <ProgressReportModal
          isOpen={true}
          onClose={handleModalClose}
          studentId={modalStudent.id}
          studentName={modalStudent.name}
          studentGender={students.find((s) => s.studentId === modalStudent.id)?.gender ?? null}
          classId={classId}
          subjectName={classData.subject}
          studentGrade={studentGrades[modalStudent.id] ? studentGrades[modalStudent.id].pct : undefined}
          coverage={studentGrades[modalStudent.id]?.coverage ?? undefined}
          initialTerm={selectedTerm}
          commentBank={bankState === 'ready' ? bank : null}
          commentsOnly={commentsOnly}
          rule={rule}
          canEditLocked={canEditLocked}
          onLocked={onLocked}
          unsaved={comments.heldKeys.has(modalStudent.id) ? comments.entryFor(modalStudent.id) : null}
          onSaved={() => comments.releaseHeld(modalStudent.id)}
        />
      )}

      <StandardCommentsModal
        isOpen={bankOpen}
        onClose={() => setBankOpen(false)}
        classId={classId}
        bank={bank}
        bankSaved={bankSaved}
        subject={classData.subject}
        commentsOnly={commentsOnly}
        previewStudent={students[0] ? { name: students[0].name, gender: students[0].gender ?? null } : null}
        onSaved={(next, saved) => {
          setBank(next)
          setBankSaved(saved)
        }}
      />
    </>
  )
}
