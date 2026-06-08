import { Alert } from 'react-native';

/**
 * App-wide "OK" popup. Title defaults to "Alert"; the body is shown verbatim
 * (e.g. a raw server message). Centralized here so the whole app can later swap
 * the native Alert for a themed in-app modal in ONE place.
 */
export const showAlert = (message: string, onOk?: () => void, title = 'Alert'): void => {
  Alert.alert(title, message, [{ text: 'OK', onPress: onOk }], { cancelable: false });
};

/** Seconds from now until an IST ("YYYY-MM-DD HH:mm:ss", +05:30) unlock timestamp. */
export const secondsUntilIST = (istTimestamp: string): number => {
  const iso = `${istTimestamp.replace(' ', 'T')}+05:30`;
  const unlockMs = new Date(iso).getTime();
  if (Number.isNaN(unlockMs)) return 0;
  return Math.max(0, Math.round((unlockMs - Date.now()) / 1000));
};
