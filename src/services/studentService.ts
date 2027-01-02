import apiClient from './apiClient';
import { postForPdf } from '@/lib/pdfDownload';
import type { ExportColumn, ExportFormat } from '@/lib/studentExport';
import { StudentResponse, AllStudentsResponse, StudentWriteBody, ArchiveStudentResponse } from './types/student';

export const getAllStudents = async (
  school: string
): Promise<AllStudentsResponse> => {
  return apiClient<AllStudentsResponse>(`/students?school=${encodeURIComponent(school)}`);
};

/**
 * Fetch a single student by ID
 * @param id The student ID
 */
export const getStudentById = async (
  id: string
): Promise<StudentResponse> => {
  return apiClient<StudentResponse>(`/students/${id}`);
};

/**
 * Create a new student
 * @param studentData Partial student fields; only name and school are required
 */
export const createStudent = async (
  studentData: StudentWriteBody
): Promise<StudentResponse> => {
  return apiClient<StudentResponse>(`/students`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: studentData,
  });
};

/**
 * Update an existing student (partial)
 * @param id The student ID
 * @param updateData Fields to update
 */
export const updateStudent = async (
  id: string,
  updateData: Partial<StudentWriteBody>
): Promise<StudentResponse> => {
  return apiClient<StudentResponse>(`/students/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: updateData,
  });
};

/**
 * Give many students the same homeroom teacher, or none (null). Replaces the
 * one they have. All or nothing: a student who left the list fails the whole call.
 */
export const setHomeroom = async (
  studentIds: string[],
  homeroomTeacherId: string | null
): Promise<{ status: string; data: { changed: number } }> =>
  apiClient(`/students/homeroom`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: { studentIds, homeroomTeacherId },
  });

/**
 * Delete a student by ID
 * @param id The student ID
 */
export const deleteStudent = async (
  id: string
): Promise<{ status: string; message: string }> => {
  return apiClient<{ status: string; message: string }>(`/students/${id}`, {
    method: 'DELETE',
  });
};

/**
 * Get all archived students for a school
 * @param school The school identifier
 */
export const getArchivedStudents = async (
  school: string
): Promise<AllStudentsResponse> => {
  return apiClient<AllStudentsResponse>(`/students/archived?school=${encodeURIComponent(school)}`);
};

/**
 * Get all students including archived ones for a school
 * @param school The school identifier
 */
export const getAllStudentsWithArchived = async (
  school: string
): Promise<AllStudentsResponse> => {
  return apiClient<AllStudentsResponse>(`/students/all?school=${encodeURIComponent(school)}`);
};

/**
 * Archive a student
 * @param id The student ID to archive
 */
export const archiveStudent = async (
  id: string
): Promise<ArchiveStudentResponse> => {
  return apiClient<ArchiveStudentResponse>(`/students/${id}/archive`, {
    method: 'POST',
  });
};

/**
 * Unarchive (restore) a student
 * @param id The student ID to unarchive
 */
export const unarchiveStudent = async (
  id: string
): Promise<ArchiveStudentResponse> => {
  return apiClient<ArchiveStudentResponse>(`/students/${id}/unarchive`, {
    method: 'POST',
  });
};

/** A student in Recently deleted: hidden everywhere, every record kept. */
export interface DeletedStudent {
  studentId: string
  name: string
  grade: string | null
  oen: string | null
  homeroomTeacherId: string | null
  /** Restore puts them back in Archived rather than the active list. */
  wasArchived: boolean
  deletedAt: string
  deletedBy: string | null
  deletedByName: string | null
  avatar?: string | null
  photoUrl?: string | null
}

/** Recently deleted: this school year's deleted students, newest first. */
export const getDeletedStudents = async (): Promise<{ status: string; data: DeletedStudent[] }> =>
  apiClient<{ status: string; data: DeletedStudent[] }>('/students/deleted')

/** Undo a delete: back to the list, or to Archived if they had been archived. */
export const restoreStudent = async (
  id: string
): Promise<{ status: string; message: string; data: { studentId: string; isArchived: boolean } }> =>
  apiClient(`/students/${id}/restore`, { method: 'POST' })

/** The columns this person may export: SchoolMule's, then the school's own fields. */
export const getExportColumns = async (): Promise<ExportColumn[]> =>
  (await apiClient<{ data: { columns: ExportColumn[] } }>('/students/export/columns')).data.columns;

/** Saves these students as a spreadsheet with the picked columns. */
export const exportStudents = (what: { studentIds: string[]; columns: string[]; format: ExportFormat }, filename: string) =>
  postForPdf('/students/export', what, filename);
