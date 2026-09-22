// Full-screen viewer for a course-level simulation (getStudyContentV2 `simulations[]`).
// A simulation is a self-contained interactive HTML page — it only runs in a real browser
// runtime, so it loads its presigned `url` in a WebView with JavaScript on. Header matches
// the web viewer: play-square icon, name, "SIMULATION · UNIT · TOPIC", Restart, Fullscreen, ✕.
//   • Restart reloads the page (simulations have no reset of their own).
//   • Fullscreen hides the header and turns the page 90° to fill the phone in landscape —
//     many simulations are landscape-first and the app is portrait-locked. The turn is a
//     CSS rotation INSIDE the page: rotating the WebView itself renders it blurred on iOS
//     and remounts (reloads) it.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import { WebView } from 'react-native-webview';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, T, type Tone } from '../theme';
import type { CoSimulation } from '../types';

// Lay the page out as a landscape sheet (width = screen height) and turn it clockwise onto
// the portrait screen. WebKit keeps text sharp and maps touches through the transform.
const ROTATE_ON = `(function(){var s=document.getElementById('__edw_rot');
if(!s){s=document.createElement('style');s.id='__edw_rot';document.head.appendChild(s);}
s.textContent='html{width:100vh!important;height:100vw!important;overflow:hidden!important;'+
'transform-origin:top left;transform:rotate(90deg) translateY(-100%);}'+
'body{width:100vh!important;height:100vw!important;overflow:auto!important;}';
window.dispatchEvent(new Event('resize'));})();true;`;
const ROTATE_OFF = `(function(){var s=document.getElementById('__edw_rot');if(s)s.remove();
window.dispatchEvent(new Event('resize'));})();true;`;

export const SimulationViewer = ({
  simulation,
  tone,
  insets,
  onClose,
}: {
  simulation: CoSimulation;
  tone: Tone;
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const webRef = useRef<WebView>(null);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const fullRef = useRef(false);
  fullRef.current = full;

  useEffect(() => {
    webRef.current?.injectJavaScript(full ? ROTATE_ON : ROTATE_OFF);
    if (!full) return undefined;
    // Fullscreen also hides the status bar (the app drives the bars via edge-to-edge).
    SystemBars.setHidden(true);
    return () => SystemBars.setHidden(false);
  }, [full]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (full) setFull(false);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [full, onClose]);

  const restart = (): void => {
    setFailed(false);
    webRef.current?.reload();
  };

  const meta = ['Simulation', simulation.unit_name, simulation.topic_name]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(' · ');

  const web = (
    <WebView
      ref={webRef}
      source={{ uri: simulation.url }}
      style={styles.web}
      javaScriptEnabled
      domStorageEnabled
      originWhitelist={['*']}
      allowsInlineMediaPlayback
      startInLoadingState
      renderLoading={() => (
        <View style={[styles.center, StyleSheet.absoluteFillObject]}>
          <ActivityIndicator color={tone.solid} />
        </View>
      )}
      // A reload (Restart) drops the injected style — put it back while in fullscreen.
      onLoadEnd={() => {
        if (fullRef.current) webRef.current?.injectJavaScript(ROTATE_ON);
      }}
      onError={() => setFailed(true)}
      onHttpError={(e) => {
        // An expired presigned link answers 403.
        if (e.nativeEvent.statusCode >= 400) setFailed(true);
      }}
    />
  );

  return (
    <View style={styles.root}>
      {full ? null : (
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
            <Icon.playSquare size={17} color={tone.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hTitle} numberOfLines={1}>
              {simulation.name.trim()}
            </Text>
            <Text style={styles.hMeta} numberOfLines={1}>
              {meta}
            </Text>
          </View>
          <Touchable accessibilityLabel="Restart" onPress={restart} style={styles.iconBtn}>
            <Icon.refresh size={15} color={T.ink} />
          </Touchable>
          <Touchable
            accessibilityLabel="Fullscreen"
            onPress={() => setFull(true)}
            style={[styles.iconBtn, { backgroundColor: tone.solid, borderColor: tone.solid }]}
          >
            <Icon.maximize size={15} color="#fff" />
          </Touchable>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
            <Icon.x size={15} color={T.ink} />
          </Touchable>
        </View>
      )}

      <View style={styles.body}>
        {failed ? (
          <View style={styles.center}>
            <Text style={styles.failTitle}>This simulation couldn’t load</Text>
            <Text style={styles.failBody}>
              The link may have expired. Close it and open the Study tab again to refresh.
            </Text>
            <Touchable
              accessibilityLabel="Try again"
              onPress={restart}
              style={[styles.retry, { backgroundColor: tone.solid }]}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Touchable>
          </View>
        ) : (
          web
        )}
      </View>
      {full ? (
        // The page is turned clockwise, so the phone's top-right is the landscape top-left.
        <View style={[styles.exitWrap, { top: insets.top + 8 }]}>
          <Touchable
            accessibilityLabel="Exit fullscreen"
            onPress={() => setFull(false)}
            style={styles.exitBtn}
          >
            <Icon.x size={16} color="#fff" />
          </Touchable>
        </View>
      ) : (
        <View style={{ height: insets.bottom, backgroundColor: T.surface }} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 50, backgroundColor: T.bg },
  body: { flex: 1, backgroundColor: '#fff', overflow: 'hidden' },
  web: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  hMeta: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  failTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, textAlign: 'center' },
  failBody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  retry: { height: 38, paddingHorizontal: 18, borderRadius: 9, justifyContent: 'center' },
  exitWrap: { position: 'absolute', right: 10, transform: [{ rotate: '90deg' }] },
  exitBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(20,20,24,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: '#fff' },
});
