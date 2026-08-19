// Standalone PHQ-9 check-in sheet, opened from an active session's
// "complete your check-in" nudge — 1:1 with the prototype's PHQ9Sheet().
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { PHQ9_ITEMS } from '../counsellingConstants';
import { C, FONTS, T } from '../theme';
import type { CounsellingSession, SubmitPhq9Input } from '../types';
import { Icon, Sheet } from './atoms';
import { isPhq9Complete, Phq9Form, type Phq9Answers } from './Phq9Form';

export const Phq9Sheet = ({
  session,
  counsellorName,
  insets,
  onClose,
  onSubmit,
}: {
  session: CounsellingSession;
  counsellorName: string;
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (input: SubmitPhq9Input) => void;
}): JSX.Element => {
  const [answers, setAnswers] = useState<Phq9Answers>({});
  const [skipped, setSkipped] = useState(false);
  const answered = PHQ9_ITEMS.filter((it) => answers[it.id] != null).length;
  const complete = isPhq9Complete(answers);
  const canSubmit = complete || skipped;

  const submit = (): void => {
    if (!canSubmit) return;
    if (skipped) {
      onSubmit({ id: session.id, skipped: true });
      return;
    }
    const score = PHQ9_ITEMS.reduce((sum, it) => sum + (answers[it.id] ?? 0), 0);
    onSubmit({ id: session.id, skipped: false, score, item9: answers.q9 ?? 0 });
  };

  return (
    <Sheet
      title="Your check-in"
      sub="Confidential · seen only by your counsellor"
      tone={C.lilac}
      onClose={onClose}
      insets={insets}
      footer={
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={onClose}
            style={[styles.btn, styles.ghost]}
          >
            <Text style={styles.ghostText}>Close</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Submit"
            disabled={!canSubmit}
            onPress={submit}
            style={[styles.btn, styles.primary, { flex: 1, opacity: canSubmit ? 1 : 0.5 }]}
          >
            <Icon.check size={13} color="#fff" />
            <Text style={styles.primaryText}>{skipped ? 'Done' : `Submit (${answered}/9)`}</Text>
          </Touchable>
        </>
      }
    >
      <Phq9Form
        answers={answers}
        onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
        onSkip={() => {
          setSkipped(true);
          setAnswers({});
        }}
        skipped={skipped}
        counsellorName={counsellorName}
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  btn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, paddingHorizontal: 14 },
  ghostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  primary: { backgroundColor: C.plum.solid },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
