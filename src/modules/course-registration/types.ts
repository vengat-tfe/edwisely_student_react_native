// Course registration — types shared across the module's JS seam.
//
// The FEATURE itself is native (UIKit, ported from the legacy iOS student app; source
// in nativefeatures/ios/courseregistration/). Everything here describes the hand-off:
// what React Native pushes into the native layer, and what the backend tells us about
// the registration window.

export type CourseRegistrationStackParamList = {
  CourseRegistrationHome: undefined;
};

/**
 * The student identity the native side needs. Mirrors `CRSession.configure()`.
 *
 * Every id is a number and the native bridge takes them as a dictionary precisely so
 * a wrong ORDER can't silently swap two of them.
 */
export interface CourseRegistrationSession {
  /** Student id — the Firestore document id under `.../students/{userId}`. */
  userId: number;
  /**
   * The student's NUMERIC college id (ProfileData.college_id), NOT the brand's
   * college list. First component of the Firestore key
   * `{collegeId}_{academicYearId}_{semesterId}`.
   */
  collegeId: number;
  semesterId: number;
  /** Written into the student's Firestore doc on enrolment. */
  name: string;
  departmentName: string;
  rollNumber: string;
  /**
   * Legacy JWT from `/auth/getLegacyToken`, fetched fresh on every open. The native
   * bridge rejects an empty value — the flow must not open on a session that didn't
   * fully acquire.
   */
  accessToken: string;
  /** Slot band, 1-based. Drives the section slot key for non-elective subjects. */
  performanceBand: number;
  academicYearId: number;
  /** The student's division — groups are listed from `.../divisions/{id}/groups`. */
  divisionId: number;
}

/** Presentation params. Mirrors `CourseRegistrationNativeModule.open()`. */
export interface CourseRegistrationOpenParams {
  /** "yyyy-MM-dd HH:mm:ss" — drives the in-flow countdown. */
  endTime: string;
  /** "yyyy-MM-dd HH:mm:ss" — carried through for completeness. */
  startTime: string;
  /** 0 = not enrolled (pick a group first); >0 = already enrolled. */
  enrollmentStatus: number;
  /** Comma-separated group ids to HIDE from this student. */
  restrictedGroupIds: string;
  /** 1 when registration is closed globally but this student was re-opened. */
  individuallyReopened: number;
}

/**
 * `course_registration_data` from the backend, mapped to camelCase.
 *
 * ⚠️ NOT WIRED YET — see services/courseRegistrationApi.ts. The legacy iOS app got this
 * from `dashboard/v4/getDashboardData`, which needs four ids the RN session doesn't
 * carry. A dedicated endpoint is being added; this type is the agreed shape.
 */
export interface CourseRegistrationWindow {
  startTime: string;
  endTime: string;
  /** Server clock, so the open/closed decision doesn't trust the device clock. */
  currentServerTime: string;
  /** 1 when the card should appear at all. Mirrors the runtime feature flag. */
  shouldDisplay: number;
  /** 0 = not enrolled, 1 = enrolled, 2 = fully enrolled (all buckets satisfied). */
  enrollmentStatus: number;
  registrationsClosed: number;
  /** 1 when the backend has finished populating groups/subjects for this cohort. */
  dataPopulated: number;
  individuallyReopened: number;
  performanceBand: number;
  academicYearId: number;
  divisionId: number;
}

/** Derived state of the registration window, used to render the dashboard card. */
export type CourseRegistrationPhase = 'starts-in' | 'closes-in' | 'closed' | 'enrolled';

/** One row of the enrolled card's subject list. */
export interface EnrolledSubjectView {
  subjectName: string;
  facultyName: string;
  sectionName: string;
}
