//
//  FBConstants.swift
//  FeedbacksNative
//
//  The ONLY globals from the legacy Constants.swift / Fonts.swift / UIFont.swift that
//  the ported Feedback screens reference. Values are the legacy ones verbatim.
//
//  Font names are the POSTSCRIPT names of the Inter files the app already embeds
//  (assets/fonts/Inter_*.ttf → UIAppFonts, via the expo-font config plugin) — the same
//  family the React Native screens use. A wrong name is SILENT — UIFont(name:) returns nil.
//

import UIKit

// MARK: - Alert strings (legacy Constants.swift 159-189)

let kError = "Error"
let kOk = "Ok"
let kCancel = "Cancel"
let kSubmit = "Submit"
let kSomethingWentWrong = "Something went wrong"
let kPleaseTryAgainLater = "Please try again later"
let kFeedbackSubmittedSuccesfully = "Successfully Submitted"
let kFeedbackBackAlert = "Giving feedback will improve your experience on the APP"
let kFeedbackAnswerALlQuestions = "Please answer all questions"

/// The legacy app read this from the bundle's display name, which is per-brand. Same
/// here — Expo writes CFBundleDisplayName from brands/<id>/native.json `appName`.
let kAlertEdwisely = (Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String)
    ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String)
    ?? "Edwisely"

// MARK: - Fonts (was Roboto; now Inter, matching the React Native app)

let fontMedium = "Inter-Medium"
let fontBold = "Inter-Bold"

// MARK: - Colours

/// Legacy Constants.swift `appSecondColor` — the survey page-indicator tint.
let appSecondColor = "#614DC6"
