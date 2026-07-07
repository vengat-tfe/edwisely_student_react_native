// Exam-phase overlays: exit / end-early confirms (prototype AdaptiveExam modal) and
// the proctoring warning shown on return from an app switch (handoff §7 HIGH events).
import { StyleSheet, Text, View } from 'react-native';

import { CenterModal, GhostButton, PrimaryButton } from '../components';
import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';
import { TAB_SWITCH_LIMIT } from '../types';

/** 'exit' = leave the screen (progress stays saved server-side) · 'end' = submit now. */
export const ExamConfirmModal = ({
  kind,
  answeredCount,
  tone,
  onConfirm,
  onDismiss,
}: {
  kind: 'exit' | 'end';
  answeredCount: number;
  tone: Tone;
  onConfirm: () => void;
  onDismiss: () => void;
}): JSX.Element => {
  const isExit = kind === 'exit';
  return (
    <CenterModal onClose={onDismiss}>
      <View style={[styles.modalIcon, { backgroundColor: isExit ? ST.dangerSoft : tone.soft }]}>
        {isExit ? (
          <Icon.x size={22} color={ST.danger} />
        ) : (
          <Icon.flag size={20} color={tone.solid} />
        )}
      </View>
      <Text style={styles.modalTitle}>{isExit ? 'Leave the test?' : 'End the test now?'}</Text>
      <Text style={styles.modalBody}>
        {isExit
          ? 'Your progress is saved — you can resume this test anytime from Quizzes & tests.'
          : `You’ll see your analytics for the ${answeredCount} question${answeredCount !== 1 ? 's' : ''} you’ve answered so far. Remaining questions will be skipped.`}
      </Text>
      <View style={{ gap: 9 }}>
        <PrimaryButton
          label={isExit ? 'Leave test' : 'End & see results'}
          onPress={onConfirm}
          tone={isExit ? { solid: ST.danger, soft: ST.dangerSoft, ink: '#A52A1D' } : tone}
          height={46}
          fontSize={14.5}
        />
        <GhostButton label="Keep going" onPress={onDismiss} height={44} />
      </View>
    </CenterModal>
  );
};

/** HIGH-severity treatment for tabHidden: visible counter + auto-submit warning. */
export const ProctorWarningModal = ({
  count,
  tone,
  onDismiss,
}: {
  count: number;
  tone: Tone;
  onDismiss: () => void;
}): JSX.Element => (
  <CenterModal onClose={onDismiss}>
    <View style={[styles.modalIcon, { backgroundColor: ST.warningSoft }]}>
      <Icon.shield size={21} color={ST.warning} />
    </View>
    <Text style={styles.modalTitle}>App switch detected</Text>
    <Text style={styles.modalBody}>
      Leaving the app during a test is recorded as a violation ({count} of {TAB_SWITCH_LIMIT}).
      {'\n'}At {TAB_SWITCH_LIMIT} the test is auto-submitted.
    </Text>
    <PrimaryButton
      label="Continue test"
      onPress={onDismiss}
      tone={tone}
      height={46}
      fontSize={14.5}
    />
  </CenterModal>
);

const styles = StyleSheet.create({
  modalIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  modalTitle: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink, marginBottom: 6 },
  modalBody: { fontSize: 13, color: T.muted, lineHeight: 20, marginBottom: 18 },
});
