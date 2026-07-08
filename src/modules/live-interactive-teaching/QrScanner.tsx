// Full-screen QR scanner overlay (expo-camera). Fires `onScanned(code)` once with the decoded
// value; the caller runs the SAME validateCode + join flow as manual code entry. Absolute-fill
// overlay (not a native Modal), closes via ✕.
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS } from './theme';

export const QrScanner = ({
  onScanned,
  onClose,
}: {
  onScanned: (code: string) => void;
  onClose: () => void;
}): JSX.Element => {
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const handled = useRef(false);

  // Ask for camera access on mount (once) if we don't have it yet.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const handle = (data: string): void => {
    if (handled.current || !data.trim()) return;
    handled.current = true; // guard: onBarcodeScanned fires repeatedly
    onScanned(data.trim());
  };

  return (
    <View style={styles.overlay}>
      {permission?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={(e) => handle(e.data)}
        />
      ) : (
        <View style={styles.perm}>
          <Text style={styles.permText}>Camera access is needed to scan the session QR.</Text>
          <Touchable
            accessibilityLabel="Allow camera"
            onPress={() => void requestPermission()}
            style={styles.permBtn}
          >
            <Text style={styles.permBtnText}>Allow camera</Text>
          </Touchable>
        </View>
      )}

      <View pointerEvents="none" style={styles.frame} />
      <Text style={styles.hint}>Point at the QR code on the faculty screen</Text>

      <Touchable
        accessibilityLabel="Close scanner"
        onPress={onClose}
        style={[styles.close, { top: insets.top + 12 }]}
      >
        <Icon.x size={20} color="#fff" />
      </Touchable>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  perm: { alignItems: 'center', paddingHorizontal: 32, gap: 14 },
  permText: { color: '#fff', fontFamily: FONTS.sans, fontSize: 14, textAlign: 'center' },
  permBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  permBtnText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 14 },
  frame: {
    width: 230,
    height: 230,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.85)',
    borderRadius: 20,
  },
  hint: {
    position: 'absolute',
    bottom: 90,
    color: '#fff',
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  close: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
