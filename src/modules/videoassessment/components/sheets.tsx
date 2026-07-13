// The three record-flow bottom sheets (Submit / End / Question nav). Built as
// absolute-fill JS overlays (NOT native Modals) so the shared global loader/toast
// hosts still render above them. 1:1 with SubmitSheet()/EndSheet()/QNavSheet().
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { C, F } from '../theme';
import type { Question } from '../types';
import { answeredCount, type FlowState } from './flowState';
import { Icon } from './Icon';
import { vs } from './styles';
import { Btn } from './ui';

const Backdrop = ({ onPress }: { onPress: () => void }): JSX.Element => (
  <Pressable style={StyleSheet.absoluteFill} onPress={onPress} />
);

export const SubmitSheet = ({
  s,
  bottomInset,
  onDismiss,
  onKeep,
  onSubmit,
}: {
  s: FlowState;
  bottomInset: number;
  onDismiss: () => void;
  onKeep: () => void;
  onSubmit: () => void;
}): JSX.Element => {
  const done = answeredCount(s);
  return (
    <View style={vs.overlay}>
      <Backdrop onPress={onDismiss} />
      <View style={[vs.sheet, { paddingBottom: 20 + bottomInset }]}>
        <View style={vs.grab} />
        <Text style={vs.sheetTitle}>Submit your answers?</Text>
        <Text style={vs.sheetBody}>
          {done} of {s.cfg.n} answered — your selected take for each is submitted. Some may still be
          uploading; that finishes in the background.
        </Text>
        <View style={{ flexDirection: 'row', gap: 9, marginTop: 16 }}>
          <Btn label="Not yet" variant="ghost" size="md" onPress={onKeep} style={{ flex: 1 }} />
          <Btn
            label="Submit now"
            variant="primary"
            size="md"
            onPress={onSubmit}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </View>
  );
};

export const EndSheet = ({
  s,
  bottomInset,
  onDismiss,
  onSubmit,
  onLeave,
  onKeep,
}: {
  s: FlowState;
  bottomInset: number;
  onDismiss: () => void;
  onSubmit: () => void;
  onLeave: () => void;
  onKeep: () => void;
}): JSX.Element => {
  const done = answeredCount(s);
  const n = s.cfg.n;
  return (
    <View style={vs.overlay}>
      <Backdrop onPress={onDismiss} />
      <View style={[vs.sheet, { paddingBottom: 20 + bottomInset }]}>
        <View style={vs.grab} />
        <Text style={vs.sheetTitle}>End the assessment?</Text>
        <Text style={vs.sheetBody}>
          You&apos;ve answered{' '}
          <Text style={{ fontFamily: F.sans700, color: C.muted }}>
            {done} of {n}
          </Text>{' '}
          question
          {n === 1 ? '' : 's'}. You can submit what you&apos;ve recorded now, or leave without
          submitting.
          {done < n ? (
            <Text style={{ color: C.warning }}> {n - done} not yet answered.</Text>
          ) : null}
        </Text>
        <View style={{ gap: 9, marginTop: 16 }}>
          <Btn
            label="Submit & end"
            variant="primary"
            size="md"
            leftIcon="check"
            onPress={onSubmit}
          />
          <Btn
            label="Leave without submitting"
            variant="ghost"
            size="md"
            tone={C.danger}
            onPress={onLeave}
          />
          <Btn label="Keep going" variant="ghost" size="md" onPress={onKeep} />
        </View>
      </View>
    </View>
  );
};

export const QNavSheet = ({
  s,
  questions,
  bottomInset,
  onDismiss,
  onClose,
  onJump,
  onSubmit,
}: {
  s: FlowState;
  questions: Question[];
  bottomInset: number;
  onDismiss: () => void;
  onClose: () => void;
  onJump: (i: number) => void;
  onSubmit: () => void;
}): JSX.Element => {
  const done = answeredCount(s);
  return (
    <View style={vs.overlay}>
      <Backdrop onPress={onDismiss} />
      <View style={[vs.sheet, { paddingBottom: 20 + bottomInset }]}>
        <View style={vs.grab} />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 4,
          }}
        >
          <Text style={{ fontFamily: F.serif, fontSize: 17, color: C.ink }}>Questions</Text>
          <Touchable style={vs.iconbtn} onPress={onClose} accessibilityLabel="Close">
            <Icon name="x" size={15} color={C.muted} />
          </Touchable>
        </View>
        <Text style={{ fontFamily: F.sans400, fontSize: 11.5, color: C.muted, marginBottom: 13 }}>
          {done} of {s.cfg.n} answered · tap a question to switch to it.
        </Text>
        <View style={{ gap: 8 }}>
          {questions.map((q, i) => {
            const ans = (s.chosen[i] ?? -1) >= 0;
            const cur = i === s.idx;
            return (
              <Touchable
                key={i}
                onPress={() => onJump(i)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                  borderWidth: 1,
                  borderColor: cur ? C.primary : C.line,
                  backgroundColor: cur ? C.primarySoft : C.surface,
                  borderRadius: 12,
                  paddingVertical: 11,
                  paddingHorizontal: 12,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ans ? C.success : cur ? C.primary : C.surfaceAlt,
                  }}
                >
                  {ans ? (
                    <Icon name="check" size={14} color="#fff" sw={2.4} />
                  ) : (
                    <Text
                      style={{ fontFamily: F.mono700, fontSize: 13, color: cur ? '#fff' : C.muted }}
                    >
                      {i + 1}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: F.sans600, fontSize: 13, color: C.ink }}
                  >
                    {q.id} · {q.topics[0]}
                  </Text>
                  <Text
                    style={{
                      fontFamily: F.sans400,
                      fontSize: 11,
                      color: ans ? C.success : C.mutedSoft,
                      marginTop: 1,
                    }}
                  >
                    {ans ? 'Answered · take selected' : 'Not answered'}
                    {cur ? ' · current' : ''}
                  </Text>
                </View>
                {cur ? null : <Icon name="chevR" size={15} color={C.mutedSoft} />}
              </Touchable>
            );
          })}
        </View>
        <Btn
          label="Finish & submit"
          variant="primary"
          size="md"
          leftIcon="arrowR"
          onPress={onSubmit}
          style={{ marginTop: 14 }}
        />
      </View>
    </View>
  );
};
