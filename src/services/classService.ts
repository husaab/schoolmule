// src/services/classService.ts

import apiClient from "./apiClient";
import {
  ClassPayload,
  ClassResponse,
  CreateClassResponse,
  AllClassesResponse,
} from "./types/class";
import { AllAssessmentsResponse } from "./types/assessment";
import {
  AllStudentsResponse,
  EnrollStudentPayload,
  EnrollStudentResponse,
  UnenrollStudentResponse,
} from "./types/student";
import { GradeValue } from "@/lib/schoolUtils";
import type { UpsertDraftRow } from "./types/grading";
import type { CourseSpan } from "./types/highSchool";

/**
 * Fetch all classes for a given school
 * @param school The school identifier
 * @returns A list of ClassPayload wrapped in a status/data envelope
 */
export const getAllClasses = async (
  school: string
): Promise<AllClassesResponse> => {
  return apiClient<AllClassesResponse>(
    `/classes?school=${encodeURIComponent(school)}`
  );
};

/**
 * Fetch a single class by its ID
 * @param id The class ID (UUID)
 */
export const getClassById = async (id: string): Promise<ClassResponse> => {
  return apiClient<ClassResponse>(`/classes/${id}`);
};

/**
 * Fetch classes filtered by grade within a specific school
 * @param school The school identifier
 * @param grade The grade number to filter
 */
export const getClassesByGrade = async (
  school: string,
  grade: number
): Promise<AllClassesResponse> => {
  return apiClient<AllClassesResponse>(
    `/classes/grade/${grade}?school=${encodeURIComponent(school)}`
  );
};

/**
 * Fetch classes for a given teacher name
 * @param teacherName The full name of the teacher
 */
export const getClassesByTeacher = async (
  teacherName: string
): Promise<AllClassesResponse> => {
  return apiClient<AllClassesResponse>(
    `/classes/teacher/${encodeURIComponent(teacherName)}`
  );
};

/** The high school course a class is given. On a change, null takes it away and a key left out keeps it. */
interface ClassCourseInput {
  courseId?: string | null;
  courseSpan?: CourseSpan;
}

/**
 * Create a new class
 * @param classData
 *    An object containing all required fields:
 *    - school
 *    - grade
 *    - subject
 *    - teacherName
 *    - teacherId
 */
export const createClass = async (
  classData: Omit<
    ClassPayload,
    "classId" | "createdAt" | "lastModifiedAt" | "additionalTeachers" | "course"
  > & { autoEnroll?: boolean } & ClassCourseInput
): Promise<CreateClassResponse> => {
  const body = {
    school:      classData.school,
    grade:       classData.grade,
    subject:     classData.subject,
    teacherName: classData.teacherName,
    teacherId:   classData.teacherId,
    termId:      classData.termId,
    termName:    classData.termName,
    autoEnroll:  classData.autoEnroll ?? true,
    ...(classData.courseId && { courseId: classData.courseId, courseSpan: classData.courseSpan }),
  };
  return apiClient<CreateClassResponse>(`/classes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body
  });
};

/**
 * Fetch classes for a given teacher ID (UUID)
 */
export const getClassesByTeacherId = async (
  teacherId: string
): Promise<AllClassesResponse> => {
  return apiClient<AllClassesResponse>(
    `/classes/teacher/id/${encodeURIComponent(teacherId)}`
  )
}

/**
 * Update an existing class (partial update)
 * @param id The class ID to update
 * @param updateData One or more of:
 *   { school, grade, subject, teacherName, teacherId }
 */
export const updateClass = async (
  id: string,
  updateData: Partial<
    Omit<ClassPayload, "classId" | "createdAt" | "lastModifiedAt" | "course">
  > & ClassCourseInput
): Promise<ClassResponse> => {
  // Convert our camelCase -> snake_case as expected by backend
  const body: Record<string, unknown> = {};
  if (updateData.school !== undefined)     body.school = updateData.school;
  if (updateData.grade !== undefined)      body.grade = updateData.grade;
  if (updateData.subject !== undefined)    body.subject = updateData.subject;
  if (updateData.teacherName !== undefined) body.teacherName = updateData.teacherName;
  if (updateData.teacherId   !== undefined) body.teacherId   = updateData.teacherId;
  if (updateData.termId !== undefined)     body.termId = updateData.termId;
  if (updateData.termName !== undefined)   body.termName = updateData.termName;
  if (updateData.courseId !== undefined)   body.courseId = updateData.courseId;
  if (updateData.courseSpan !== undefined) body.courseSpan = updateData.courseSpan;

  return apiClient<ClassResponse>(`/classes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body,
  });
};

