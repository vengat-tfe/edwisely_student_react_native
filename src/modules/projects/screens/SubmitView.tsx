// Submit a step — written response + real file attachments + rubric preview.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Eyebrow, SubHeader } from '../components';
import { prFmtDate, prRelDue } from '../data/projects';
import { Icon } from '../Icons';
import { promptAttach } from '../pickers';
import { FONTS, inkOn, PT, ST, T, TEXT_MAX } from '../theme';
import type { ProjFile, Project, Step } from '../types';

// Written-response field: holds a static minimum height; the user drags the corner
// grip to resize it (mirrors the prototype's CSS `resize: vertical`). Bounded between
// the min and a cap; text scrolls inside once it overflows the chosen height.
const INPUT_MIN_H = 110;
const INPUT_MAX_H = 420;

export const SubmitView = ({
  p,
  step,
  stepNo,
  stepTotal,
  onBack,
  onSubmit,
}: {
  p: Project;
  step: Step;
  stepNo: number;
  stepTotal: number;
  onBack: () => void;
  onSubmit: (out: { files: ProjFile[]; text: string; late: boolean }) => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [files, setFiles] = useState<ProjFile[]>(step.sub?.files ?? []);
  const [text, setText] = useState(step.sub?.text ?? '');

  // Manual resize: the corner grip drives the field height on the UI thread, clamped
  // between the static min and the cap. The pan activating cancels the surrounding
  // scroll view, so dragging the grip never fights the scroll.
  const inputH = useSharedValue(INPUT_MIN_H);
  const dragStartH = useSharedValue(INPUT_MIN_H);
  const resizeGesture = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onStart(() => {
      dragStartH.value = inputH.value;
    })
    .onUpdate((e) => {
      inputH.value = Math.min(
        INPUT_MAX_H,
        Math.max(INPUT_MIN_H, dragStartH.value + e.translationY),
      );
    });
  const inputAnimStyle = useAnimatedStyle(() => ({ height: inputH.value }));

  const late = prRelDue(step.dueISO).includes('ago');
  const lateDays = late
    ? Math.max(1, Math.abs(Math.round((new Date(step.dueISO).getTime() - Date.now()) / 864e5)))
    : 0;
  const penalty = late ? Math.min(100, lateDays * (p.timeline.penaltyPctPerDay || 0)) : 0;
  const canSubmit = files.length > 0 || text.trim().length > 0;
  const charsLeft = TEXT_MAX - text.length;
  const charsWarn = charsLeft <= 150;

  const addFile = (): void => {
    if (files.length >= step.maxFiles) return;
    promptAttach((f) => setFiles((arr) => (arr.length >= step.maxFiles ? arr : [...arr, f])), {
      formats: step.formats,
      maxMB: step.maxMB,
    });
  };

  return (
    <View style={styles.screen}>
      {/* White fills the status-bar inset so the transparent (edge-to-edge) bar shows the
          header's own white, not a cream T.bg seam above it. */}
      <View style={{ paddingTop: insets.top, backgroundColor: T.surface }}>
        <SubHeader
          title={`Submit · ${step.title}`}
          sub={`Step ${stepNo} of ${stepTotal} · ${step.maxMarks} marks · due ${prFmtDate(step.dueISO)}`}
          stepNo={stepNo}
          stepTotal={stepTotal}
          onBack={onBack}
        />
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 22, gap: 15 }}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {step.description?.trim() ? (
            <Text style={styles.cardBody}>{step.description}</Text>
          ) : (
            <Text style={styles.cardHint}>
              No description was added for this step. Write a short response and attach your file
              {step.maxFiles > 1 ? 's' : ''} below
              {step.formats.length > 0 ? ` (${step.formats.map((f) => '.' + f).join(', ')})` : ''},
              then submit.
            </Text>
          )}
        </View>

        {late ? (
          <View style={styles.lateBox}>
            <Icon.clock size={16} color={ST.danger} style={{ marginTop: 1 }} />
            <Text style={styles.lateText}>
              <Text style={{ fontFamily: FONTS.sansBold, color: ST.danger }}>
                Past its due date.{' '}
              </Text>
              {p.timeline.bufferDays > 0
                ? `You're in the ${p.timeline.bufferDays}-day buffer — submitting now applies a −${penalty}% late penalty.`
                : 'The submission window has closed.'}
            </Text>
          </View>
        ) : null}

        {/* written response */}
        <View>
          <View style={styles.labelRow}>
            <Eyebrow>Written response</Eyebrow>
            <Text style={styles.optional}>optional</Text>
          </View>
          <Animated.View style={[styles.textAreaWrap, inputAnimStyle]}>
            <TextInput
              value={text}
              onChangeText={(v) => setText(v.slice(0, TEXT_MAX))}
              multiline
              placeholder="Type your response, notes, or explanation…"
              placeholderTextColor={T.mutedSoft}
              textAlignVertical="top"
              style={styles.textArea}
            />
            <GestureDetector gesture={resizeGesture}>
              <View style={styles.resizeHandle} accessibilityLabel="Resize response field">
                <View style={styles.gripLine1} />
                <View style={styles.gripLine2} />
              </View>
            </GestureDetector>
          </Animated.View>
          <View style={styles.counterRow}>
            <View style={styles.counterTrack}>
              <View
                style={{
                  height: '100%',
                  width: `${Math.min(100, (text.length / TEXT_MAX) * 100)}%`,
                  backgroundColor: charsLeft <= 0 ? ST.danger : charsWarn ? ST.warning : PT.solid,
                }}
              />
            </View>
            <Text
              style={[
                styles.counterText,
                {
                  color: charsLeft <= 0 ? ST.danger : charsWarn ? ST.warning : T.mutedSoft,
                  fontFamily: charsWarn ? FONTS.monoBold : FONTS.mono,
                },
              ]}
            >
              {text.length.toLocaleString()} / {TEXT_MAX.toLocaleString()}
            </Text>
          </View>
        </View>

        {/* attachments */}
        <View>
          <Eyebrow style={{ marginBottom: 8 }}>
            Attachments · up to {step.maxFiles} file{step.maxFiles > 1 ? 's' : ''} · {step.maxMB} MB
            each
          </Eyebrow>
          <View style={styles.formatRow}>
            {step.formats.map((f) => (
              <View key={f} style={styles.formatChip}>
                <Text style={styles.formatChipText}>.{f}</Text>
              </View>
            ))}
          </View>
          {files.map((f, i) => (
            <View key={i} style={styles.fileItem}>
              <View style={styles.fileIcon}>
                <Icon.docs size={14} color={PT.solid} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.fileName} numberOfLines={1}>
                  {f.name}
                </Text>
                {f.size ? <Text style={styles.fileSize}>{f.size}</Text> : null}
              </View>
              <Touchable
                accessibilityLabel={`Remove ${f.name}`}
                onPress={() => setFiles((arr) => arr.filter((_, k) => k !== i))}
              >
                <Icon.x size={14} color={T.mutedSoft} />
              </Touchable>
            </View>
          ))}
          {files.length < step.maxFiles ? (
            <Touchable
              accessibilityLabel="Attach a file"
              onPress={addFile}
              style={styles.attachBtn}
            >
              <Icon.plus size={16} color={PT.solid} />
              <Text style={styles.attachText}>Attach a file</Text>
            </Touchable>
          ) : null}
        </View>

        {/* rubric preview */}
        {step.rubric.length > 0 ? (
          <View>
            <Eyebrow style={{ marginBottom: 9 }}>How this is graded</Eyebrow>
            <View style={styles.rubricCard}>
              {step.rubric.map((r, i) => (
                <View key={r.id} style={[styles.rubricRow, i ? styles.rubricDivider : null]}>
                  <Text style={styles.rubricCriterion}>{r.criterion}</Text>
                  <Text style={styles.rubricWeight}>{r.weight}%</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable accessibilityLabel="Cancel" onPress={onBack} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Submit step"
          disabled={!canSubmit}
          onPress={() => onSubmit({ files, text, late })}
          style={[styles.submitBtn, { opacity: canSubmit ? 1 : 0.5 }]}
        >
          <Icon.check size={16} color={inkOn(PT.solid)} />
          <Text style={[styles.submitText, { color: inkOn(PT.solid) }]}>
            {late ? `Submit late (−${penalty}%)` : 'Submit step'}
          </Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  cardBody: { fontSize: 13.5, color: T.ink, lineHeight: 22 },
  cardHint: { fontSize: 13, color: T.muted, lineHeight: 20 },
  lateBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: `${ST.danger}10`,
    borderWidth: 1,
    borderColor: `${ST.danger}44`,
    borderRadius: 12,
    padding: 13,
  },
  lateText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 8 },
  optional: { fontSize: 11, color: T.mutedSoft },
  textAreaWrap: { position: 'relative' },
  textArea: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.surface,
    lineHeight: 21,
  },
  // Drag-to-resize grip in the bottom-right corner (the two diagonal strokes mimic the
  // browser's native `resize: vertical` handle).
  resizeHandle: {
    position: 'absolute',
    right: 1.5,
    bottom: 1.5,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomRightRadius: 12,
  },
  gripLine1: {
    position: 'absolute',
    right: 5,
    bottom: 9,
    width: 13,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: T.mutedSoft,
    transform: [{ rotate: '-45deg' }],
  },
  gripLine2: {
    position: 'absolute',
    right: 3,
    bottom: 5,
    width: 8,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: T.mutedSoft,
    transform: [{ rotate: '-45deg' }],
  },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  counterTrack: {
    flex: 1,
    height: 3,
    borderRadius: 3,
    backgroundColor: T.lineSoft,
    overflow: 'hidden',
  },
  counterText: { fontSize: 11, fontFamily: FONTS.mono },
  formatRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap', marginBottom: 10 },
  formatChip: {
    backgroundColor: PT.soft,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  formatChipText: { fontSize: 11, fontFamily: FONTS.monoBold, color: PT.ink },
  fileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    marginBottom: 8,
  },
  fileIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: PT.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  fileSize: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    height: 58,
    borderWidth: 1.5,
    borderColor: T.line,
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
  },
  attachText: { color: T.muted, fontSize: 13, fontFamily: FONTS.sansSemibold },
  rubricCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  rubricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  rubricDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  rubricCriterion: { flex: 1, fontSize: 13, color: T.ink, fontFamily: FONTS.sansSemibold },
  rubricWeight: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  footer: {
    flexDirection: 'row',
    gap: 11,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  cancelBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: T.muted, fontSize: 14, fontFamily: FONTS.sansSemibold },
  submitBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: PT.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitText: { fontSize: 14.5, fontFamily: FONTS.sansSemibold },
});
