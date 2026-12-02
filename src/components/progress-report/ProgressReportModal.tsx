// File: src/components/progress-report/ProgressReportModal.tsx
'use client'

import React, { useState, useEffect } from 'react';
import Modal from '@/components/shared/modal';
import { useNotificationStore } from '@/store/useNotificationStore';
import { useUserStore } from '@/store/useUserStore';
import { upsertProgressReportFeedback, getProgressReportFeedback } from '@/services/progressReportService';
import { getTermsBySchool } from '@/services/termService';
import type { TermPayload } from '@/services/types/term';
import {
  Button,
  Field,
  ModalBody,
  ModalFooter,
  ModalHeader,
  textareaClass,
} from '@/components/shared/modalKit';
import SearchableSelect from '@/components/ui/SearchableSelect';
import {
  SparklesIcon,
  InformationCircleIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  ClipboardDocumentListIcon,
} from '@heroicons/react/24/outline';
import { aiFetch } from '@/services/aiClient';
import { RatingButtons, type RatingOption } from '@/components/gradebook/workspace/RatingButtons';
import {
  COMMENT_RATINGS,
  CORE_STANDARDS_LEVELS,
  buildStandardComment,
  isStandardComment,
  standardCommentAction,
  standardCommentUsesPronouns,
  suggestCoreStandards,
  withStandardComment,
  type StandardCommentContext,
} from '@/lib/commentBank';
import { firstNameOf } from '@/lib/classroomText';
import type { CommentBank } from '@/services/types/commentBank';
import {
  COMMENTS_LOCKED,
  FEEDBACK_INCOMPLETE,
  OPEN_RULE,
  aiLimitsPayload,
  heldForIncomplete,
  heldForLength,
  isReadOnly,
  missingFieldsText,
  missingProgressFields,
  wordState,
  type CommentRule,
  type ProgressEntry,
} from '@/lib/commentRules';
import { isApiError } from '@/services/apiClient';
import { CommentRulesNotice, CommentWordCount, overLimitBox } from '@/components/gradebook/workspace/CommentRulesNotice';

const CORE_STANDARDS_OPTIONS: RatingOption[] = CORE_STANDARDS_LEVELS.map((l) => ({ value: l.value, label: l.label, title: l.value }));
const RATING_OPTIONS: RatingOption[] = [
  { value: 'E', label: 'E', title: 'E - Excellent' },
  { value: 'G', label: 'G', title: 'G - Good' },
  { value: 'S', label: 'S', title: 'S - Satisfactory' },
  { value: 'N', label: 'N', title: 'N - Needs Improvement' },
];
// A goals-and-comment class's one rating, in words (stored as work habits).
const COMMENT_RATING_OPTIONS: RatingOption[] = COMMENT_RATINGS.map((r) => ({ value: r.key, label: r.label, title: r.label }));

interface ProgressReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  /** For the AI's pronouns; null = not recorded. */
  studentGender?: 'male' | 'female' | null;
  classId: string;
  subjectName?: string;
  /** null = nothing graded yet; undefined = not supplied. */
  studentGrade?: number | null;
  coverage?: { assessed: number; total: number; missing: number; excused: number };
  initialTerm?: string;
  /** The class's standard comments; null while they haven't loaded (nothing builds itself). */
  commentBank?: CommentBank | null;
  /** Goals and comment only (Salaat): one rating that fills the comment; no core standards, behavior or AI. */
  commentsOnly?: boolean;
  /** The school's word limits for progress report comments and whether they are locked (lib/commentRules.ts). */
  rule?: CommentRule;
  /** The signed-in person reviews comments: a lock doesn't stop them. */
  canEditLocked?: boolean;
  /** A save was refused as locked (or incomplete): read the rules again. */
  onLocked?: () => void;
  /** What the teacher filled in on the class's page that isn't saved yet: the form starts from it (in the class's term). */
  unsaved?: ProgressEntry | null;
  /** The feedback saved. */
  onSaved?: () => void;
}

