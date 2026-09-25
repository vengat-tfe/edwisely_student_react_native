//
//  NFConfig.swift
//  NativeFeaturesCommon
//
//  Build/brand-level values the shared helpers need. React Native pushes them in
//  through each feature's bridge (`setSession`) before any screen is presented.
//
//  These used to be per-feature globals (course registration's `appPrimaryColor` /
//  `appSecondColor` / `fontRailwayMedium`); they live here now because the helpers
//  that read them (alerts, toast) are shared.
//

import UIKit

@objc public final class NFConfig: NSObject {
    @objc public static let shared = NFConfig()
    private override init() { super.init() }

    /// Hex, e.g. "#5D65FF". Tints the native alert buttons so they follow the active
    /// brand rather than the legacy app's hardcoded colour.
    @objc public var primaryColorHex: String = "#5D65FF"

    /// Toast background. The legacy course-registration value.
    @objc public var toastBackgroundHex: String = "#EC938C"

    /// Toast font. The legacy app used Raleway-Medium, which no ported feature ships —
    /// Poppins-Medium is shipped (and registered in UIAppFonts) by course registration.
    /// Falls back to the system font if the name doesn't resolve.
    @objc public var toastFontName: String = "Poppins-Medium"

    /// Legacy student JWT from `/auth/getLegacyToken`, sent as `Authorization: Bearer`
    /// by `WebServices.apiGet` / `apiPost` (the authenticated legacy-server calls).
    /// RN fetches it fresh on every feature open; cleared on logout.
    ///
    /// Course registration's Lambda calls (`apiGetWithoutToken` /
    /// `apiPostJSONEncoding`) never send it — see WebServices.swift.
    @objc public var legacyAccessToken: String = ""
}

/// Brand-driven primary colour (hex). Kept as a free global with the legacy name so
/// ported call sites (`UIColor(hexString: appPrimaryColor)`) compile unchanged.
public var appPrimaryColor: String { NFConfig.shared.primaryColorHex }
