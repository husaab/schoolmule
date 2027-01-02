// src/services/types/class.ts

import { GradeValue } from "@/lib/schoolUtils";
import type { ClassCourse } from "./highSchool";

/**
 * An additional teacher assigned to a class
 */
export interface AdditionalTeacher {
  teacherId: string;
  fullName:  string;
  email:     string;
  addedAt:   string;
}

/**
 * Represents a single class record as returned by the API
 */
export interface ClassPayload {
  classId:      string;
  school:       string;
  grade:        GradeValue;
  subject:      string;
  teacherName:  string;
  teacherId:    string;
  termId:       string;
  termName:     string;
  createdAt:    string;
  lastModifiedAt: string;
  additionalTeachers: AdditionalTeacher[];
  /** The high school course it teaches; null or left out on every other class. */
  course?: ClassCourse | null;
}

/**
 * Response wrapper for POST /classes — includes the auto-enrollment result
 */
export interface CreateClassResponse {
  status: string;
  data: ClassPayload & { autoEnrolled: boolean; enrolledCount: number };
  message?: string;
}

/**
 * Response wrapper for single-class endpoints
 */
export interface ClassResponse {
  status: string;
  data: ClassPayload;
  message?: string;
}

/**
 * Response wrapper for list-of-classes endpoints
 */
export interface AllClassesResponse {
  status: string;
  data: ClassPayload[];
  message?: string;
}
