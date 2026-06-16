// Full-screen document preview (mock — the prototype has no real file bytes).
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, ST, T, TEAL } from '../theme';
import { SolidButton } from './form';

export const DocPreview = ({
  file,
  onClose,
}: {
  file: string | null;
  onClose: () => void;
}): JSX.Element | null => {
  if (!file) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card}>
          <View style={styles.head}>
            <View style={styles.pdfBadge}>
              <Text style={styles.pdfBadgeText}>PDF</Text>
            </View>
            <Text style={styles.fileName} numberOfLines={1}>
              {file}
            </Text>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
              <Icon.x size={14} color={T.muted} />
            </Touchable>
          </View>
          <View style={styles.page}>
            <Icon.docs size={40} color={T.line} />
            <Text style={styles.pageText}>
              Document preview is mocked in this prototype. In the live app the attached file opens
              here.
            </Text>
          </View>
          <View style={styles.actions}>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </Touchable>
            <View style={{ flex: 1 }}>
              <SolidButton
                label="Download"
                tone={TEAL}
                onPress={onClose}
                leadingIcon={Icon.arrowDown}
                height={42}
                fontSize={13}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: T.surface,
    borderRadius: 16,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  pdfBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfBadgeText: { fontSize: 7.5, fontFamily: FONTS.monoBold, color: ST.danger },
  fileName: { flex: 1, fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: {
    backgroundColor: '#fff',
    margin: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  pageText: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  closeBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
});
