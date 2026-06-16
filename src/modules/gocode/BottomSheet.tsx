// Reusable bottom-sheet (pure-JS Modal — identical on iOS + Android).
//
// Layout: the sheet is a maxHeight column. The body is `flexShrink:1, minHeight:0`
// so a tall list shrinks/scrolls instead of pushing the footer off-screen; the
// footer is a `flexShrink:0` sibling that is ALWAYS visible.
//
// Safe area: `useSafeAreaInsets()` returns 0 INSIDE a RN Modal (separate native
// window, outside the SafeAreaProvider). So the parent screen passes its real
// `bottomInset`; we also floor it so the footer never sits flush on the gesture bar.
import type { ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T } from './theme';

export const BottomSheet = ({
  title,
  subtitle,
  onClose,
  children,
  footer,
  maxHeightPct = 86,
  bottomInset,
}: {
  title?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxHeightPct?: number;
  /** Pass the parent screen's insets.bottom — inside a Modal the hook reads 0. */
  bottomInset?: number;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const pad = Math.max(bottomInset ?? insets.bottom, 12);
  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <View />
        </Touchable>
        <View style={[styles.sheet, { maxHeight: `${maxHeightPct}%` }]}>
          <View style={styles.handle} />
          {title ? (
            <View style={styles.head}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>
          ) : null}
          <View style={styles.body}>{children}</View>
          {footer ? (
            <View style={[styles.footer, { paddingBottom: pad + 12 }]}>{footer}</View>
          ) : (
            <View style={{ height: pad }} />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
  },
  title: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink },
  subtitle: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 17 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Shrinkable, scroll-capable content area. A ScrollView child should use flex:1.
  body: { flexShrink: 1, minHeight: 0 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
});
