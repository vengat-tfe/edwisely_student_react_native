# react-native-exam-guard

A comprehensive mobile exam security library for React Native that prevents AI cheating, blocks screenshots, enforces kiosk mode, and monitors violations in real-time.

## Installation

```bash
npm install github:edwisely/react-native-exam-guard
```

## Android Setup

1. Add to your `AndroidManifest.xml` inside `<application>`:

```xml
<receiver
    android:name="com.examguard.ExamGuardAdminReceiver"
    android:permission="android.permission.BIND_DEVICE_ADMIN"
    android:exported="true">
    <meta-data
        android:name="android.app.device_admin"
        android:resource="@xml/device_admin" />
    <intent-filter>
        <action android:name="android.app.action.DEVICE_ADMIN_ENABLED" />
    </intent-filter>
</receiver>
```

2. Add permissions to `AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" tools:ignore="ProtectedPermissions" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.EXPAND_STATUS_BAR" />
```

3. Copy `node_modules/react-native-exam-guard/android/src/main/res/xml/device_admin.xml` to `android/app/src/main/res/xml/device_admin.xml`

## iOS Setup

Add to your `Podfile`:
```ruby
pod 'react-native-exam-guard', :path => '../node_modules/react-native-exam-guard'
```

Then run `pod install`.

## Usage

```tsx
import React, { useEffect, useState } from 'react';
import {
  ExamSessionGuard,
  runPreFlightCheck,
  useExamSession,
} from 'react-native-exam-guard';

// Step 1: Run preflight check before exam
const result = await runPreFlightCheck();
if (!result.passed) {
  // Show failures to student
  console.log(result.failures);
}

// Step 2: Wrap your exam screen
export default function ExamScreen() {
  return (
    <ExamSessionGuard
      examId="exam_123"
      candidateId="student_456"
      config={{
        onViolation: (violation) => {
          // Send to your backend
          console.log(violation.type, violation.severity);
        },
        onForceSubmit: (report) => {
          // Auto-submitted due to violations
          console.log(report.summary);
        },
      }}>
      <YourExamContent />
    </ExamSessionGuard>
  );
}
```

## Violation Types

| Type | Severity | Description |
|------|----------|-------------|
| APP_BACKGROUNDED | high | Student left the exam app |
| SUSPICIOUS_APP_FOREGROUND | critical | AI app detected |
| AI_API_CALL_DETECTED | critical | AI API call intercepted |
| SCREENSHOT_TAKEN | high | Screenshot detected |
| SCREEN_RECORD_STARTED | critical | Screen recording started |
| VOICE_ASSISTANT_TRIGGERED | critical | Voice assistant activated |
| PHONE_CALL_DETECTED | high | Phone call during exam |
| SPLIT_SCREEN_DETECTED | critical | Split screen mode |
| VPN_DETECTED | high | VPN connection active |
| CLIPBOARD_AI_CONTENT | high | AI content in clipboard |

## Preflight Checks

The `runPreFlightCheck()` function checks:
- USB Debugging enabled
- Developer Options enabled
- ADB connected
- No secure lock screen
- Side key set to Gemini/Assistant
- Home button set to Assistant
- AI apps in Quick Settings
- VPN active
- App cloners installed
- Device Admin not granted (Android)
- Guided Access not enabled (iOS)

## License
MIT - Edwisely