/**
 * Delete a class by its ID
 * @param id The class ID to delete
 */
export const deleteClass = async (
  id: string
): Promise<{ status: string; message: string }> => {
  return apiClient<{ status: string; message: string }>(`/classes/${id}`, {
    method: "DELETE",
  });
};

/**
 * GET /classes/:classId/assessments
 * → List all assessments for a class
 * @param classId The class UUID
 */
export const getAssessmentsByClass = async (
  classId: string
): Promise<AllAssessmentsResponse> => {
  return apiClient<AllAssessmentsResponse>(
    `/classes/${classId}/assessments`
  );
};

/**
 * GET /classes/:classId/students
 * → List all students in a given class
 * @param classId The class UUID
 */
export const getStudentsInClass = async (
  classId: string
): Promise<AllStudentsResponse> => {
  return apiClient<AllStudentsResponse>(`/classes/${classId}/students`);
};

/**
 * POST /classes/:classId/students
 * → Enroll a student in a class
 * @param classId   The class UUID
 * @param payload   { studentId: string }
 */
export const enrollStudentInClass = async (
  classId: string,
  payload: EnrollStudentPayload
): Promise<EnrollStudentResponse> => {
  return apiClient<EnrollStudentResponse>(`/classes/${classId}/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  });
};

/**
 * DELETE /classes/:classId/students/:studentId
 * → Unenroll (remove) a student from a class
 * @param classId   The class UUID
 * @param studentId The student UUID
 */
export const unenrollStudentFromClass = async (
  classId: string,
  studentId: string
): Promise<UnenrollStudentResponse> => {
  return apiClient<UnenrollStudentResponse>(
    `/classes/${classId}/students/${studentId}`,
    {
      method: "DELETE",
    }
  );
};

/**
 * POST /classes/:classId/students/bulk
 * → Bulk-enroll students
 */
export const bulkEnrollStudentsToClass = async (
  classId: string,
  payload: BulkEnrollPayload
): Promise<BulkEnrollResponse> => {
  return apiClient<BulkEnrollResponse>(
    `/classes/${classId}/students/bulk`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    }
  );
};

export interface BulkEnrollPayload {
  /** If true, the backend will ignore studentIds and enroll every student in this class’s grade */
  enrollAllInGrade: boolean;
  /** Optional list of specific student UUIDs to enroll (ignored if enrollAllInGrade=true) */
  studentIds?: string[];
}

export interface BulkEnrollResponse {
  status: "success" | "failed";
  /** An array of objects showing which (classId, studentId) pairs were actually inserted */
  data: Array<{ classId: string; studentId: string }>;
  /** If something went wrong, the backend may include a message here */
  message?: string;
}

/**
 * POST /classes/:classId/students/bulk-unenroll
 * → Bulk-unenroll all students from a class
 */
export const bulkUnenrollStudentsFromClass = async (classId: string) => {
  return apiClient(
    `/classes/${classId}/students/bulk-unenroll`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }
  );
};

export const getScoresByClass = async (
  classId: string
): Promise<{ status: string; data: Array<{
    student_id: string;
    student_name: string;
    assessment_id: string;
    assessment_name: string;
    weight_percent: number;
    score: number | null;
  }>; message?: string }> => {
  return apiClient(`/studentAssessments/classes/${encodeURIComponent(classId)}/scores`);
};

export type ScoreStatus = 'graded' | 'missing' | 'excused';

export interface ScoreUpsertItem {
  studentId: string;
  assessmentId: string;
  /** null clears the cell back to "not yet graded". */
  score: number | null;
  /** Optional; sending a numeric score resets the status to graded server-side. */
  status?: ScoreStatus;
}

/** One saved cell as POST …/scores returns it. */
export interface UpsertedScoreRow {
  student_id: string;
  assessment_id: string;
  score: number | null;
  status: ScoreStatus;
}

/**
 * POST …/scores answers with the saved rows: `data` for live gradebook cells,
 * `drafts` for cells of turn-in columns that are not published yet (spec D3:
 * those wait on the students' submissions, not in the gradebook). A
 * plain-only save answers `drafts: []`; an older server sends none.
 */
export interface UpsertScoresResponse {
  status: string;
  data: UpsertedScoreRow[];
  drafts?: UpsertDraftRow[];
  message?: string;
}

export const upsertScoresByClass = async (
  classId: string,
  scores: ScoreUpsertItem[],
  opts: { keepalive?: boolean } = {}
): Promise<UpsertScoresResponse> => {
  return apiClient<UpsertScoresResponse>(`/studentAssessments/classes/${encodeURIComponent(classId)}/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { scores },
    keepalive: opts.keepalive,
  });
};

