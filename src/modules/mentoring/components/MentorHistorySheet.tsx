// Mentor history timeline sheet — 1:1 with the prototype's MentorHistorySheet().
import { StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import type { MentorHistoryEntry } from '../types';
import { C, FONTS, T } from '../theme';
import { Icon, Sheet } from './atoms';

export const MentorHistorySheet = ({
  history,
  insets,
  onClose,
}: {
  history: MentorHistoryEntry[];
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => (
  <Sheet
    title="Your mentor history"
    sub="How your mentoring has changed over time"
    tone={C.lilac}
    onClose={onClose}
    insets={insets}
  >
    <View>
      {history.length === 0 ? <Text style={styles.empty}>No mentor history yet.</Text> : null}
      {history.map((h, i, arr) => (
        <View key={h.id} style={styles.row}>
          <View style={styles.iconCol}>
            <View
              style={[styles.iconCircle, { backgroundColor: h.from ? C.plum.soft : T.surfaceAlt }]}
            >
              <Icon.user size={15} color={h.from ? C.plum.solid : T.mutedSoft} />
            </View>
            {i < arr.length - 1 ? <View style={styles.line} /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0, paddingBottom: 2 }}>
            <Text style={styles.when}>{h.when}</Text>
            <Text style={styles.title}>
              {h.from ? `Reassigned to ${h.to}` : `${h.to} assigned`}
            </Text>
            {h.from ? (
              <View style={styles.prevRow}>
                <Icon.refresh size={11} color={T.mutedSoft} />
                <Text style={styles.prevText}>Previously {h.from}</Text>
              </View>
            ) : null}
            <View style={styles.reasonBox}>
              <Text style={styles.reasonText}>{h.reason}</Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  empty: { fontSize: 12.5, color: T.muted, paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 12, paddingBottom: 16 },
  iconCol: { alignItems: 'center' },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { width: 2, flex: 1, backgroundColor: T.lineSoft, marginTop: 3 },
  when: { fontSize: 10, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  title: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2 },
  prevRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  prevText: { fontSize: 11.5, color: T.muted },
  reasonBox: {
    marginTop: 7,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  reasonText: { fontSize: 12.5, color: T.muted, lineHeight: 18 },
});
