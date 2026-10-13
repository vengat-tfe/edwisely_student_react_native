//
//  Alerts.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  Ported from the iOS app's Supporting_Files/Constants.swift — the two free
//  alert functions every ported feature calls (ShowAlertMessage, and
//  showAlertMsgOnMainWindow, used by the offline guard in WebServices).
//
//  Kept as FREE FUNCTIONS with the original argument labels (`ErrorMessage:` included)
//  so the ported call sites compile unchanged.
//

import UIKit

/// Presents an OK alert on the given view controller.
///
/// The legacy version presented unconditionally, which throws
/// "Attempt to present ... whose view is not in the window hierarchy" if the caller
/// has already been popped — reachable here, because several call sites fire from a
/// Firestore completion that can outlive the screen. Falls back to the main window in
/// that case rather than dropping the message.
public func ShowAlertMessage(ErrorMessage: String, title: String, view: UIViewController) {
    DispatchQueue.main.async {
        let alert = UIAlertController(title: title,
                                      message: ErrorMessage,
                                      preferredStyle: .alert)
        alert.view.tintColor = UIColor(hexString: appPrimaryColor)
        alert.addAction(UIAlertAction(title: "OK", style: .default, handler: nil))

        if view.viewIfLoaded?.window != nil, view.presentedViewController == nil {
            view.present(alert, animated: true, completion: nil)
        } else {
            showAlertMsgOnMainWindow(title: title, message: ErrorMessage)
        }
    }
}

/// Presents an OK alert on a dedicated window, for the cases where there is no
/// presentable view controller (offline guard fired from a background completion).
///
/// The legacy version leaked a `UIWindow` on every call and used the deprecated
/// `UIWindow(frame:)` + `makeKeyAndVisible`, which steals key status from the app
/// window and dismisses the keyboard. This holds the window only until the alert is
/// dismissed, and never takes key status.
public func showAlertMsgOnMainWindow(title: String, message: String) {
    DispatchQueue.main.async {
        guard let scene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive })
        else { return }

        let alertWindow = UIWindow(windowScene: scene)
        alertWindow.frame = UIScreen.main.bounds
        alertWindow.windowLevel = .alert + 1
        alertWindow.backgroundColor = .clear
        alertWindow.rootViewController = UIViewController()
        alertWindow.isHidden = false

        let alert = UIAlertController(title: title,
                                      message: message,
                                      preferredStyle: .alert)
        alert.view.tintColor = UIColor(hexString: appPrimaryColor)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            alertWindow.isHidden = true
            NFAlertWindows.retained.removeAll { $0 === alertWindow }
        })

        // Held until dismissed — otherwise ARC releases the window as this function
        // returns and the alert disappears with it.
        NFAlertWindows.retained.append(alertWindow)
        alertWindow.rootViewController?.present(alert, animated: true, completion: nil)
    }
}

private enum NFAlertWindows {
    static var retained: [UIWindow] = []
}
