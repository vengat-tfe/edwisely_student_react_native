// Platform-correct wording for exam-guard pre-flight failures. The library ships ONE message +
// instruction per failure code for both platforms, and some are written for Android — e.g.
// NO_LOCK_SCREEN says "Settings > Security > Screen Lock", a path that doesn't exist on an iPhone.
// Every pre-flight popup renders its text through here so the fix lives in one place (the
// vendored library itself stays untouched — no dist rebuild).
//
// ⚠️ PLATFORM: only iOS text is overridden; Android always gets the library's own wording.
import { Platform } from 'react-native';
import type { PreFlightFailure } from 'react-native-exam-guard';

interface PreflightText {
  message: string;
  instruction: string;
}

const IOS_TEXT: Record<string, PreflightText> = {
  NO_LOCK_SCREEN: {
    message: 'No passcode is set on this iPhone',
    instruction:
      'Settings → Face ID & Passcode (Touch ID & Passcode on iPhones with a Home button) → Turn Passcode On.',
  },
};

/** The message + instruction to show for a pre-flight failure on the current platform. */
export const preflightText = (f: PreFlightFailure): PreflightText =>
  (Platform.OS === 'ios' ? IOS_TEXT[f.code] : undefined) ?? {
    message: f.message,
    instruction: f.instruction,
  };
