'use client';

import { useEffect, useState, Suspense } from 'react';
import { useUserStore } from '@/store/useUserStore';
import { canAny } from '@/lib/permissions';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import { getClassesByTeacherId, getAllClasses } from '@/services/classService';
import { useRouter } from 'next/navigation';
import { ClassPayload } from '@/services/types/class';
import { useSchoolGrades } from '@/hooks/useSchoolGrades';
import { ClipboardDocumentCheckIcon, } from '@heroicons/react/24/outline';
import Spinner from '@/components/Spinner';
import { useFilterParams } from '@/hooks/useFilterParams';
import { getTermsBySchool } from '@/services/termService';
import { TermPayload } from '@/services/types/term';
import { currentTermClasses } from '@/lib/classListFilters';
import { activeTermNames } from '@/lib/terms';
import SearchableSelect from '@/components/ui/SearchableSelect';
import PageHeader, { PAGE_BODY } from '@/components/shell/PageHeader'
import GroupHeading from '@/components/shared/GroupHeading'
import Link from 'next/link'
import { ChevronRightIcon } from '@heroicons/react/24/outline'

const ClassAttendanceDashboardContent = () => {
  const user = useUserStore((state) => state.user);
  const seesAllClasses = canAny(user, ['attendance.classes', 'classes.all']);
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId);
  const router = useRouter();
  const { get, setParams } = useFilterParams();
  const [classes, setClasses] = useState<ClassPayload[]>([]);
  const [loading, setLoading] = useState(true);
  const [terms, setTerms] = useState<TermPayload[]>([]);
  const [termsLoaded, setTermsLoaded] = useState(false);
  // Filter lives in the URL so Back/refresh/share restore it.
  const gradeFilter = get('grade');
  const [collapsedGrades, setCollapsedGrades] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    // Every class for attendance.classes or classes.all; the classes they teach otherwise.
    if (seesAllClasses) {
      getAllClasses(user.school!).then((res) => {
        if (res.status === 'success') {
          setClasses(res.data);
        } else {
          console.error(res.message || 'Failed to load classes');
        }
        setLoading(false);
      });
    } else {
      getClassesByTeacherId(user.id).then((res) => {
        if (res.status === 'success') {
          setClasses(res.data);
        } else {
          console.error(res.message || 'Failed to load classes');
        }
        setLoading(false);
      });
    }
  }, [user?.id, seesAllClasses, user.school, selectedYearId]); // refetch when the selected school year changes

  // A class exists once per term; only the active term's belong on this page.
  useEffect(() => {
    if (!user?.school) return;
    getTermsBySchool(user.school)
      .then((res) => setTerms(res.data || []))
      .catch(() => setTerms([]))
      .finally(() => setTermsLoaded(true));
  }, [user?.school, selectedYearId]); // term list is year-scoped server-side

  const termClasses = currentTermClasses(classes, activeTermNames(terms));

  const availableGrades = useSchoolGrades().options;

  const filteredClasses = termClasses.filter((c) => {
    return gradeFilter === '' || String(c.grade) === gradeFilter;
  });

  const toggleGrade = (grade: string) => {
    setCollapsedGrades((prev) => {
      const next = new Set(prev);
      if (next.has(grade)) next.delete(grade);
      else next.add(grade);
      return next;
    });
  };

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader title="Class Attendance" meta={loading || !termsLoaded ? undefined : `${filteredClasses.length} ${filteredClasses.length === 1 ? 'class' : 'classes'}`} />
        <div className={PAGE_BODY}>
          <div className="bg-white">
            <div className="sticky top-page-bar z-10 flex items-center gap-3 bg-white pb-3">
              <SearchableSelect
                value={gradeFilter}
                onChange={(v) => setParams({ grade: v })}
                options={availableGrades.map((g) => ({ value: String(g.value), label: `Grade ${g.label}` }))}
                allLabel="All Grades"
                ariaLabel="Filter by Grade"
                searchPlaceholder="Search grades…"
                className="w-48"
              />
              {gradeFilter && (
                <button type="button" onClick={() => setParams({ grade: null })} className="cursor-pointer text-sm font-medium text-accent hover:text-accent-strong">
                  Clear filter
                </button>
              )}
            </div>

            {/* Classes Content */}
            <div>
              {loading || !termsLoaded ? (
                <div className="flex justify-center py-12">
                  <Spinner size="lg" />
                </div>
              ) : filteredClasses.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center">
                    <ClipboardDocumentCheckIcon className="h-8 w-8 text-slate-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2">No Classes Found</h3>
                  <p className="text-sm text-slate-500">
                    {termClasses.length === 0
                      ? "You haven't been assigned any classes yet."
                      : 'Try adjusting your filter.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Class Sections by Grade */}
                  {availableGrades.map((gradeOption) => {
                    const classesForGrade = filteredClasses.filter((c) => String(c.grade) === String(gradeOption.value));
                    if (classesForGrade.length === 0) return null;

                    const isCollapsed = collapsedGrades.has(String(gradeOption.value));

                    return (
                      <div key={gradeOption.value}>
                        <GroupHeading
                          label={`Grade ${gradeOption.label}`}
                          count={`${classesForGrade.length} ${classesForGrade.length === 1 ? 'class' : 'classes'}`}
                          collapsed={isCollapsed}
                          onToggle={() => toggleGrade(String(gradeOption.value))}
                        />

                        {!isCollapsed && (
                          <div className="divide-y divide-line border-y border-line">
                            {classesForGrade.map((cls) => (
                              <Link
                                key={cls.classId}
                                href={`/attendance/class/${cls.classId}`}
                                className="flex min-h-14 items-center gap-3 px-1 py-2 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-slate-900">{cls.subject}</span>
                                  <span className="block truncate text-xs text-slate-500">
                                    {[cls.teacherName || 'No teacher assigned', ...(cls.additionalTeachers ?? []).map((t) => t.fullName)].join(', ')}
                                  </span>
                                </span>
                                <span className="shrink-0 text-sm font-medium text-accent">Take attendance</span>
                                <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
};

const ClassAttendanceDashboard = () => (
  <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
    <ClassAttendanceDashboardContent />
  </Suspense>
);

export default ClassAttendanceDashboard;
