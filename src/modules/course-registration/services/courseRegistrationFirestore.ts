/**
 * The student's course-registration state, read from Firestore through the
 * `@core/firebase` seam (never the SDK — ESLint bans that inside src/modules).
 *
 * This is the RN half of what the legacy iOS dashboard did in `fetchEnrollmentInfo()`
 * and `fetchSubjectDetails()`: it decides which dashboard card to render (enrol vs
 * enrolled) and supplies two values the native flow needs at launch —
 * `enrollmentStatus` and `restrictedGroupIds`.
 *
 * The collections live in the `courseregistration-5c18b` Firebase project, which every
 * brand's GoogleService-Info.plist in this repo already points at. Neither this app nor
 * the legacy one signs into Firebase Auth; these documents are read unauthenticated.
 */
import { firebase } from '@core/firebase';

import type { EnrolledSubjectView } from '../types';

/** Firestore key for a cohort: `{collegeId}_{academicYearId}_{semesterId}`. */
export const academicId = (collegeId: number, academicYearId: number, semesterId: number): string =>
  `${collegeId}_${academicYearId}_${semesterId}`;

/** Raw shape of `course_registration_students/{regId}/students/{studentId}`. */
interface RawStudentDoc {
  is_enrolled?: number;
  division_id?: string;
  group_id?: string;
  group_name?: string;
  groups_csm_ids?: string;
  restricted_group_ids?: string;
}

/** Raw shape of the `subjects` subcollection under that student document. */
interface RawStudentSubject {
  csm_id?: string;
  subject_name?: string;
  faculty_name?: string;
  section_name?: string;
}

export interface EnrollmentInfo {
  /** 0 = not enrolled, 1 = enrolled, 2 = fully enrolled (all buckets satisfied). */
  enrollmentStatus: number;
  divisionId: string;
  groupId: string;
  groupName: string;
  groupsCsmIds: string;
  /** Comma-separated group ids this student must NOT be offered. */
  restrictedGroupIds: string;
}

/** The student's own registration document. `null` when they have no document yet
 *  (i.e. they have never enrolled) — a normal state, not an error. */
export const fetchEnrollmentInfo = async (
  regId: string,
  studentId: number,
): Promise<EnrollmentInfo | null> => {
  const doc = await firebase.firestore.getDoc<RawStudentDoc>(
    `course_registration_students/${regId}/students/${studentId}`,
  );
  if (!doc) return null;

  return {
    enrollmentStatus: doc.is_enrolled ?? 0,
    divisionId: doc.division_id ?? '',
    groupId: doc.group_id ?? '',
    groupName: doc.group_name ?? '',
    groupsCsmIds: doc.groups_csm_ids ?? '',
    restrictedGroupIds: doc.restricted_group_ids ?? '',
  };
};

/** Subjects the student has enrolled in — the body of the "enrolled" dashboard card. */
export const fetchEnrolledSubjects = async (
  regId: string,
  studentId: number,
): Promise<EnrolledSubjectView[]> => {
  const rows = await firebase.firestore.queryCollection<RawStudentSubject>(
    `course_registration_students/${regId}/students/${studentId}/subjects`,
  );

  return rows.map((row) => ({
    subjectName: row.subject_name ?? '',
    facultyName: row.faculty_name ?? '',
    sectionName: row.section_name ?? '',
  }));
};
