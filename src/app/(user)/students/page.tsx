'use client'

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Navbar from '../../../components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import StudentAddModal from '@/components/student/add/studentAddModal';
import StudentDeleteModal from '@/components/student/delete/studentDeleteModal';
import RecentlyDeletedStudents from '@/components/student/delete/RecentlyDeletedStudents';
import StudentEditModal from '@/components/student/edit/studentEditModal';
import StudentArchiveModal from '@/components/student/archive/studentArchiveModal';
import StudentUnarchiveModal from '@/components/student/archive/studentUnarchiveModal';
import { getAllStudents, getArchivedStudents } from '@/services/studentService';
import { StudentPayload } from '@/services/types/student';
import { useUserStore } from '@/store/useUserStore';
import { effectiveStaffRole } from '@/lib/permissions';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import { ArchiveBoxArrowDownIcon, ArrowUturnLeftIcon, ChatBubbleLeftRightIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PencilIcon, PlusIcon, TrashIcon, UserGroupIcon, UserIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import StudentNameLink from '@/components/student/profile/StudentNameLink';
import Avatar from '@/components/avatar/Avatar';
import { studentAvatar } from '@/lib/studentAvatar';
import { useStudentProfile } from '@/hooks/useStudentProfile';
import { useStudentProfileStore } from '@/store/useStudentProfileStore';
import NewConversationModal from '@/components/messaging/NewConversationModal';
import Spinner from '@/components/Spinner';
import KebabMenu, { type KebabItem } from '@/components/classes/shared/KebabMenu';
import EmptyState from '@/components/ui/EmptyState';
import FilterChips from '@/components/shared/FilterChips';
import SearchField from '@/components/shared/SearchField';
import Segmented from '@/components/shared/Segmented';
import PageHeader, { PAGE, PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader';
import { gradeChips } from '@/lib/gradeChips';
import { getGradeNumericValue, getGradeLabel } from '@/lib/schoolUtils';
import { useFilterParams, useDebouncedParam } from '@/hooks/useFilterParams';

type StudentsView = 'active' | 'archived' | 'deleted';
const VIEWS: { id: StudentsView; label: string }[] = [
    { id: 'active', label: 'Active' },
    { id: 'archived', label: 'Archived' },
    { id: 'deleted', label: 'Deleted' },
];

const head = 'py-2 pl-0 pr-3 font-medium';
const cell = 'py-1.5 pr-3 text-slate-600 max-md:hidden';

/** Whose name stands beside the student: the first parent on file. */
const contactOf = (student: StudentPayload): string | null =>
    [student.mother.name, student.father.name].find((name) => name && name.toLowerCase() !== 'n/a') || null;

const StudentsContent = () => {

    const filters = useFilterParams();
  const { get, setParams } = filters;
    const [students, setStudents] = useState<StudentPayload[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Free-text search keeps local state for snappy typing, seeded from URL.
    const [searchTerm, setSearchTerm] = useDebouncedParam(filters, 'q');
    const user = useUserStore((state) => state.user);
    const selectedYearId = useSchoolYearStore((s) => s.selectedYearId);
    // Filters live in the URL so Back/refresh/share restore them.
    const gradeFilter = get('grade');
    const showDeleted = get('deleted') === '1';
    const showArchived = !showDeleted && get('archived') === '1';
    const [showAddModal, setShowAddModal] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<StudentPayload | null>(null);
    const [editStudent, setEditStudent] = useState<StudentPayload | null>(null);
    const [archiveTarget, setArchiveTarget] = useState<StudentPayload | null>(null);
    const [unarchiveTarget, setUnarchiveTarget] = useState<StudentPayload | null>(null);
    const [messageTarget, setMessageTarget] = useState<StudentPayload | null>(null);
    const router = useRouter();
    // Rows open the student's full profile as a modal over this list.
    const { open: openProfile } = useStudentProfile();
    // ...which bumps this when it edits, archives or deletes someone.
    const profileChanges = useStudentProfileStore((s) => s.changeVersion);

    const loadStudents = useCallback(async () => {
        if (!user.school) return;
        
        setLoading(true);
        setError(null);
        
        try {
            const response = showArchived 
                ? await getArchivedStudents(user.school)
                : await getAllStudents(user.school);
                
            if (response.status === 'success') {
                setStudents(response.data);
            } else {
                setError(response.message || 'Failed to load students');
            }
        } catch (err) {
            console.error('Error loading students:', err);
            setError('Error loading students');
        } finally {
            setLoading(false);
        }
    }, [user.school, showArchived, selectedYearId, profileChanges]); // refetch when the selected school year changes, or the profile modal changed a student

    useEffect(() => {
        loadStudents();
    }, [user.school, loadStudents]);

    const needle = searchTerm.trim().toLowerCase();
    const shown = students
        .filter((s) => !needle || s.name.toLowerCase().includes(needle))
        .filter((s) => gradeFilter === '' || String(s.grade) === gradeFilter)
        .sort((a, b) => getGradeNumericValue(a.grade) - getGradeNumericValue(b.grade) || a.name.localeCompare(b.name));
    const chips = gradeChips(students, gradeFilter);
    // Say who has no homeroom, unless the school doesn't use homerooms at all.
    const usesHomerooms = !showArchived && students.some((s) => s.homeroomTeacherId);

    const view: StudentsView = showDeleted ? 'deleted' : showArchived ? 'archived' : 'active';
    const setView = (next: StudentsView) =>
        setParams({ archived: next === 'archived' ? '1' : null, deleted: next === 'deleted' ? '1' : null });
    const filtering = Boolean(needle || gradeFilter);
    const clearFilters = () => setParams({ q: null, grade: null });

    const rowMenu = (student: StudentPayload): KebabItem[] => [
        { key: 'open', label: 'Open profile', icon: UserIcon, onSelect: () => openProfile(student.studentId) },
        ...(showArchived
            ? [{ key: 'restore', label: 'Restore', icon: ArrowUturnLeftIcon, onSelect: () => setUnarchiveTarget(student) }]
            : [
                { key: 'edit', label: 'Edit', icon: PencilIcon, onSelect: () => setEditStudent(student) },
                { key: 'archive', label: 'Archive', icon: ArchiveBoxArrowDownIcon, onSelect: () => setArchiveTarget(student) },
                { key: 'delete', label: 'Delete', icon: TrashIcon, tone: 'danger' as const, separatorBefore: true, onSelect: () => setDeleteTarget(student) },
            ]),
    ];

    return (
        <>
            <Navbar />
            <Sidebar />
            <main className={PAGE}>
                <PageHeader
                    title="Students"
                    meta={!showDeleted && !loading && !error ? `${students.length} ${view}` : undefined}
                    primary={view === 'active' && (
                        <button type="button" onClick={() => setShowAddModal(true)} className={headerPrimary}>
                            <PlusIcon className="h-4 w-4" aria-hidden="true" />
                            Add student
                        </button>
                    )}
                />

                <div className={PAGE_BODY}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-white pb-2 pt-1 sm:sticky sm:top-page-bar sm:z-20">
                        <SearchField label="Find a student" value={searchTerm} onChange={setSearchTerm} className="w-full sm:w-56" />
                        {chips.length > 2 && <FilterChips label="Grade" options={chips} value={gradeFilter} onChange={(v) => setParams({ grade: v })} />}
                        <Segmented label="Which students" options={VIEWS} value={view} onChange={setView} className="sm:ml-auto" />
                        {filtering && !showDeleted && !loading && !error && (
                            <p className="flex w-full items-center gap-3 text-sm text-slate-500">
                                Showing {shown.length} of {students.length} students
                                <button type="button" onClick={clearFilters} className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                                    Clear filters
                                </button>
                            </p>
                        )}
                    </div>

                    {showDeleted ? (
                        <RecentlyDeletedStudents searchTerm={searchTerm} gradeFilter={gradeFilter} yearKey={selectedYearId} />
                    ) : loading ? (
                        <div className="flex justify-center py-12">
                            <Spinner size="lg" />
                        </div>
                    ) : error ? (
                        <EmptyState
                            icon={ExclamationTriangleIcon}
                            iconClassName="text-rose-400"
                            title="The students couldn't be loaded"
                            description={error}
                            action={<button type="button" onClick={() => loadStudents()} className={headerButton}>Try again</button>}
                        />
                    ) : shown.length === 0 ? (
                        students.length === 0 ? (
                            <EmptyState
                                icon={UserGroupIcon}
                                title={showArchived ? 'No archived students' : 'No students yet'}
                                description={showArchived ? 'Students you archive are kept here.' : 'Add your first student to get started.'}
                            />
                        ) : (
                            <EmptyState
                                icon={MagnifyingGlassIcon}
                                title="No students match"
                                description="Try another name or grade."
                                action={<button type="button" onClick={clearFilters} className={headerButton}>Clear filters</button>}
                            />
                        )
                    ) : (
                        <table className="w-full table-fixed text-left text-sm">
                            <thead>
                                <tr className="border-b border-slate-300 text-xs text-slate-600 max-md:hidden">
                                    <th scope="col" className={`${head} pl-0`}>Name</th>
                                    <th scope="col" className={`${head} w-32`}>Grade</th>
                                    <th scope="col" className={`${head} w-40 max-lg:hidden`}>OEN</th>
                                    <th scope="col" className={head}>Parent contact</th>
                                    {showArchived && <th scope="col" className={`${head} w-32`}>Archived</th>}
                                    <th scope="col" className={`${head} w-24`}><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((student) => {
                                    const contact = contactOf(student);
                                    const homeroomless = usesHomerooms && !student.homeroomTeacherId;
                                    return (
                                        <tr
                                            key={student.studentId}
                                            onClick={() => openProfile(student.studentId)}
                                            className="h-12 cursor-pointer border-b border-line transition-colors hover:bg-side"
                                        >
                                            <td className="py-1.5 pr-3">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Avatar student name={student.name} avatar={studentAvatar(student)} photoUrl={student.photoUrl} size={28} />
                                                    <div className="min-w-0">
                                                        <StudentNameLink studentId={student.studentId} className="block truncate font-medium text-slate-900 hover:underline">
                                                            {student.name}
                                                        </StudentNameLink>
                                                        <p className="truncate text-xs text-slate-500 md:hidden">
                                                            {[student.grade ? `Grade ${getGradeLabel(student.grade)}` : null, homeroomless ? 'No homeroom' : null, contact].filter(Boolean).join(' · ')}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={cell}>
                                                {student.grade ? getGradeLabel(student.grade) : '–'}
                                                {homeroomless && <span className="ml-2 text-xs text-amber-800">No homeroom</span>}
                                            </td>
                                            <td className={`${cell} tabular-nums max-lg:hidden`}>{student.oen || '–'}</td>
                                            <td className={`${cell} truncate`}>{contact ?? <span className="text-slate-500">None on file</span>}</td>
                                            {showArchived && (
                                                <td className={cell}>{student.archivedAt ? new Date(student.archivedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '–'}</td>
                                            )}
                                            {/* The row itself opens the profile, so these keep their clicks to themselves. */}
                                            <td className="w-24 py-0.5" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end">
                                                    {!showArchived && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setMessageTarget(student)}
                                                            aria-label={`Message ${student.name}'s family`}
                                                            title="Message family"
                                                            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                                        >
                                                            <ChatBubbleLeftRightIcon className="h-5 w-5" aria-hidden="true" />
                                                        </button>
                                                    )}
                                                    <KebabMenu label={`Options for ${student.name}`} items={rowMenu(student)} />
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Modals */}
                <StudentAddModal
                    isOpen={showAddModal}
                    onClose={() => setShowAddModal(false)}
                    onAdd={() => loadStudents()}
                />

                {editStudent && (
                    <StudentEditModal
                        isOpen={!!editStudent}
                        onClose={() => setEditStudent(null)}
                        student={editStudent}
                        onUpdate={() => loadStudents()}
                    />
                )}

                {deleteTarget && (
                    <StudentDeleteModal
                        isOpen={!!deleteTarget}
                        onClose={() => setDeleteTarget(null)}
                        student={deleteTarget}
                        onDeleted={() => loadStudents()}
                    />
                )}

                {archiveTarget && (
                    <StudentArchiveModal
                        isOpen={!!archiveTarget}
                        onClose={() => setArchiveTarget(null)}
                        student={archiveTarget}
                        onArchived={() => loadStudents()}
                    />
                )}

                {unarchiveTarget && (
                    <StudentUnarchiveModal
                        isOpen={!!unarchiveTarget}
                        onClose={() => setUnarchiveTarget(null)}
                        student={unarchiveTarget}
                        onUnarchived={() => loadStudents()}
                    />
                )}

                <NewConversationModal
                        isOpen={messageTarget !== null}
                        onClose={() => setMessageTarget(null)}
                        tone="staff"
                        role={effectiveStaffRole(user, 'messages.all')}
                        preset={messageTarget ? { studentId: messageTarget.studentId, mode: 'general' } : undefined}
                        onCreated={(thread) => {
                            setMessageTarget(null)
                            router.push(`/messages?thread=${encodeURIComponent(thread.conversation.conversationId)}`)
                        }}
                    />
            </main>
        </>
    );

};

const StudentsPage = () => (
    <Suspense fallback={<main className={PAGE} />}>
        <StudentsContent />
    </Suspense>
);

export default StudentsPage;