//
//  FeedbacksNativeModule.m
//  FeedbacksNative
//
//  Objective-C export for the Swift bridge class — React Native discovers native
//  modules through the ObjC runtime, so these macros are what make
//  `NativeModules.FeedbacksNative` exist in JS.
//
//  Method signatures MUST match the @objc selectors in FeedbacksNativeModule.swift
//  exactly; a mismatch fails silently at runtime with "method not found".
//

#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE (FeedbacksNative, RCTEventEmitter)

RCT_EXTERN_METHOD(setSession:(NSDictionary *)session
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(showLoader:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(hideLoader:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(clearSession:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(open:(NSDictionary *)params
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(whenClosed:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

@end
