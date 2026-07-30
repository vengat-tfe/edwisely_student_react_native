// Long-press contextual menu for a message — a small popup anchored just ABOVE or BELOW
// the pressed bubble (the screen decides from the row's on-screen position). Edit shows
// only for an own message inside the 15-minute window; Copy is always available.
// Absolute-fill JS overlay (NOT a native <Modal> — project rule).
import { useEffect, useRef } from 'react';
import { Animated, Dimensions, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, ST, T } from '../theme';

export interface ContextAnchor {
  /** Window Y to anchor to (row top when `above`, row bottom otherwise). */
  y: number;
  above: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export const MessageContextMenu = ({
  anchor,
  onEdit,
  onCopy,
  onDelete,
  onClose,
}: {
  anchor: ContextAnchor | null;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: anchor ? 1 : 0,
      duration: 130,
      useNativeDriver: true,
    }).start();
  }, [anchor, anim]);

  if (!anchor) return null;

  const screenH = Dimensions.get('window').height;
  const pos = anchor.above ? { bottom: screenH - anchor.y + 8 } : { top: anchor.y + 8 };

  return (
    <View style={styles.overlay}>
      <Touchable
        accessibilityLabel={t('discussions.cancel')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      >
        <View />
      </Touchable>
      <Animated.View style={[styles.anchor, pos, { opacity: anim }]}>
        <View style={styles.menu}>
          {anchor.canEdit ? (
            <Touchable
              accessibilityLabel={t('discussions.edit')}
              onPress={onEdit}
              style={styles.row}
              pressedStyle={styles.rowPressed}
            >
              <Icon.pencil size={16} color={T.muted} />
              <Text style={styles.label}>{t('discussions.edit')}</Text>
            </Touchable>
          ) : null}
          {anchor.canEdit ? <View style={styles.divider} /> : null}
          <Touchable
            accessibilityLabel={t('discussions.copyText')}
            onPress={onCopy}
            style={styles.row}
            pressedStyle={styles.rowPressed}
          >
            <Icon.copy size={16} color={T.muted} />
            <Text style={styles.label}>{t('discussions.copyText')}</Text>
          </Touchable>
          {anchor.canDelete ? <View style={styles.divider} /> : null}
          {anchor.canDelete ? (
            <Touchable
              accessibilityLabel={t('discussions.delete')}
              onPress={onDelete}
              style={styles.row}
              pressedStyle={styles.rowPressedDanger}
            >
              <Icon.trash size={16} color={ST.danger} />
              <Text style={[styles.label, { color: ST.danger }]}>{t('discussions.delete')}</Text>
            </Touchable>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 97 },
  anchor: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  menu: {
    minWidth: 168,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 4,
    // Even elevation across platforms without the SVG-elevation glitch: use a border + subtle iOS shadow.
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowPressed: { backgroundColor: T.surfaceAlt },
  rowPressedDanger: { backgroundColor: ST.dangerSoft },
  divider: { height: 1, backgroundColor: T.lineSoft, marginHorizontal: 12 },
  label: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
