//
//  Utils+Feedbacks.swift
//  FeedbacksNative
//
//  The legacy `Utils` date helpers the Feedback screens call, added onto the shared
//  NativeFeaturesCommon `Utils` so the ported call sites
//  (`Utils.sharedInstance.getDateFromStringForWC(...)`) compile unchanged.
//
//  Ported from Supporting_Files/Helper/Utils.swift (149, 185, 302, 430) and
//  CollegeNotifications+Utils.swift (39, 63, 70).
//
//  PORT EDIT: the legacy versions force-unwrapped `dateFormatter.date(from:)!`, which
//  crashes the whole app on any date the server sends in an unexpected shape. They
//  now return "" (or the fallback noted per method) instead.
//

import Foundation
import NativeFeaturesCommon

extension Utils {

    /// "yyyy-MM-dd HH:mm:ss" → "EEE, dd MMM yyyy hh:mm aaa". "" on empty/unparseable.
    func getDateFromStringForWC(strDate: String) -> String {
        if strDate == "" { return strDate }
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy'-'MM'-'dd' 'HH':'mm':'ss"
        guard let myDate = dateFormatter.date(from: strDate) else { return "" }
        dateFormatter.dateFormat = "EEE, dd MMM yyyy hh:mm aaa"
        return dateFormatter.string(from: myDate)
    }

    /// "yyyy-MM-dd HH:mm:ss" → "yyyy-MM-dd". "" on empty/unparseable.
    func getDateFromStringWithyyyMMdd(strDate: String) -> String {
        if strDate == "" { return "" }
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        guard let myDate = dateFormatter.date(from: strDate) else { return "" }
        dateFormatter.dateFormat = "yyy-MM-dd"
        return dateFormatter.string(from: myDate)
    }

    /// "yyyy-MM-dd HH:mm:ss" → Date. Falls back to now, as the legacy one did.
    func getCreatedDate(postedDate: String) -> Date {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return dateFormatter.date(from: postedDate) ?? Date()
    }

    /// Now, truncated to whole seconds (the legacy round-trip through the formatter).
    func today() -> Date {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        let dateString = dateFormatter.string(from: Date())
        return dateFormatter.date(from: dateString) ?? Date()
    }

    func todayInString() -> String {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return dateFormatter.string(from: Date())
    }

    /// "d.M.yyyy" — only used in a debug print by the survey's screenshot observer.
    func currentDate() -> String {
        let components = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        return "\(components.day ?? 0).\(components.month ?? 0).\(components.year ?? 0)"
    }

    /// Points sheet date: "Today" / "Yesterday" / "dd MMM yyyy".
    func changeDateForUPDateTime(date: String) -> String {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        dateFormatter.locale = Locale(identifier: "en_US_POSIX")

        guard let inputDate = dateFormatter.date(from: date) else {
            return "Invalid date"
        }

        let calendar = Calendar.current
        if calendar.isDateInToday(inputDate) {
            dateFormatter.dateFormat = "'Today'"
        } else if calendar.isDateInYesterday(inputDate) {
            dateFormatter.dateFormat = "'Yesterday'"
        } else {
            dateFormatter.dateFormat = "dd MMM yyyy"
        }
        return dateFormatter.string(from: inputDate)
    }
}
