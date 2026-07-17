// iOS-specific preflight additions
// These are handled by the same runPreFlightCheck() function
// The native module stubs return appropriate values for iOS

// iOS preflight checks:
// 1. isDeviceAdminActive -> checks Guided Access
// 2. isVpnActive -> checks VPN via network settings  
// 3. isScreenBeingRecorded -> checks screen capture
// 4. isGuidedAccessEnabled -> kiosk mode check
// 5. All Android-specific checks return false/empty on iOS

export const IOS_PREFLIGHT_INSTRUCTIONS = {
  GUIDED_ACCESS: {
    code: 'GUIDED_ACCESS_OFF',
    message: 'Guided Access is not enabled',
    instruction: 'Settings > Accessibility > Guided Access > turn ON, then triple-click side button to activate during exam',
  },
  SIRI_ENABLED: {
    code: 'SIRI_ENABLED',
    message: 'Siri is enabled and may be triggered during exam',
    instruction: 'Settings > Siri & Search > turn off Listen for Hey Siri and Press Side Button for Siri',
  },
};