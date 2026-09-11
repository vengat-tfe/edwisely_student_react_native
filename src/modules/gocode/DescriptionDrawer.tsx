// GC_014 — a side drawer (slides in from the trailing edge) that shows the question's
// description from inside the editor, so a student can re-read the prompt without
// leaving their code. Content mirrors the ProblemDetail "Description" tab.
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Diff, Eyebrow } from './components';
import { Icon } from './Icons';
import { MathOrText } from './MathText';
import { FONTS, T } from './theme';
import type { GoCodeQuestionDetails } from './types';

const { width: SCREEN_W } = Dimensions.get('window');
const PANEL_W = Math.min(SCREEN_W * 0.9, 440);

const FormatLine = ({ label, value }: { label: string; value: string }): JSX.Element => (
  <View style={{ marginTop: 8 }}>
    <Text style={styles.formatLabel}>{label.toUpperCase()}</Text>
    <Text style={styles.constraint}>{value}</Text>
  </View>
);

export const DescriptionDrawer = ({
  visible,
  details,
  onClose,
}: {
  visible: boolean;
  details: GoCodeQuestionDetails | undefined;
  onClose: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const tx = useRef(new Animated.Value(PANEL_W)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  // Stay mounted through the close animation so the slide-out actually plays.
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      tx.setValue(PANEL_W);
      backdrop.setValue(0);
      setMounted(true);
      Animated.parallel([
        Animated.timing(tx, {
          toValue: 0,
          duration: 260,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(tx, {
          toValue: PANEL_W,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted || !details) return null;
  const d = details;

  return (
    <Modal
      transparent
      statusBarTranslucent
      visible={mounted}
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.dim, { opacity: backdrop }]} pointerEvents="none" />
      <View style={styles.overlay}>
        <Touchable
          accessibilityLabel="Close description"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        >
          <View />
        </Touchable>
        <Animated.View
          style={[
            styles.panel,
            { width: PANEL_W, paddingTop: insets.top + 12, transform: [{ translateX: tx }] },
          ]}
        >
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>DESCRIPTION</Text>
              <Text style={styles.title} numberOfLines={2}>
                {d.title?.trim()}
              </Text>
              <View style={styles.headMeta}>
                <Diff d={d.difficulty} />
              </View>
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Icon.x size={16} color={T.muted} />
            </Touchable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 28 }}
            showsVerticalScrollIndicator={false}
          >
            <Eyebrow>Problem</Eyebrow>
            {/* BUG_008 — typeset LaTeX with KaTeX; plain text when there's none. */}
            <MathOrText value={d.description} style={styles.body} color={T.ink} fontSize={14.5} />

            {d.examples ? (
              <>
                <Eyebrow style={{ marginTop: 20 }}>Examples</Eyebrow>
                <View style={styles.codeBlock}>
                  <Text style={styles.codeMono}>{d.examples}</Text>
                </View>
              </>
            ) : null}

            {d.input_format1 || d.output_format1 ? (
              <>
                <Eyebrow style={{ marginTop: 20 }}>Format</Eyebrow>
                {d.input_format1 ? <FormatLine label="Input" value={d.input_format1} /> : null}
                {d.output_format1 ? <FormatLine label="Output" value={d.output_format1} /> : null}
                {d.input_format2 ? <FormatLine label="Input 2" value={d.input_format2} /> : null}
                {d.output_format2 ? <FormatLine label="Output 2" value={d.output_format2} /> : null}
              </>
            ) : null}

            {d.constraints_for_input || d.constraints_for_output ? (
              <>
                <Eyebrow style={{ marginTop: 20 }}>Constraints</Eyebrow>
                {d.constraints_for_input ? (
                  <MathOrText
                    value={d.constraints_for_input}
                    style={styles.constraint}
                    color={T.muted}
                    fontSize={12}
                  />
                ) : null}
                {d.constraints_for_output ? (
                  <MathOrText
                    value={d.constraints_for_output}
                    style={styles.constraint}
                    color={T.muted}
                    fontSize={12}
                  />
                ) : null}
              </>
            ) : null}

            {d.sample_input || d.sample_output ? (
              <>
                <Eyebrow style={{ marginTop: 20 }}>Sample</Eyebrow>
                <View style={styles.sampleCard}>
                  <Text style={styles.sampleLabel}>Input</Text>
                  <Text style={styles.sampleValue}>{d.sample_input || '—'}</Text>
                  <Text style={[styles.sampleLabel, { marginTop: 8 }]}>Output</Text>
                  <Text style={[styles.sampleValue, styles.sampleOut]}>
                    {d.sample_output || '—'}
                  </Text>
                </View>
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

/** Dismiss the keyboard, THEN open — a JS overlay renders below the keyboard otherwise. */
export const openDescription = (open: () => void): void => {
  Keyboard.dismiss();
  open();
};

const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.5)' },
  overlay: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  panel: {
    height: '100%',
    backgroundColor: T.bg,
    borderLeftWidth: 1,
    borderLeftColor: T.line,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 1.4,
  },
  title: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, marginTop: 4, lineHeight: 26 },
  headMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { marginTop: 8, fontSize: 14.5, lineHeight: 24, color: T.ink, fontFamily: FONTS.sans },
  codeBlock: { backgroundColor: T.surfaceAlt, borderRadius: 9, padding: 12, marginTop: 8 },
  codeMono: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink, lineHeight: 20 },
  sampleCard: { backgroundColor: T.surfaceAlt, borderRadius: 9, padding: 12, marginTop: 8 },
  sampleLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sampleValue: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink, lineHeight: 20, marginTop: 2 },
  sampleOut: { fontFamily: FONTS.monoBold },
  constraint: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  formatLabel: { fontSize: 9, fontFamily: FONTS.monoBold, color: T.mutedSoft, letterSpacing: 0.4 },
});
