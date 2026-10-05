//
//  CRSession.swift
//  CourseRegistrationNative
//
//  The ONE seam between React Native and the ported iOS course-registration feature.
//
//  In the original iOS app these values came from the login flow (UserManager.session)
//  and from the dashboard response, which wrote four keys into UserDefaults. Here
//  React Native owns the session, so it pushes everything in via the bridge
//  (CourseRegistrationNativeModule.setSession) before any screen is presented.
//
//  The ported feature code is UNCHANGED and still reads:
//    - `UserManager.shared.session?.userId / .collegeId / .semesterId /
//       .name / .department_name`      -> the shim UserManager below
//    - `UserDefaults.standard.rollNo`            -> "Usr_RollNo"
//    - `UserDefaults.standard.performanceBand`   -> "Usr_performanceBand"
//    - `UserDefaults.standard.academicYearID`    -> "Usr_academicYearID"
//    - `UserDefaults.standard.divisionID`        -> "Usr_divisionID"
//  so the types + UserDefaults keys below deliberately match the legacy app exactly.
//
//  WHY THE KEYS MATTER: the ported code reads each of these back with `as? Int` /
//  `as? String`. Store the wrong type and the cast returns nil, which silently reads
//  as "not set" rather than as an error — e.g. a String academicYearID would make
//  every Firestore path key resolve to `<college>_0_<sem>` and quietly return no data.
//

import Foundation
import NativeFeaturesCommon

@objc public final class CRSession: NSObject {

    @objc public static let shared = CRSession()

    private override init() { super.init() }

    // MARK: - Identity

    /// Student id. Used as the Firestore document id under
    /// `course_registration_students/{regId}/students/{userId}`.
    @objc public private(set) var userId: Int = 0

    /// NUMERIC college id of the logged-in student — NOT the brand's college list.
    /// First component of the Firestore key `{collegeId}_{academicYearId}_{semesterId}`,
    /// so a wrong value here means every read silently returns nothing.
    @objc public private(set) var collegeId: Int = 0

    @objc public private(set) var semesterId: Int = 0

    /// Written into the student's Firestore doc on enrolment (`student_name`).
    @objc public private(set) var name: String = ""

    /// Written into the student's Firestore doc on enrolment (`department_name`).
    @objc public private(set) var departmentName: String = ""

    /// Written into the student's Firestore doc on enrolment (`roll_number`).
    @objc public private(set) var rollNumber: String = ""

    /// Legacy student JWT, from `/auth/getLegacyToken`. React Native fetches it on every
    /// open and pushes it here; the bridge refuses to present the flow without one, so
    /// an expired app session fails BEFORE the student starts picking seats rather than
    /// halfway through.
    ///
    /// ⚠️ NOT currently sent on any request. The three course-registration Lambdas are
    /// called with `headers: nil` (see WebServices.swift) — the legacy app built an auth
    /// header and then passed nil, and that gateway accepts them unauthenticated. It is
    /// held here so the session is complete and so wiring a header later is a one-line
    /// change, not a re-plumb.
    @objc public private(set) var accessToken: String = ""

    // MARK: - Registration window (from the backend's course_registration_data)

    /// Drives the section slot key when the subject is not bucket-elective:
    /// `{sectionId}_{subjectId}_{performanceBand}`. Legacy default was 1.
    @objc public private(set) var performanceBand: Int = 1

    /// Second component of the Firestore key. See `collegeId`.
    @objc public private(set) var academicYearId: Int = 0

    /// The student's division — the group list is read from
    /// `.../divisions/{divisionId}/groups`.
    @objc public private(set) var divisionId: Int = 0

    // MARK: - Lifecycle

    /// The Firestore cohort key EVERY path in this feature is built from:
    /// `{collegeId}_{academicYearId}_{semesterId}`. Exposed so the value can be logged
    /// and compared against what the ported screens compute for themselves — they build
    /// the same string inline from the UserDefaults mirrors.
    @objc public var academicIdKey: String { "\(collegeId)_\(academicYearId)_\(semesterId)" }

    /// True once RN has pushed a usable session. The bridge refuses to present any
    /// screen before this flips — otherwise every Firestore path would be built from
    /// zeros and the student would see an empty, confusing flow rather than an error.
    @objc public var isConfigured: Bool {
        userId > 0 && collegeId > 0 && semesterId > 0 && !accessToken.isEmpty
    }

