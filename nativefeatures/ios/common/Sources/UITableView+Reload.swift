//
//  UITableView+Reload.swift
//  NativeFeaturesCommon (moved from CourseRegistrationNative — shared by every ported feature)
//
//  Ported verbatim from the iOS app's Features/UserPoints/XIBs/PointsEarnedListTableCell.swift,
//  where this extension happened to live. Course registration calls it 3x
//  (CourseRegGroupVC) to measure `contentSize.height` only AFTER the reload has laid
//  out — the group/subject tables are self-sizing inside a scroll view, so reading the
//  height synchronously after `reloadData()` returns the OLD value and the table gets
//  clipped.
//
//  The zero-duration animation is the trick: UIView.animate's completion fires after
//  the layout pass the reload schedules, which a plain `reloadData()` gives no hook for.
//

import UIKit

extension UITableView {

    public func reloadData(completion: @escaping () -> Void) {
        UIView.animate(withDuration: 0, animations: reloadData) { _ in completion() }
    }
}
