//
//  UIKit+Feedbacks.swift
//  FeedbacksNative
//
//  Small UIKit extensions the ported screens call, each lifted from wherever it
//  happened to live in the legacy app:
//    - UIFont.font(weight:size:)            Remedial Path 2/UIFont.swift (now Inter)
//    - hideKeyboardWhenTappedAround()        Supporting_Files/Extensions/Extentions.swift:747
//    - applyGradientTopLeftToBottomRight()   Features/WeeklyChallenge/WCChatView/ChatViewTableVC.swift:156
//    - newJSONDecoder()                      Features/College/Model_Classes/College.swift:339
//

import UIKit
import NativeFeaturesCommon

// MARK: - Fonts

/// Narrowed to the weights the Feedback screens use. The legacy enum also carried
/// italic/Axiforma cases whose font files no ported feature ships.
enum Wgt {
    case regular_400
    case medium_500
    case semiBold_600
}

extension UIFont {
    static func font(weight: Wgt, size: CGFloat) -> UIFont {
        // INTER — the same family the React Native app uses (assets/fonts/Inter_*.ttf, registered
        // app-wide in UIAppFonts by the expo-font config plugin), so these native screens read as
        // part of the app. These are the files' POSTSCRIPT names, which is what UIFont(name:) wants.
        let name: String
        switch weight {
        case .regular_400: name = "Inter-Regular"
        case .medium_500: name = "Inter-Medium"
        case .semiBold_600: name = "Inter-SemiBold"
        }
        // PORT EDIT: the legacy fallback was `.black` weight, which rendered a missing
        // font as heavy bold text. Fall back to the matching system weight instead.
        return UIFont(name: name, size: size) ?? UIFont.systemFont(ofSize: size, weight: .regular)
    }
}

// MARK: - Keyboard

extension UIViewController {
    func hideKeyboardWhenTappedAround() {
        let tap = UITapGestureRecognizer(target: self, action: #selector(fbDismissKeyboard))
        tap.cancelsTouchesInView = false
        view.addGestureRecognizer(tap)
    }

    // Renamed from the legacy `dismissKeyboard`: this is an @objc extension on EVERY
    // UIViewController in the app, so a generic selector name could collide with one
    // another pod (or RN) already defines.
    @objc func fbDismissKeyboard() {
        view.endEditing(true)
    }
}

// MARK: - Gradient

extension UIView {
    func applyGradientTopLeftToBottomRight(colors: [UIColor]) {
        let gradientLayer = CAGradientLayer()
        gradientLayer.colors = colors.map { $0.cgColor }
        gradientLayer.locations = [0.0, 1.0]
        gradientLayer.frame = self.bounds
        gradientLayer.startPoint = CGPoint(x: 0, y: 0)
        gradientLayer.endPoint = CGPoint(x: 1, y: 1)

        if let oldLayer = self.layer.sublayers?.first(where: { $0 is CAGradientLayer }) {
            self.layer.replaceSublayer(oldLayer, with: gradientLayer)
        } else {
            self.layer.insertSublayer(gradientLayer, at: 0)
        }
    }
}

// MARK: - JSON

func newJSONDecoder() -> JSONDecoder {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    return decoder
}

// MARK: - Brand

extension UIButton {
    /// Paint an action button — Start / Give Feedback / Submit / Done — in the host app's primary
    /// colour, which JS pushes over the bridge on setSession (`NFConfig.primaryColorHex`). Nothing
    /// brand-specific is baked in here: the pod ships for every white-label brand.
    ///
    /// Mirrors `BrandTheme.tintButton` on the Android side so the two platforms agree.
    func applyBrandPrimary() {
        backgroundColor = UIColor(hexString: appPrimaryColor)
        setTitleColor(.white, for: .normal)
        // Some of these were outlined (white fill + coloured border) in the xib/storyboard; a
        // filled button is what the RN app uses, so drop any border the nib set.
        layer.borderWidth = 0
    }
}