    /// Called from the RN bridge. Mirrors into UserDefaults so the ported files keep
    /// working through their existing `UserDefaults.standard.rollNo` / `.divisionID`
    /// reads with zero edits.
    @objc public func configure(userId: Int,
                                collegeId: Int,
                                semesterId: Int,
                                name: String,
                                departmentName: String,
                                rollNumber: String,
                                accessToken: String,
                                performanceBand: Int,
                                academicYearId: Int,
                                divisionId: Int) {
        self.accessToken = accessToken
        self.userId = userId
        self.collegeId = collegeId
        self.semesterId = semesterId
        self.name = name
        self.departmentName = departmentName
        self.rollNumber = rollNumber
        // The legacy dashboard defaulted a missing band to 1 (see the `?? 1` at every
        // read site). Keep that here so a backend that omits it behaves identically.
        self.performanceBand = performanceBand > 0 ? performanceBand : 1
        self.academicYearId = academicYearId
        self.divisionId = divisionId

        // TYPES MATTER — see the file header.
        let defaults = UserDefaults.standard
        defaults.setValue(rollNumber, forKey: "Usr_RollNo")            // String
        defaults.setValue(self.performanceBand, forKey: "Usr_performanceBand") // Int
        defaults.setValue(academicYearId, forKey: "Usr_academicYearID") // Int
        defaults.setValue(divisionId, forKey: "Usr_divisionID")        // Int

        #if DEBUG
        print("""
        [course-registration] CRSession configured
          academicId  : \(academicIdKey)   (collegeId_academicYearId_semesterId)
          collegeId   : \(collegeId)
          academicYear: \(academicYearId)
          semesterId  : \(semesterId)
          divisionId  : \(divisionId)      -> .../divisions/\(divisionId)/groups
          band        : \(self.performanceBand)
          userId      : \(userId)
        """)
        #endif
    }

    /// Called from the RN logout path so no student identity survives into the next
    /// session — mirrors the RN side's token wipe + clearFeatureFlags().
    @objc public func clear() {
        accessToken = ""
        userId = 0
        collegeId = 0
        semesterId = 0
        name = ""
        departmentName = ""
        rollNumber = ""
        performanceBand = 1
        academicYearId = 0
        divisionId = 0

        let defaults = UserDefaults.standard
        defaults.removeObject(forKey: "Usr_RollNo")
        defaults.removeObject(forKey: "Usr_performanceBand")
        defaults.removeObject(forKey: "Usr_academicYearID")
        defaults.removeObject(forKey: "Usr_divisionID")
    }
}

// MARK: - Shims the ported code expects
//
// In the iOS app these were the login-flow types. They're re-declared here with the
// SAME names and property spellings (`department_name` included) so the ported files
// compile untouched — but they're read-only projections of CRSession, not new state.

/// Mirrors the legacy `UserData`, narrowed to the five fields course registration
/// reads. Property names are the legacy ones on purpose.
public final class CRUserData {
    public var userId: Int? { CRSession.shared.userId }
    public var collegeId: Int? { CRSession.shared.collegeId }
    public var semesterId: Int? { CRSession.shared.semesterId }
    public var name: String? { CRSession.shared.name }
    // Legacy snake_case spelling, kept deliberately: the ported files read
    // `session?.department_name`, and renaming it would mean editing them.
    public var department_name: String? { CRSession.shared.departmentName }
}

/// Mirrors the legacy `UserManager.shared.session`. Always non-nil so the ported
/// code's `?? 0` fallbacks behave exactly as they did in the iOS app.
public final class UserManager {
    public static let shared = UserManager()
    private init() {}
    public let session: CRUserData? = CRUserData()
}

/// The four dashboard-written keys. Same names, same UserDefaults keys and same
/// optional-Int/String types as the legacy `Extentions.swift`, so ported reads and
/// the `?? 0` fallbacks are unchanged.
extension UserDefaults {

    var rollNo: String? {
        get { UserDefaults.standard.value(forKey: "Usr_RollNo") as? String }
        set { UserDefaults.standard.setValue(newValue, forKey: "Usr_RollNo") }
    }

    var performanceBand: Int? {
        get { UserDefaults.standard.value(forKey: "Usr_performanceBand") as? Int }
        set { UserDefaults.standard.setValue(newValue, forKey: "Usr_performanceBand") }
    }

    var academicYearID: Int? {
        get { UserDefaults.standard.value(forKey: "Usr_academicYearID") as? Int }
        set { UserDefaults.standard.setValue(newValue, forKey: "Usr_academicYearID") }
    }

    var divisionID: Int? {
        get { UserDefaults.standard.value(forKey: "Usr_divisionID") as? Int }
        set { UserDefaults.standard.setValue(newValue, forKey: "Usr_divisionID") }
    }
}
