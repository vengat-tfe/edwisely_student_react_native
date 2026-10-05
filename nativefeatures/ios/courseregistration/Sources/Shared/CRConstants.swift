//
//  CRConstants.swift
//  CourseRegistrationNative
//
//  The ONLY globals from the iOS app's Constants.swift / Font.swift that the ported
//  course-registration code actually references. Verified by sweeping the ported
//  files — nothing else from the original Constants.swift is reachable from here.
//
//  Font family names must match the .ttf files shipped in Resources/Fonts/ and
//  declared under UIAppFonts (plugins/withNativeFeatures.js writes those Info.plist
//  entries). A name that doesn't match is SILENT: UIFont(name:) returns nil and the
//  label falls back to the system font, which is how a "why doesn't this look like
//  the old app" bug usually starts.
//

import UIKit
import NativeFeaturesCommon

// MARK: - Alert strings

let kError = "Alert"
let kSomethingWentWrong = "Something went wrong"

/// The iOS app read this from the bundle's display name, which is per-brand. Same
/// here — Expo writes CFBundleDisplayName from brands/<id>/native.json `appName`.
let kAlertEdwisely = (Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String)
    ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String)
    ?? "Edwisely"

// MARK: - Fonts (files live in Resources/Fonts/)

let fontPoppinsRegular = "Poppins-Regular"
let fontPoppinsMedium = "Poppins-Medium"
let fontPoppinsSemiBold = "Poppins-SemiBold"

// MARK: - Colours

// `appPrimaryColor` (alert tint) and the toast colour/font now live in
// NativeFeaturesCommon's NFConfig — the alerts and toast that read them are shared.

/// The course-registration header colour, used for the status-bar fill on every
/// screen (`Utils.setStatusBarBackgroundColor`). Hardcoded in the legacy VCs as
/// "#5D65FF"; kept here so it has one home.
let crHeaderColor = "#5D65FF"

// MARK: - Brand + environment

/// Build-level values RN pushes down that are NOT part of the student session
/// (they don't change between users, and they aren't cleared on logout).
@objc public final class CRConfig: NSObject {
    @objc public static let shared = CRConfig()
    private override init() { super.init() }

    /// Hex, e.g. "#5D65FF". Tints the native alert buttons so they match the active
    /// brand rather than the legacy app's hardcoded colour. Forwards to the shared
    /// NFConfig, because the alerts that read it live in NativeFeaturesCommon.
    @objc public var primaryColorHex: String {
        get { NFConfig.shared.primaryColorHex }
        set { NFConfig.shared.primaryColorHex = newValue }
    }

    /// The Lambda stage segment — "test" | "prod" | "vapt". The legacy app had this as
    /// the compile-time global `lamdaUrl`; RN owns it now (env.environment.appEnvironment)
    /// and pushes it in, so a staging build can't hit production slot counters.
    ///
    /// It is BOTH a path segment on all three endpoints and the `env` body field of
    /// the individually-reopened call, which is why it lives here rather than being
    /// baked into the URLs.
    @objc public var lambdaEnv: String = "test"
}