export interface ScoreStatusRow {
  student_id: string;
  assessment_id: string;
  score: number | null;
  status: ScoreStatus;
}

/**
 * Mark one cell missing (counts as 0), excused (never counts) or graded
 * (clears a flag). A category assessment id expands to all of its children,
 * which is why the response is an array.
 * PATCH /studentAssessments/classes/:classId/status
 */
export const setScoreStatus = async (
  classId: string,
  payload: { studentId: string; assessmentId: string; status: ScoreStatus }
) => {
  return apiClient<{ status: string; data: ScoreStatusRow[]; message?: string }>(
    `/studentAssessments/classes/${encodeURIComponent(classId)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    }
  );
};

interface ModifiedMarkTarget {
  studentId: string
  assessmentId: string
}

const modifiedMarkPath = (classId: string, { studentId, assessmentId }: ModifiedMarkTarget) =>
  `/studentAssessments/classes/${encodeURIComponent(classId)}/modified-marks/${encodeURIComponent(studentId)}/${encodeURIComponent(assessmentId)}`

/**
 * Mark a score as modified, with an optional label. A category id marks each
 * item in it. `published` says the family can already see this column: nothing
 * emails them, so the teacher is told.
 * PUT /studentAssessments/classes/:classId/modified-marks/:studentId/:assessmentId
 */
export const setModifiedMark = async (classId: string, payload: ModifiedMarkTarget & { label: string | null }) => {
  const res = await apiClient<{ status: string; published: boolean; message?: string }>(modifiedMarkPath(classId, payload), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: { label: payload.label },
  })
  return { published: Boolean(res.published) }
}

/** Remove the flag. The score stays. DELETE on the same path. */
export const clearModifiedMark = async (classId: string, payload: ModifiedMarkTarget) => {
  const res = await apiClient<{ status: string; published: boolean; message?: string }>(modifiedMarkPath(classId, payload), { method: 'DELETE' })
  return { published: Boolean(res.published) }
}

/**
 * NEW: Download the Excel (XLSX) file for this class’s gradebook.
 *
 * Returns a Promise<Blob>, which the caller can turn into a downloadable URL.
 */

// src/services/classService.ts


// Get token function (avoid circular import)
const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
};


export const downloadGradebookExcel = async (
  classId: string
): Promise<Blob> => {
  const baseURL = process.env.NEXT_PUBLIC_BASE_URL;
  const url = `${baseURL}/studentAssessments/classes/${encodeURIComponent(
    classId
  )}/scores/csv`;
  const token = getToken();
  const response = await fetch(url, {
    method: "GET",
    headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: `Bearer ${token}` })
        },
  });

  if (!response.ok) {
    throw new Error(`Failed to download gradebook: ${response.status}`);
  }
  return response.blob();
};

// ── Additional Teachers ──

export const addTeacherToClass = async (
  classId: string,
  teacherId: string
): Promise<{ status: string; data: { classId: string; teacherId: string; addedAt: string }; message?: string }> => {
  return apiClient(`/classes/${classId}/teachers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: { teacherId },
  });
};

export const removeTeacherFromClass = async (
  classId: string,
  teacherId: string
): Promise<{ status: string; message?: string }> => {
  return apiClient(`/classes/${classId}/teachers/${teacherId}`, {
    method: "DELETE",
  });
};

// ── Duplicate Class ──

export interface DuplicateClassPayload {
  grade: GradeValue;
  subject: string;
  teacherName: string;
  teacherId: string;
  termId: string;
  termName: string;
}

export interface DuplicateClassResponse {
  status: string;
  data: ClassPayload & {
    assessmentsCopied: number;
    studentsCopied: number;
  };
  message?: string;
}

export const duplicateClass = async (
  sourceClassId: string,
  payload: DuplicateClassPayload
): Promise<DuplicateClassResponse> => {
  return apiClient<DuplicateClassResponse>(
    `/classes/${sourceClassId}/duplicate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    }
  );
};