'use client'

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Navbar from '../../../components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import AssignHomeroomModal from '@/components/student/homeroom/AssignHomeroomModal';
import StudentAddModal from '@/components/student/add/studentAddModal';
import StudentExportModal from '@/components/student/export/StudentExportModal';
import ImportDialog from '@/components/listImport/ImportDialog';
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
import { ArchiveBoxArrowDownIcon, ArrowDownTrayIcon, ArrowUpTrayIcon, ArrowUturnLeftIcon, ChatBubbleLeftRightIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PencilIcon, PlusIcon, TrashIcon, UserGroupIcon, UserIcon } from '@heroicons/react/24/outline';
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
import { useAccess } from '@/hooks/useAccess';
import { useListImportOn } from '@/hooks/useListImportOn';
import { IMPORT_PARAM } from '@/lib/oneKindImport';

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

    const filters = useFilterParams({ transient: [IMPORT_PARAM] });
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
    // Full admins, where the server reads lists. Open is in the URL, so a link can open it.
    const offersImport = useListImportOn();
    const importing = offersImport && get(IMPORT_PARAM) === '1';
    const setImporting = (open: boolean) => setParams({ [IMPORT_PARAM]: open ? '1' : null });
    const mayExport = useAccess().can('students.export');
    const [exporting, setExporting] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<StudentPayload | null>(null);
    const [editStudent, setEditStudent] = useState<StudentPayload | null>(null);
    const [archiveTarget, setArchiveTarget] = useState<StudentPayload | null>(null);
    const [unarchiveTarget, setUnarchiveTarget] = useState<StudentPayload | null>(null);
    const [messageTarget, setMessageTarget] = useState<StudentPayload | null>(null);
    // Assign homeroom: null is the ordinary list, a set is ticking students.
    const [picking, setPicking] = useState<ReadonlySet<string> | null>(null);
    const [choosingTeacher, setChoosingTeacher] = useState(false);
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
    const setView = (next: StudentsView) => {
        setPicking(null);
        setParams({ archived: next === 'archived' ? '1' : null, deleted: next === 'deleted' ? '1' : null });
    };
    // Offered only while someone in the list has no homeroom.
    const ticking = view === 'active' && picking !== null;
    const offersHomeroom = view === 'active' && !ticking && !loading && !error && shown.some((s) => !s.homeroomTeacherId);
    // Ticks last while the search or grade changes, so a few can be found one by one.
    const picked = ticking ? students.filter((s) => picking.has(s.studentId)) : [];
    const pickedOutOfSight = picked.filter((s) => !shown.includes(s)).length;
    const allPicked = ticking && shown.length > 0 && shown.every((s) => picking.has(s.studentId));
    const pick = (ids: string[], on: boolean) => setPicking((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
    });
    const stopPicking = () => {
        setPicking(null);
        setChoosingTeacher(false);
    };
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
                    actions={<>
                        {mayExport && !showDeleted && !ticking && !loading && !error && shown.length > 0 && (
                            <button type="button" onClick={() => setExporting(true)} className={headerButton}>
                                <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
                                Export
                            </button>
                        )}
                        {view === 'active' && offersImport && (
                            <button type="button" onClick={() => setImporting(true)} className={headerButton}>
                                <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />
                                Import students
                            </button>
                        )}
                    </>}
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
                        {((filtering && !showDeleted && !loading && !error) || offersHomeroom) && (
                            <div className="flex w-full flex-wrap items-center gap-x-3 text-sm text-slate-500">
                                {filtering && (
                                    <p className="flex items-center gap-3">
                                        Showing {shown.length} of {students.length} students
                                        <button type="button" onClick={clearFilters} className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                                            Clear filters
                                        </button>
                                    </p>
                                )}
                                {offersHomeroom && (
                                    <button
                                        type="button"
                                        onClick={() => setPicking(new Set())}
                                        className="h-10 cursor-pointer rounded-lg px-2 text-slate-600 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent max-sm:-ml-2 sm:-mr-2 sm:ml-auto lg:h-8"
                                    >
                                        Assign homeroom
                                    </button>
                                )}
                            </div>
                        )}
                        {ticking && (
                            <div className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-accent-soft py-1.5 pl-3 pr-1.5 text-sm">
                                <p className="mr-auto font-medium text-slate-900" aria-live="polite">
                                    {picked.length === 0 ? 'Tick the students to assign' : `${picked.length} selected`}
                                    {pickedOutOfSight > 0 && <span className="font-normal text-slate-600"> ({pickedOutOfSight} not in this list)</span>}
                                </p>
                                <button type="button" onClick={stopPicking} className={`${headerButton} bg-white`}>Cancel</button>
                                <button type="button" onClick={() => setChoosingTeacher(true)} disabled={picked.length === 0} className={headerPrimary}>Choose teacher</button>
                            </div>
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
                                description={showArchived ? 'Students you archive are kept here.' : offersImport ? 'Import the list you already have, or add students one at a time.' : 'Add your first student to get started.'}
                                action={!showArchived && offersImport && <button type="button" onClick={() => setImporting(true)} className={headerButton}>Import students</button>}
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
                                <tr className={`border-b-2 border-(--tone) text-xs text-(--tone-ink) ${ticking ? '' : 'max-md:hidden'}`}>
                                    {ticking && (
                                        <th scope="col" className="w-10 p-0">
                                            <label className="flex h-10 cursor-pointer items-center pl-1">
                                                <input
                                                    type="checkbox"
                                                    checked={allPicked}
                                                    ref={(el) => { if (el) el.indeterminate = !allPicked && shown.some((s) => picking.has(s.studentId)); }}
                                                    onChange={(e) => pick(shown.map((s) => s.studentId), e.target.checked)}
                                                    aria-label="Select every student shown"
                                                    className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-accent focus:ring-accent"
                                                />
                                            </label>
                                        </th>
                                    )}
                                    <th scope="col" className={`${head} pl-0`}>{ticking ? <><span className="md:hidden">Select all</span><span className="max-md:hidden">Name</span></> : 'Name'}</th>
                                    <th scope="col" className={`${head} w-20 max-md:hidden`}>Grade</th>
                                    {!showArchived && <th scope="col" className={`${head} w-44 max-md:hidden`}>Homeroom</th>}
                                    <th scope="col" className={`${head} w-40 max-xl:hidden`}>OEN</th>
                                    <th scope="col" className={`${head} max-md:hidden`}>Parent contact</th>
                                    {showArchived && <th scope="col" className={`${head} w-32 max-md:hidden`}>Archived</th>}
                                    <th scope="col" className={`${head} w-24 max-md:hidden`}><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((student) => {
                                    const contact = contactOf(student);
                                    const isPicked = ticking && picking.has(student.studentId);
                                    const homeroomless = usesHomerooms && !student.homeroomTeacherId;
                                    return (
                                        <tr
                                            key={student.studentId}
                                            onClick={() => (ticking ? pick([student.studentId], !isPicked) : openProfile(student.studentId))}
                                            className={`h-14 cursor-pointer border-b border-line transition-colors ${isPicked ? 'bg-accent-soft/50' : 'hover:bg-side'}`}
                                        >
                                            {ticking && (
                                                <td className="w-10 p-0" onClick={(e) => e.stopPropagation()}>
                                                    <label className="flex h-12 cursor-pointer items-center pl-1">
                                                        <input
                                                            type="checkbox"
                                                            checked={isPicked}
                                                            onChange={(e) => pick([student.studentId], e.target.checked)}
                                                            aria-label={`Select ${student.name}`}
                                                            className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-accent focus:ring-accent"
                                                        />
                                                    </label>
                                                </td>
                                            )}
                                            <td className="py-1.5 pr-3">
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Avatar student name={student.name} avatar={studentAvatar(student)} photoUrl={student.photoUrl} size={32} />
                                                    <div className="min-w-0">
                                                        {ticking ? (
                                                            <span className="block truncate font-medium text-slate-900">{student.name}</span>
                                                        ) : (
                                                            <StudentNameLink studentId={student.studentId} className="block truncate font-medium text-slate-900 hover:underline">
                                                                {student.name}
                                                            </StudentNameLink>
                                                        )}
                                                        <p className="truncate text-xs text-slate-500 md:hidden">
                                                            {[student.grade ? `Grade ${getGradeLabel(student.grade)}` : null, homeroomless ? 'No homeroom' : ticking ? student.homeroomTeacherName : null, ticking ? null : contact].filter(Boolean).join(' · ')}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={cell}>
                                                {student.grade ? getGradeLabel(student.grade) : '–'}
                                            </td>
                                            {!showArchived && (
                                                <td className={`${cell} truncate`}>
                                                    {homeroomless ? <span className="text-amber-800">No homeroom</span> : student.homeroomTeacherName ?? '–'}
                                                </td>
                                            )}
                                            <td className={`${cell} tabular-nums max-xl:hidden`}>{student.oen || '–'}</td>
                                            <td className={`${cell} truncate`}>{contact ?? <span className="text-slate-500">None on file</span>}</td>
                                            {showArchived && (
                                                <td className={cell}>{student.archivedAt ? new Date(student.archivedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '–'}</td>
                                            )}
                                            {/* The row itself opens the profile, so these keep their clicks to themselves. */}
                                            <td className={`w-24 py-0.5 ${ticking ? 'max-md:hidden' : ''}`} onClick={(e) => e.stopPropagation()}>
                                                <div className={`flex items-center justify-end ${ticking ? 'invisible' : ''}`}>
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
                {choosingTeacher && picked.length > 0 && (
                    <AssignHomeroomModal
                        students={picked}
                        onClose={() => setChoosingTeacher(false)}
                        onSaved={() => {
                            stopPicking();
                            loadStudents();
                        }}
                    />
                )}

                {exporting && (
                    <StudentExportModal
                        studentIds={shown.map((s) => s.studentId)}
                        total={students.length}
                        grade={gradeFilter}
                        archived={showArchived}
                        onClose={() => setExporting(false)}
                    />
                )}

                <StudentAddModal
                    isOpen={showAddModal}
                    onClose={() => setShowAddModal(false)}
                    onAdd={() => loadStudents()}
                />

                <ImportDialog kind="students" isOpen={importing} onClose={() => setImporting(false)} onChanged={loadStudents} />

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