const ProgressReportModal: React.FC<ProgressReportModalProps> = ({
  isOpen,
  onClose,
  studentId,
  studentName,
  studentGender,
  classId,
  subjectName,
  studentGrade,
  coverage,
  initialTerm,
  commentBank,
  commentsOnly = false,
  rule = OPEN_RULE,
  canEditLocked = false,
  onLocked,
  unsaved = null,
  onSaved,
}) => {
  const showNotification = useNotificationStore(state => state.showNotification);
  // Locked for review: the feedback can be read, not changed.
  const readOnly = isReadOnly(rule, canEditLocked);
  const user = useUserStore(state => state.user);

  // Term state
  const [terms, setTerms] = useState<TermPayload[]>([]);
  const [loadingTerms, setLoadingTerms] = useState(false);
  const [term, setTerm] = useState('');

  // Form state
  const [coreStandards, setCoreStandards] = useState('');
  const [workHabit, setWorkHabit] = useState('');
  const [behavior, setBehavior] = useState('');
  const [comment, setComment] = useState('');
  // The comment as saved: one over the word limit that is still this text was saved before the limit.
  const [loadedComment, setLoadedComment] = useState('');
  const [loading, setLoading] = useState(false);
  // `loading` covers both the initial feedback fetch and the save, so it can't
  // tell the footer button which one is running. `saving` is presentation only.
  const [saving, setSaving] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [showTermSelector, setShowTermSelector] = useState(false);
  // Taken once, when the window opens: it starts from what the page holds unsaved.
  const [startFrom] = useState(unsaved);

  // Load terms when modal opens
  useEffect(() => {
    if (!isOpen || !user?.school) return;

    const fetchTerms = async () => {
      setLoadingTerms(true);
      try {
        const res = await getTermsBySchool(user.school!);
        if (res.status === 'success' && res.data) {
          setTerms(res.data);
          // Set default term
          if (initialTerm) {
            setTerm(initialTerm);
          } else if (user.activeTerm) {
            setTerm(user.activeTerm);
          } else {
            const activeTerm = res.data.find((t: TermPayload) => t.isActive);
            if (activeTerm) {
              setTerm(activeTerm.name);
            } else if (res.data.length > 0) {
              setTerm(res.data[0].name);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load terms:', err);
      } finally {
        setLoadingTerms(false);
      }
    };

    fetchTerms();
  }, [isOpen, user?.school, user?.activeTerm, initialTerm]);

  // Fetch existing feedback when modal opens and term is set
  useEffect(() => {
    if (!isOpen || !studentId || !classId || !term) return;

    const fetchFeedback = async () => {
      setLoading(true);
      try {
        const res = await getProgressReportFeedback(studentId, classId, term);
        const saved = res.status === 'success' && res.data ? res.data : null;
        // The page's unsaved entry is for the class's own term.
        const shown = startFrom && (!initialTerm || term === initialTerm) ? startFrom : saved;
        setCoreStandards(shown?.coreStandards || '');
        setWorkHabit(shown?.workHabit || '');
        setBehavior(shown?.behavior || '');
        setComment(shown?.comment || '');
        setLoadedComment(saved?.comment || '');
      } catch (err) {
        console.warn('Progress report feedback not found — initializing blank form', err);
        setCoreStandards('');
        setWorkHabit('');
        setBehavior('');
        setComment('');
        setLoadedComment('');
      } finally {
        setLoading(false);
      }
    };

    fetchFeedback();
  }, [isOpen, studentId, classId, term, startFrom, initialTerm]);

  // Reset form when modal closes
  useEffect(() => {
    if (!isOpen) {
      setCoreStandards('');
      setWorkHabit('');
      setBehavior('');
      setComment('');
      setTerm('');
      setShowTermSelector(false);
    }
  }, [isOpen]);

  const handleGenerateAIComment = async () => {
    if (readOnly) return;
    if (!coreStandards || !workHabit || !behavior) {
      showNotification('Please select Core Standards, Work Habits, and Behavior first', 'error');
      return;
    }

    setGeneratingAI(true);
    try {
      const response = await aiFetch('/api/ai/generate-progress-comment', {
        studentName,
        gender: studentGender ?? null,
        subject: subjectName || 'General',
        coreStandards,
        workHabits: workHabit,
        behavior,
        term: term || 'Current Term',
        grade: studentGrade,
        coverage,
        // The school's word limits, when it has any, so the draft aims inside them.
        ...aiLimitsPayload(rule),
      });

      if (!response.ok) throw new Error('Failed to generate comment');
      const data = await response.json();

      if (data.comment) {
        setComment(data.comment);
        showNotification('Comment generated successfully', 'success');
      } else {
        throw new Error('No comment returned');
      }
    } catch (err) {
      console.error('Error generating AI comment:', err);
      showNotification('Failed to generate comment. Please try again.', 'error');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (readOnly) return;
    if (!term) {
      showNotification('Please select a term', 'error');
      return;
    }
    if (heldForLength(comment, loadedComment, rule)) {
      showNotification(`The comment is over the limit of ${rule.maxWords} words. Shorten it to save.`, 'error');
      return;
    }
    if (incomplete) {
      showNotification(`Fill in ${missingFieldsText(missing, commentsOnly)} to save.`, 'error');
      return;
    }

    try {
      setLoading(true);
      setSaving(true);
      const res = await upsertProgressReportFeedback({
        studentId,
        classId,
        term,
        coreStandards,
        workHabit,
        behavior,
        comment
      });
      if (res.status === 'success') {
        showNotification('Progress report feedback saved successfully', 'success');
        onSaved?.();
        onClose();
      } else {
        showNotification(res.message || 'Failed to save progress report feedback', 'error');
      }
    } catch (err) {
      console.error('Error saving progress report feedback:', err);
      // The server says why (locked for review, over the word limit): pass it on.
      if (isApiError(err) && (err.code === COMMENTS_LOCKED || err.code === FEEDBACK_INCOMPLETE)) onLocked?.();
      showNotification(isApiError(err) && err.code ? err.message : 'Error saving progress report feedback', 'error');
    } finally {
      setLoading(false);
      setSaving(false);
    }
  };

  const ratingsIncomplete = !coreStandards || !workHabit || !behavior;
  // The school requires every field: Save waits until they are all filled in (or all cleared).
  const entry = { coreStandards, workHabit, behavior, comment };
  const incomplete = heldForIncomplete(entry, rule, commentsOnly);
  const missing = missingProgressFields(entry, commentsOnly);

  // Standard comments: Core Standards and Work Habits rebuild a comment that is
  // empty or still SchoolMule's text; one the teacher wrote is kept.
  const commentContext: StandardCommentContext | null = commentBank
    ? { bank: commentBank, student: { name: studentName, gender: studentGender ?? null }, subject: subjectName || '', commentsOnly }
    : null;
  const suggestion = commentBank ? suggestCoreStandards(studentGrade, commentBank.cutoffs) : null;
  const picks = { coreStandards, workHabit };
  const standardText = commentContext ? buildStandardComment(picks, commentContext) : '';
  const isStandard = commentContext ? isStandardComment(comment, picks, commentContext) : false;
  // Nothing fills or rebuilds a locked comment.
  const action = commentContext && !readOnly ? standardCommentAction(comment, picks, commentContext) : null;
  const commentState = wordState(comment, rule);
  // Over the maximum and changed from what is saved: it can't be saved until it is shortened.
  const commentHeld = heldForLength(comment, loadedComment, rule);
  const [confirmRebuild, setConfirmRebuild] = useState(false);

  const pickRating = (field: 'coreStandards' | 'workHabit', value: string) => {
    if (readOnly) return;
    if (field === 'coreStandards') setCoreStandards(value);
    else setWorkHabit(value);
    if (!commentContext) return;
    const before = { coreStandards, workHabit, comment };
    const next = withStandardComment(before, { ...before, [field]: value }, commentContext);
    setComment(next.comment ?? '');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} style="w-full max-w-lg">
      <ModalHeader
        title="Progress report feedback"
        subtitle={subjectName ? `${studentName} · ${subjectName}` : studentName}
        icon={ClipboardDocumentListIcon}
      />

      {loading && !coreStandards && !workHabit && !behavior && !comment ? (
        <ModalBody>
          <div className="space-y-4" aria-label="Loading feedback">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        </ModalBody>
      ) : (
        <form onSubmit={handleSubmit}>
          <ModalBody>
            <CommentRulesNotice kind="progress_report" rule={rule} canEditLocked={canEditLocked} className="" showRequired={false} />

            {/* Term selector — collapsed by default, since it is almost always
                already correct and only occasionally needs changing. */}
            <div>
              <button
                type="button"
                onClick={() => setShowTermSelector(!showTermSelector)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-slate-700"
              >
                <CalendarDaysIcon className="h-4 w-4" />
                <span>{term || 'Select term'}</span>
                <ChevronDownIcon
                  className={`h-3 w-3 transition-transform ${showTermSelector ? 'rotate-180' : ''}`}
                />
              </button>
              {showTermSelector && (
                <div className="mt-2">
                  {loadingTerms ? (
                    <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                  ) : (
                    <SearchableSelect
                      options={terms.map((t) => ({
                        value: t.name,
                        label: `${t.name} (${t.academicYear})${t.isActive ? ' - Active' : ''}`,
                      }))}
                      value={term}
                      onChange={setTerm}
                      placeholder="Select term"
                      ariaLabel="Select term"
                    />
                  )}
                </div>
              )}
            </div>

            {commentsOnly ? (
            <Field label="Rating">
              <RatingButtons label="Rating" options={COMMENT_RATING_OPTIONS} value={workHabit} disabled={readOnly} onChange={(v) => pickRating('workHabit', v)} />
              <p className="mt-1 text-xs text-slate-500">Fills in the comment. The report prints the class&apos;s goals and the comment, not the rating.</p>
            </Field>
            ) : (
            <>
            <Field label="Core standards">
              <RatingButtons
                label="Core standards"
                options={CORE_STANDARDS_OPTIONS}
                value={coreStandards}
                suggested={readOnly ? null : suggestion}
                disabled={readOnly}
                onChange={(v) => pickRating('coreStandards', v)}
              />
              {!readOnly && !coreStandards && suggestion && typeof studentGrade === 'number' && (
                <p className="mt-1 text-xs text-violet-600">Suggested from {studentGrade.toFixed(1)}%. Pick it to confirm.</p>
              )}
            </Field>

            <Field label="Work habits">
              <RatingButtons label="Work habits" options={RATING_OPTIONS} value={workHabit} disabled={readOnly} onChange={(v) => pickRating('workHabit', v)} />
            </Field>

            <Field label="Behavior">
              <RatingButtons label="Behavior" options={RATING_OPTIONS} value={behavior} disabled={readOnly} onChange={setBehavior} />
            </Field>

            {/* AI feature info card */}
            {!commentsOnly && !readOnly && (
            <div className="relative overflow-hidden rounded-xl border border-purple-100/60 bg-gradient-to-br from-violet-50 via-purple-50 to-fuchsia-50 p-4">
              <div className="absolute right-0 top-0 h-24 w-24 -translate-y-1/2 translate-x-1/2 rounded-full bg-gradient-to-br from-purple-200/30 to-transparent blur-2xl" />
              <div className="relative flex gap-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-fuchsia-500 shadow-sm shadow-purple-200">
                  <SparklesIcon className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="mb-1 text-sm font-semibold text-purple-900">AI-powered comments</h4>
                  <p className="text-xs leading-relaxed text-purple-700/80">
                    Select <span className="font-medium text-purple-800">Core standards</span>, <span className="font-medium text-purple-800">Work habits</span>, and <span className="font-medium text-purple-800">Behavior</span> ratings above to enable AI generation.
                    {typeof studentGrade === 'number' ? (
                      <> The AI also uses the student&apos;s <span className="font-medium text-purple-800">grade ({studentGrade.toFixed(0)}%)</span>{coverage ? ` (based on ${coverage.assessed} of ${coverage.total} assessments)` : ''} to craft a personalized comment.</>
                    ) : studentGrade === null ? (
                      <> No work has been graded yet, so the comment will be based on the ratings alone.</>
                    ) : null}
                  </p>
                </div>
              </div>
            </div>
            )}
            </>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="pr-comment" className="block text-sm font-medium text-slate-700">
                  Comments
                </label>
                {!commentsOnly && !readOnly && (
                <div className="group relative">
                  <Button
                    type="button"
                    variant="violet"
                    onClick={handleGenerateAIComment}
                    loading={generatingAI}
                    disabled={ratingsIncomplete}
                    className="px-3 py-1.5 text-xs"
                  >
                    {!generatingAI && <SparklesIcon className="h-4 w-4" />}
                    {generatingAI ? 'Generating' : 'Generate with AI'}
                  </Button>
                  {ratingsIncomplete && (
                    <div className="pointer-events-none absolute bottom-full right-0 z-50 mb-2 whitespace-nowrap rounded-lg bg-slate-800 px-3 py-2 text-xs text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
                      <div className="flex items-center gap-1.5">
                        <InformationCircleIcon className="h-4 w-4 text-amber-400" />
                        <span>Please select Core Standards, Work Habits, and Behavior first</span>
                      </div>
                      <div className="absolute right-4 top-full border-4 border-transparent border-t-slate-800" />
                    </div>
                  )}
                </div>
                )}
              </div>
              <textarea
                id="pr-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                readOnly={readOnly}
                className={`${textareaClass} ${readOnly ? 'bg-slate-50 text-slate-600' : overLimitBox(commentState)}`}
                rows={4}
                placeholder={readOnly ? 'No comment' : commentsOnly ? 'Pick a rating, or write your own comment…' : 'Generate with AI, or write your own comment…'}
              />
              <CommentWordCount text={comment} limits={rule} saved={loadedComment} />
              {isStandard && !studentGender && commentContext && standardCommentUsesPronouns(picks, commentContext) && (
                <p className="mt-1 text-xs text-amber-700">No gender on file for {firstNameOf(studentName)}: check the pronouns.</p>
              )}
              {action === 'fill' && (
                <button
                  type="button"
                  onClick={() => setComment(standardText)}
                  className="mt-1 cursor-pointer text-xs font-medium text-emerald-700 hover:text-emerald-900"
                >
                  Fill from standard comments
                </button>
              )}
              {action === 'rebuild' &&
                (confirmRebuild ? (
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Replace your comment?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setComment(standardText);
                        setConfirmRebuild(false);
                      }}
                      className="cursor-pointer rounded-md bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-700"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRebuild(false)}
                      className="cursor-pointer rounded-md px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRebuild(true)}
                    className="mt-1 cursor-pointer text-xs font-medium text-emerald-700 hover:text-emerald-900"
                  >
                    Rebuild from standard comments
                  </button>
                ))}
            </div>
          </ModalBody>

          <ModalFooter>
            {!readOnly && incomplete && (
              <p className="mr-auto self-center text-xs font-medium text-amber-700" role="status">
                Fill in {missingFieldsText(missing, commentsOnly)} to save.
              </p>
            )}
            <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && (
              <Button type="submit" variant="primary" loading={saving} disabled={loading || loadingTerms || commentHeld || incomplete}>
                {saving ? 'Saving' : 'Save feedback'}
              </Button>
            )}
          </ModalFooter>
        </form>
      )}
    </Modal>
  );
};

export default ProgressReportModal;
