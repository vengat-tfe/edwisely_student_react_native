// CHAT DIALOG — the Freshchat webchat widget (same one the web uses) as a floating
// POPUP anchored at the bottom (a rounded card with margins). The widget fills the
// card; a floating X (top-right) reliably closes the popup, and tapping the
// backdrop closes it too. The WebView stays mounted while the Help Center is open
// so the widget PRELOADS in the background — opening is then instant.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { env } from '@core/config/env';
import { Loader, Touchable } from '@core/components';

import { Icon } from '../Icons';
import { useRequesterIdentity } from '../hooks/useTickets';
import { FONTS, T } from '../theme';

const { height: SCREEN_H } = Dimensions.get('window');
// Tall enough to actually use the widget (FAQ list, conversation, composer).
const POPUP_H = Math.round(Math.min(SCREEN_H * 0.86, 720));

// The widget's allowed-domain check needs a real origin; use the web app's own
// (already whitelisted in Freshchat) so the widget initializes exactly as on web.
const WEB_ORIGIN = 'https://main.d2cgtmqg4bxsu1.amplifyapp.com';

const buildHtml = (scriptSrc: string, widgetId: string, email: string, name: string): string => {
  const src = scriptSrc.startsWith('//') ? `https:${scriptSrc}` : scriptSrc;
  return `<!DOCTYPE html><html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html,body{margin:0;padding:0;height:100%;background:${T.surface};overflow:hidden;}
  #fc_frame,#fc_frame.fc-widget-normal,#fc_widget,#fc_frame.h-open{
    position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;
    width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;border:0!important;}
</style>
</head><body>
<script>
  function rn(m){try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(String(m))}catch(e){}}
  var EMAIL=${JSON.stringify(email)}, NAME=${JSON.stringify(name)}, WIDGET=${JSON.stringify(widgetId)};
  window.fcSettings={
    widgetUuid: WIDGET || undefined,
    config:{ headerProperty:{ hideChatButton:true } },
    onInit:function(){
      try{
        var fc=window.fcWidget;
        if(EMAIL){ try{ fc.setExternalId(EMAIL); fc.user.setEmail(EMAIL); if(NAME) fc.user.setFirstName(NAME); }catch(e){} }
        fc.on('widget:loaded',function(){ try{ fc.open(); }catch(e){} rn('READY'); });
        fc.on('widget:closed',function(){ rn('CLOSED'); });
        rn('INIT');
      }catch(e){ rn('ERR:'+e); }
    }
  };
  window.addEventListener('error',function(e){ rn('JSERR:'+(e&&e.message||'')); });
</script>
<script src="${src}" chat="true"></script>
</body></html>`;
};

interface Props {
  visible: boolean;
  onClose: () => void;
}

export const ChatDialog = ({ visible, onClose }: Props): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const { email, name } = useRequesterIdentity();
  const { scriptSrc, widgetId } = env.freshchat;
  const [ready, setReady] = useState(false);
  const webRef = useRef<WebView>(null);
  const visibleRef = useRef(visible);
  const anim = useRef(new Animated.Value(0)).current; // 0 = hidden, 1 = shown

  const html = useMemo(
    () => buildHtml(scriptSrc, widgetId, email, name),
    [scriptSrc, widgetId, email, name],
  );

  // Pop in/out. The WebView stays mounted throughout (preloaded), so it's instant.
  useEffect(() => {
    visibleRef.current = visible;
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration: visible ? 200 : 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    if (visible) {
      webRef.current?.injectJavaScript(
        'try{window.fcWidget&&window.fcWidget.open();}catch(e){}; true;',
      );
    }
  }, [visible, anim]);

  if (!scriptSrc) return null;

  const popupTranslate = anim.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View
        style={[
          styles.backdrop,
          { opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.3] }) },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close chat"
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.popup,
          {
            bottom: insets.bottom + 16,
            opacity: anim,
            transform: [{ translateY: popupTranslate }],
          },
        ]}
      >
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          source={{ html, baseUrl: WEB_ORIGIN }}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          mixedContentMode="always"
          allowsInlineMediaPlayback
          javaScriptCanOpenWindowsAutomatically
          scrollEnabled
          nestedScrollEnabled
          setSupportMultipleWindows={false}
          // SELF-HEAL: WKWebView's content process can die after the widget's images
          // fail to decode ("'WEBP' … err=-50" in the logs), which leaves the card
          // blank-white. Reload so the widget re-renders instead of staying stuck.
          onContentProcessDidTerminate={() => {
            if (env.isDev) {
              // eslint-disable-next-line no-console
              console.log('[Freshchat] content process died — reloading');
            }
            setReady(false);
            webRef.current?.reload();
          }}
          onRenderProcessGone={() => {
            setReady(false);
            webRef.current?.reload();
          }}
          onMessage={(e) => {
            const data = e.nativeEvent.data;
            if (env.isDev) {
              // eslint-disable-next-line no-console
              console.log('[Freshchat]', data);
            }
            if (data === 'READY') setReady(true);
            else if (data === 'CLOSED' && visibleRef.current) onClose();
          }}
          style={styles.web}
        />

        {ready ? null : (
          <View style={styles.loaderWrap} pointerEvents="none">
            <Loader fullscreen={false} color={T.muted} />
            <Text style={styles.loadingText}>Connecting you to support…</Text>
          </View>
        )}

        {/* Reliable close — floats over the widget's top-right corner. */}
        <Touchable accessibilityLabel="Close chat" onPress={onClose} style={styles.closeBtn}>
          <Icon.x size={16} color="#FFFFFF" />
        </Touchable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#12100E' },
  // Floating card anchored bottom, with side margins + rounded corners.
  popup: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: POPUP_H,
    backgroundColor: T.surface,
    borderRadius: 18,
    overflow: 'hidden',
    ...Platform.select({
      android: { elevation: 12 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.28,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
    }),
  },
  web: { flex: 1, backgroundColor: T.surface },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(38,36,32,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: T.surface,
  },
  loadingText: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted },
});
