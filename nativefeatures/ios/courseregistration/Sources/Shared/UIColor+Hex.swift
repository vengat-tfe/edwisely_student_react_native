//
//  UIColor+Hex.swift
//  CourseRegistrationNative
//
//  Ported from the iOS app's Supporting_Files/Extensions/Extentions.swift. Only the
//  hex initialisers the course-registration code relies on:
//    - UIColor(hex: "212B36")        44x in the ported cells/VCs
//    - UIColor(hexString: "#5D65FF")  3x (status-bar fill)
//    - UIColor(hex: 0xffffff, alpha:) ProgressView's dim/spinner colours
//
//  Modernised from the original's `Scanner.scanHexInt32`, which is deprecated and
//  emits a warning on every build under the current SDK. Behaviour is identical for
//  the 3/6/8-digit forms the app uses.
//

import UIKit

extension UIColor {

    /// Accepts "#RGB", "#RRGGBB" or "#AARRGGBB" (leading '#' optional).
    convenience init(hexString: String) {
        let hex = hexString.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: hex).scanHexInt64(&int)

        let a, r, g, b: UInt64
        switch hex.count {
        case 3: // RGB (12-bit)
            (a, r, g, b) = (255, (int >> 8) * 17, (int >> 4 & 0xF) * 17, (int & 0xF) * 17)
        case 6: // RRGGBB (24-bit)
            (a, r, g, b) = (255, int >> 16, int >> 8 & 0xFF, int & 0xFF)
        case 8: // AARRGGBB (32-bit)
            (a, r, g, b) = (int >> 24, int >> 16 & 0xFF, int >> 8 & 0xFF, int & 0xFF)
        default:
            // The legacy implementation fell back to opaque black for an unparseable
            // string rather than failing — kept, because the ported code passes a few
            // values with no '#' and relies on that leniency.
            (a, r, g, b) = (255, 0, 0, 0)
        }

        self.init(red: CGFloat(r) / 255,
                  green: CGFloat(g) / 255,
                  blue: CGFloat(b) / 255,
                  alpha: CGFloat(a) / 255)
    }

    /// The spelling the ported cells use most (`UIColor(hex: "F4F6F8")`).
    convenience init(hex: String) {
        self.init(hexString: hex)
    }

    /// Numeric form, used by ProgressView's overlay colours. Ported verbatim from the
    /// legacy `convenience init(hex: UInt32, alpha: CGFloat)`.
    convenience init(hex: UInt32, alpha: CGFloat) {
        let red = CGFloat((hex & 0xFF0000) >> 16) / 256.0
        let green = CGFloat((hex & 0xFF00) >> 8) / 256.0
        let blue = CGFloat(hex & 0xFF) / 256.0

        self.init(red: red, green: green, blue: blue, alpha: alpha)
    }
}
