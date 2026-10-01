// Mentor hero card — 1:1 with the prototype's MentorCard().
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import type { MentorProfile } from '../types';
import { C, FONTS } from '../theme';
import { GradientPanel, Icon } from './atoms';

export const MentorCard = ({
  mentor,
  onMessage,
  onRequest,
}: {
  mentor: MentorProfile;
  onMessage: () => void;
  onRequest: () => void;
}): JSX.Element => (
  <GradientPanel
    colors={[C.plum.ink, C.plum.solid, C.lilac.solid]}
    offsets={[0, 0.6, 1]}
    radius={18}
    hexBox={{ size: 120, top: -26, right: -20 }}
    style={styles.card}
  >
    <Text style={styles.eyebrow}>Your mentor</Text>
    <View style={styles.row}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{mentor.avatar}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.name}>{mentor.name}</Text>
        <Text style={styles.role}>{mentor.role}</Text>
        <View style={styles.metaCol}>
          {/* The backend sends null for a mentor never met / with no assignment
              date — skip the row rather than render a dangling "Last met ". */}
          {mentor.lastMet ? (
            <View style={styles.metaRow}>
              <Icon.clock size={11} color="rgba(255,255,255,0.8)" />
              <Text style={styles.metaText}>Last met {mentor.lastMet}</Text>
            </View>
          ) : null}
          {mentor.since ? (
            <View style={styles.metaRow}>
              <Icon.user size={11} color="rgba(255,255,255,0.8)" />
              <Text style={styles.metaText}>Your mentor since {mentor.since}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
    <View style={styles.actions}>
      <Touchable
        accessibilityLabel="Message"
        onPress={onMessage}
        style={[styles.btn, styles.btnMessage]}
      >
        <Icon.chat size={15} color={C.plum.solid} />
        <Text style={[styles.btnText, { color: C.plum.ink }]}>Message</Text>
      </Touchable>
      <Touchable
        accessibilityLabel="Request 1:1"
        onPress={onRequest}
        style={[styles.btn, styles.btnRequest]}
      >
        <Icon.calendar size={15} color="#fff" />
        <Text style={[styles.btnText, { color: '#fff' }]}>Request 1:1</Text>
      </Touchable>
    </View>
  </GradientPanel>
);

const styles = StyleSheet.create({
  card: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 15 },
  eyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    opacity: 0.85,
    textTransform: 'uppercase',
    color: '#fff',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 9 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 48,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontFamily: FONTS.sansBold, color: C.plum.ink },
  name: { fontSize: 17, fontFamily: FONTS.sansBold, color: '#fff', letterSpacing: -0.2 },
  role: { fontSize: 11.5, color: '#fff', opacity: 0.9, marginTop: 1 },
  metaCol: { marginTop: 2, gap: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 10.5, fontFamily: FONTS.mono, color: '#fff', opacity: 0.75 },
  actions: { flexDirection: 'row', gap: 9, marginTop: 14 },
  btn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  btnMessage: { backgroundColor: '#fff' },
  btnRequest: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  btnText: { fontSize: 13, fontFamily: FONTS.sansBold },
});
