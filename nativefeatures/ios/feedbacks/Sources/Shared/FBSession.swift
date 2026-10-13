//
//  FBSession.swift
//  FeedbacksNative
//
//  The ONE seam between React Native and the ported Feedback screens.
//
//  In the legacy iOS app these values came from the login flow (the access token in
//  UserDefaults "token"), the compile-time `pythonUrl` global, and
//  `STSetupCollege.shared.pointsModuleEnable` (hardcoded per bundle id). Here React
//  Native owns all of them and pushes them in through the bridge
//  (FeedbacksNativeModule.setSession) before any screen is presented.
//
//  The token itself lives in NativeFeaturesCommon's NFConfig, because the shared
//  WebServices is what sends it.
//

import Foundation
import NativeFeaturesCommon

@objc public final class FBSession: NSObject {

    @objc public static let shared = FBSession()
    private override init() { super.init() }

    /// Legacy Python server base URL, WITH trailing slash — e.g.
    /// "https://stagingstudentpython.edwisely.com/". Every endpoint in APIs.swift is
    /// built from this. The legacy app baked it in at launch (`pythonUrl`).
    @objc public private(set) var legacyApiBaseUrl: String = ""

    /// Mirrors the legacy `STSetupCollege.shared.pointsModuleEnable == 1`: when on,
    /// finishing a Unit / Subjective feedback shows the points "Congrats" sheet.
    @objc public private(set) var pointsModuleEnabled: Bool = false

    /// True once RN has pushed a usable session. The bridge refuses to present any
    /// screen before this — every request would otherwise go to "" with no token.
    @objc public var isConfigured: Bool {
        !legacyApiBaseUrl.isEmpty && !NFConfig.shared.legacyAccessToken.isEmpty
    }

    @objc public func configure(accessToken: String,
                                legacyApiBaseUrl: String,
                                pointsModuleEnabled: Bool) {
        NFConfig.shared.legacyAccessToken = accessToken
        self.legacyApiBaseUrl = legacyApiBaseUrl.hasSuffix("/") ? legacyApiBaseUrl : legacyApiBaseUrl + "/"
        self.pointsModuleEnabled = pointsModuleEnabled
    }

    /// Called from the RN logout path so no student token survives into the next session.
    @objc public func clear() {
        NFConfig.shared.legacyAccessToken = ""
        legacyApiBaseUrl = ""
        pointsModuleEnabled = false
        UserDefaults.standard.removeObject(forKey: kSemesterFeedbacksKey)
    }
}

/// UserDefaults key the Subjective (semester) screens read/write their `[Feedback]`
/// list through — unchanged from the legacy app, where CollegeNotificationsVC wrote it.
/// Here the bridge writes it from the list React Native passes to `open`.
let kSemesterFeedbacksKey = "SemesterfeedbacksData"

// MARK: - Shim the ported code expects

/// Mirrors the legacy `STSetupCollege.shared.pointsModuleEnable` (an Int flag) so the
/// ported call sites (`== 1`) compile unchanged. Read-only projection of FBSession.
final class STSetupCollege {
    static let shared = STSetupCollege()
    private init() {}
    var pointsModuleEnable: Int { FBSession.shared.pointsModuleEnabled ? 1 : 0 }
}
