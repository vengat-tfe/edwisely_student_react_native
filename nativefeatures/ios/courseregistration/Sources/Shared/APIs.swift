//
//  APIs.swift
//  CourseRegistrationNative
//
//  The three endpoints course registration uses, ported from the iOS app's
//  Supporting_Files/APIs.swift ("MARK: CourseRegistration API's"). Nothing else from
//  that 500-endpoint file is reachable from this feature.
//
//  All three live on the same API-Gateway host and are stage-scoped by
//  `CRConfig.shared.lambdaEnv` ("test" | "prod" | "vapt"), which React Native pushes
//  in — the legacy app baked the stage in at compile time via the `lamdaUrl` global.
//
//  These are computed properties, not `let`s: the legacy versions were `static let`,
//  which would capture the stage at class-load time — i.e. before the bridge has had a
//  chance to configure it — and silently pin every request to the default stage.
//

import Foundation
import NativeFeaturesCommon

enum APIs {

    /// API-Gateway host for the course-registration Lambdas.
    private static let courseRegistrationHost = "https://74y5swqp16.execute-api.ap-south-1.amazonaws.com"

    /// Stage segment. Also sent as the `env` body field by the individually-reopened
    /// call, which is why the ported code references it directly.
    static var lamdaBaseURL: String { CRConfig.shared.lambdaEnv }

    /// Reads the live per-section slot counters (Redis-backed). Polled every 5s while
    /// a subject list is on screen, so the student sees seats filling in real time.
    static var getCourseRegistrationCacheData: String {
        "\(courseRegistrationHost)/\(lamdaBaseURL)/getCourseRegistrationCacheData"
    }

    /// ATOMICALLY claims the selected slots. Returns `can_update_firestore` plus a
    /// per-key verdict — this is the seat-race arbiter, and the Firestore write only
    /// happens if it says yes.
    static var updateCourseRegistrationCacheData: String {
        "\(courseRegistrationHost)/\(lamdaBaseURL)/updateCourseRegistrationCacheData"
    }

    /// Migrates a student who was individually re-opened (registration closed for
    /// everyone else) back into RDS once they finish enrolling.
    static var updateCourseRegistrationForIndividuallyOpened: String {
        "\(courseRegistrationHost)/\(lamdaBaseURL)/update_student_active_status"
    }
}
