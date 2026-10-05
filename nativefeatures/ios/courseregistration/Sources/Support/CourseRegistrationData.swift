//
//  CourseRegistrationData.swift
//  CourseRegistrationNative
//
//  Lifted verbatim from the iOS app's DiwamiDesigns/Model_Classes/MainDashboard.swift,
//  where it was one struct inside the 400-line dashboard response model. Course
//  registration is the only consumer, so it lives here on its own.
//
//  In the legacy app this arrived as `course_registration_data` on the v4 dashboard
//  response. Here React Native fetches the same payload and passes the fields the
//  ported screens actually read through the bridge, which rebuilds this struct — see
//  CourseRegistrationNativeModule.open(). The CodingKeys are kept so the shape stays
//  traceable to the backend contract even though nothing decodes it natively today.
//

import Foundation
import NativeFeaturesCommon

// MARK: - CourseRegistrationData
struct CourseRegistrationData: Codable {
    let startTime, endTime: String?
    let registrationsClosed, dataPopulated, enrollmentStatus: Int?
    let currentServerTime: String?
    let shouldDisplayCourseRegistration: Int?

    let performanceBand: Int?
    let academicYearID, divisionID: Int?
    /// 1 when registration is closed globally but THIS student was re-opened
    /// individually. Drives the post-submit path: the feature calls
    /// `update_student_active_status` instead of showing the success animation.
    let individually_reopened: Int?

    enum CodingKeys: String, CodingKey {
        case startTime = "start_time"
        case endTime = "end_time"
        case registrationsClosed = "registrations_closed"
        case dataPopulated = "data_populated"
        case enrollmentStatus = "enrollment_status"
        case currentServerTime = "current_server_time"
        case shouldDisplayCourseRegistration = "should_display_course_registration"

        case performanceBand = "performance_band"
        case academicYearID = "academic_year_id"
        case divisionID = "division_id"
        case individually_reopened = "individually_reopened"
    }
}
