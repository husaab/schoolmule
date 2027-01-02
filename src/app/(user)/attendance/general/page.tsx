'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import AttendanceRoll from '@/components/attendance/AttendanceRoll';
import { headerButton } from '@/components/shell/PageHeader';
import { savedDayFromEntries, type AttendanceChanges } from '@/lib/attendanceRoll';
import { getAllStudents } from '@/services/studentService';
import { getAbsenceReports, getAbsenceSettings, getGeneralAttendanceByDate, getSignIns, submitGeneralAttendance } from '@/services/attendanceService';
import { useUserStore } from '@/store/useUserStore';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import { generalAttendanceTopic } from '@/lib/muley/dataChanges';

const changeTopics = (date: string) => [generalAttendanceTopic(date)];
const loadReports = (date: string) => getAbsenceReports(date);
const loadSignIns = (date: string) => getSignIns(date);

function GeneralAttendanceContent() {
  const school = useUserStore((state) => state.user.school);
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId);

  const loadRoster = useCallback(async () => {
    const res = await getAllStudents(school!);
    if (res.status !== 'success') throw new Error(res.message || "The students couldn't be loaded.");
    return res.data;
  }, [school]);

  const loadMarks = useCallback(
    async (date: string) => {
      const res = await getGeneralAttendanceByDate(date, school!);
      if (res.status !== 'success') throw new Error("This day's attendance couldn't be loaded.");
      return savedDayFromEntries(res.data);
    },
    [school],
  );

  const save = useCallback(
    async (date: string, changes: AttendanceChanges) => {
      const res = await submitGeneralAttendance({ attendanceDate: date, ...changes, school: school! });
      if (res.status !== 'success') throw new Error(res.message || 'Failed to save attendance');
    },
    [school],
  );

  // Whoever takes attendance should know that saving writes to families.
  const [tells, setTells] = useState<'' | 'absent' | 'absent or late'>('');
  useEffect(() => {
    getAbsenceSettings().then((s) => setTells(s.notifyLate ? 'absent or late' : s.notifyAbsent ? 'absent' : ''), () => {});
  }, []);

  if (!school) return null;

  return (
    // Keyed by school year: the students and their marks are the selected year's.
    <AttendanceRoll
      key={selectedYearId ?? 'current'}
      title="General Attendance"
      note={`Each saved mark also goes into the student's classes that day.${tells ? ` Families of students marked ${tells} today hear about it 10 minutes after you save, unless they told the school.` : ''}`}
      extra={<Link href="/attendance/absences" className={headerButton}>Absences</Link>}
      loadRoster={loadRoster}
      loadMarks={loadMarks}
      loadReports={loadReports}
      loadSignIns={loadSignIns}
      changeTopics={changeTopics}
      save={save}
      byGrade
    />
  );
}

// AttendanceRoll reads the search params, so the page body needs a Suspense
// boundary for the static prerender.
export default function GeneralAttendancePage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white pb-24">
        <Suspense fallback={null}>
          <GeneralAttendanceContent />
        </Suspense>
      </main>
    </>
  );
}
