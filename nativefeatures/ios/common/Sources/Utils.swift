//
//  Utils.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  SLIM port of the iOS app's Utils.swift (1,304 lines): only the members shared by
//  more than one ported feature — showToast and the status-bar fill. The rest of the
//  original pulls in app screens, media players and share sheets, so it's left behind.
//
//  A feature that needs one of the legacy date helpers adds it as an `extension Utils`
//  inside its OWN pod (see FeedbacksNative/Sources/Shared/Utils+Feedbacks.swift) —
//  that keeps this class free of feature logic.
//
//  Class + singleton names are kept so the ported files compile unchanged.
//

import UIKit

open class Utils: NSObject {

    public static let sharedInstance: Utils = {
        return Utils()
    }()

    // MARK: - Toast

    /// Presented on its OWN window so it floats above whatever screen is up.
    ///
    /// The legacy version added the label straight to `UIApplication.shared.keyWindow`.
    /// That is wrong here in two ways: `keyWindow` is deprecated and, in a
    /// multi-window app (the RN root plus the windows this port itself creates),
    /// returns whichever window happens to be key at that instant — sometimes one that
    /// is then torn down, taking the toast with it. It was also never dispatched to the
    /// main thread, and most call sites are Firestore/Alamofire completion handlers.
    public func showToast(_ message: String) {
        DispatchQueue.main.async {
            guard let windowScene = UIApplication.shared.connectedScenes
                .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene
            else { return }

            let toastWindow = UIWindow(windowScene: windowScene)
            toastWindow.frame = UIScreen.main.bounds
            toastWindow.windowLevel = .alert + 1
            toastWindow.backgroundColor = .clear
            // Purely informational: never swallow touches meant for the screen beneath.
            toastWindow.isUserInteractionEnabled = false

            let messageLbl = UILabel()
            messageLbl.text = message
            messageLbl.textAlignment = .center
            messageLbl.font = UIFont(name: NFConfig.shared.toastFontName, size: 16)
                ?? UIFont.systemFont(ofSize: 16, weight: .medium)
            messageLbl.textColor = .white
            messageLbl.numberOfLines = 0
            messageLbl.backgroundColor = UIColor(hexString: NFConfig.shared.toastBackgroundHex)

            let textSize = messageLbl.intrinsicContentSize
            messageLbl.frame = CGRect(x: 0,
                                      y: UIScreen.main.bounds.height - (textSize.height + 30),
                                      width: UIScreen.main.bounds.width,
                                      height: textSize.height + 30)
            messageLbl.center.x = toastWindow.center.x
            messageLbl.layer.masksToBounds = true
            messageLbl.alpha = 0

            let rootVC = UIViewController()
            rootVC.view.backgroundColor = .clear
            rootVC.view.addSubview(messageLbl)

            toastWindow.rootViewController = rootVC
            toastWindow.isHidden = false

            // Held until the animation finishes — otherwise ARC releases the window
            // mid-fade and the toast never appears.
            Utils.toastWindows.append(toastWindow)

            UIView.animate(withDuration: 0.3, animations: {
                messageLbl.alpha = 1
            }) { _ in
                UIView.animate(withDuration: 0.3, delay: 2.5, options: [], animations: {
                    messageLbl.alpha = 0
                }) { _ in
                    toastWindow.isHidden = true
                    Utils.toastWindows.removeAll { $0 === toastWindow }
                }
            }
        }
    }

    /// The legacy Utils declared both spellings; keep both so ported call sites match.
    public func showToast(strMsg: String) {
        showToast(strMsg)
    }

    private static var toastWindows: [UIWindow] = []

    // MARK: - Status bar

    /// Paints the status-bar area to match the feature's header colour.
    ///
    /// Called from `viewWillAppear` on the ported course-registration VCs. The legacy version added
    /// a fresh subview to `keyWindow` EVERY time — over a push/pop cycle that stacked
    /// dozens of invisible views on the app window and, once RN owned that window,
    /// left them behind after the feature was dismissed. This keeps a single tagged
    /// view and updates it in place, and it is removed by `clearStatusBarBackground()`
    /// when the flow ends.
    public func setStatusBarBackgroundColor(color: UIColor) {
        DispatchQueue.main.async {
            guard let windowScene = UIApplication.shared.connectedScenes
                .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene,
                  let window = windowScene.windows.first(where: { $0.isKeyWindow })
            else { return }

            let frame = windowScene.statusBarManager?.statusBarFrame ?? .zero

            if let existing = window.viewWithTag(Utils.statusBarViewTag) {
                existing.frame = frame
                existing.backgroundColor = color
                window.bringSubviewToFront(existing)
                return
            }

            let statusBar = UIView(frame: frame)
            statusBar.tag = Utils.statusBarViewTag
            statusBar.backgroundColor = color
            statusBar.autoresizingMask = [.flexibleWidth]
            window.addSubview(statusBar)
        }
    }

    /// Removes the status-bar fill. Called by each feature's bridge when its flow is
    /// dismissed — without it the feature's header colour would stay painted over
    /// React Native's own screens.
    public func clearStatusBarBackground() {
        DispatchQueue.main.async {
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap { $0.windows }
                .forEach { $0.viewWithTag(Utils.statusBarViewTag)?.removeFromSuperview() }
        }
    }

    private static let statusBarViewTag = 998_877
}
