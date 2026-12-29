// src/services/assessmentService.ts

import type { MaxChangeMode } from '@/lib/maxChange'
import apiClient from './apiClient'
import {
  AssessmentPayload,
  AssessmentResponse,
  AllAssessmentsResponse,
  AssessmentRegroupResponse,
  CreateAssessmentRequest,
  ParentAssessmentCreateResponse,
} from './types/assessment'

/**
 * Fetch a single assessment by its ID
 * GET /assessments/:id
 */
export const getAssessmentById = async (
  id: string
): Promise<AssessmentResponse> => {
  return apiClient<AssessmentResponse>(`/assessments/${id}`)
}

/**
 * Fetch all assessments belonging to a given class
 * GET /assessments/class/:classId
 */
export const getAssessmentsByClass = async (
  classId: string
): Promise<AllAssessmentsResponse> => {
  return apiClient<AllAssessmentsResponse>(
    `/assessments/class/${encodeURIComponent(classId)}`
  )
}

/**
 * Create a new assessment (can be standalone, parent, or child)
 * POST /assessments
 *
 * @param payload  Assessment creation payload with optional parent-child fields
 */
export const createAssessment = async (
  payload: CreateAssessmentRequest
): Promise<AssessmentResponse | ParentAssessmentCreateResponse> => {
  return apiClient<AssessmentResponse | ParentAssessmentCreateResponse>(`/assessments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  })
}

/**
 * Update an existing assessment (PATCH)
 * PATCH /assessments/:id
 *
 * @param id         Assessment UUID
 * @param payload    One or more of:
 *   - classId?:       string
 *   - name?:          string
 *   - weightPercent?: number
 */
export const updateAssessment = async (
  id: string,
  payload: Partial<
    Omit<AssessmentPayload, 'assessmentId' | 'createdAt' | 'lastModifiedAt'>
  > & { maxChange?: MaxChangeMode }
): Promise<AssessmentResponse> => {
  return apiClient<AssessmentResponse>(`/assessments/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  })
}

const regroupPath = (classId: string, assessmentId: string, action: 'move' | 'make-category') =>
  `/classroom/classes/${encodeURIComponent(classId)}/assessments/${encodeURIComponent(assessmentId)}/${action}`

/**
 * Move an assessment into a category, or out on its own (categoryId null). It
 * keeps its points; the categories it joins and leaves grow and shrink.
 * POST /classroom/classes/:classId/assessments/:id/move
 */
export const moveAssessment = async (
  classId: string,
  assessmentId: string,
  categoryId: string | null
): Promise<AssessmentRegroupResponse> =>
  apiClient<AssessmentRegroupResponse>(regroupPath(classId, assessmentId, 'move'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { categoryId },
  })

/**
 * Turn an assessment that counts on its own into a multiple assessment that
 * holds it (same name, points and place).
 * POST /classroom/classes/:classId/assessments/:id/make-category
 */
export const makeAssessmentCategory = async (
  classId: string,
  assessmentId: string
): Promise<AssessmentRegroupResponse> =>
  apiClient<AssessmentRegroupResponse>(regroupPath(classId, assessmentId, 'make-category'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {},
  })

/**
 * Delete an assessment by its ID
 * DELETE /assessments/:id
 */
export const deleteAssessment = async (
  id: string
): Promise<{ status: string; message: string }> => {
  return apiClient<{ status: string; message: string }>(`/assessments/${id}`, {
    method: 'DELETE',
  })
}

export interface StudentAssessmentPayload {
  studentId: string;
  assessmentId: string;
  score: number | null;
}

/**
 * Response wrapper for single student-assessment fetch
 */
export interface StudentAssessmentResponse {
  status: string;
  data: StudentAssessmentPayload | null;
  message?: string;
}

/**
 * Fetch a single student-assessment by student and assessment IDs
 * GET /api/studentAssessments/:studentId/:assessmentId
 */
export const getStudentAssessment = async (
  studentId: string,
  assessmentId: string
): Promise<StudentAssessmentResponse> => {
  return apiClient<StudentAssessmentResponse>(
    `/studentAssessments/${encodeURIComponent(studentId)}/${encodeURIComponent(assessmentId)}`
  )
}

/**
 * Batch update multiple assessments
 * PATCH /assessments/batch
 */
export interface BatchUpdateRequest {
  /** 'ask' has the server refuse a maximum that changes under marks (lib/maxChange). */
  maxChange?: MaxChangeMode
  updates?: Array<{
    assessmentId: string
    name?: string
    weightPercent?: number
    weightPoints?: number
    maxScore?: number
    sortOrder?: number
    date?: string | null
  }>
  /** Assessments to remove. Applied before creates and updates. */
  deleteIds?: string[]
  /** New assessments to insert (e.g. children added while editing a parent). */
  creates?: Array<{
    classId: string
    name: string
    weightPercent?: number
    weightPoints?: number
    maxScore?: number
    parentAssessmentId?: string | null
    isParent?: boolean
    sortOrder?: number
    date?: string | null
  }>
}

/** What the batch endpoint returns: updated rows, plus anything it created. */
export interface BatchUpdateResponse extends AllAssessmentsResponse {
  created?: AssessmentPayload[]
  deletedIds?: string[]
}

/**
 * Deletes, creates and updates are applied server-side in a single
 * transaction, so a partial failure cannot leave children deleted with the
 * rest of the edit unsaved.
 */
export const batchUpdateAssessments = async (
  payload: BatchUpdateRequest
): Promise<BatchUpdateResponse> => {
  return apiClient<BatchUpdateResponse>(`/assessments/batch`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  })
}