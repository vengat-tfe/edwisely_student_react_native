//
//  CourseRegistrationNativeModule.m
//  CourseRegistrationNative
//
//  Objective-C export for the Swift bridge class. React Native discovers native
//  modules through the ObjC runtime, so the Swift class alone is not enough — these
//  macros are what make `NativeModules.CourseRegistrationNative` exist in JS.
//
//  Method signatures MUST match the @objc selectors in
//  CourseRegistrationNativeModule.swift exactly; a mismatch fails silently at runtime
//  with "method not found".
//

#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

// RCTEventEmitter (not NSObject) so the module can push the "flow dismissed"
// event to JS — addListener/removeListeners come from that superclass.
@interface RCT_EXTERN_MODULE (CourseRegistrationNative, RCTEventEmitter)

RCT_EXTERN_METHOD(setSession:(NSDictionary *)session
                  resolver:(RCTPromiseResolveBlock)resolve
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
