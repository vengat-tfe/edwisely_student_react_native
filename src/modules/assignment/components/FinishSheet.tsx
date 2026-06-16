// Finish sheet (Save & close vs Submit) — transcribed from the prototype's FinishSheet().
import { StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { answeredCount, type Action, type AsgState } from '../state';
import { FONTS, P, ST, T, serifBold } from '../theme';
import type { Assignment } from '../types';
import { Icon, RichText, Sheet } from './atoms';

export const FinishSheet = ({
  A,
  s,
  dispatch,
  insets,
}: {
  A: Assignment;
  s: AsgState;
  dispatch: (a: Action) => void;
  insets: EdgeInsets;
}): JSX.Element => {
  const close = (): void => dispatch({ type: 'finish', open: false });
  return (
    <Sheet onClose={close} insets={insets}>
      <Text style={styles.title}>Finish for now?</Text>
      <Text style={styles.sub}>
        {answeredCount(s)} of {A.qCount} answered. Choose how you’d like to leave it.
      </Text>

      <Touchable
        accessibilityLabel="Save and close"
        onPress={() => dispatch({ type: 'saveClose' })}
        style={[styles.choice, styles.choiceSave]}
      >
        <View style={[styles.ci, { backgroundColor: '#fff' }]}>
          <Icon.save size={19} color={P.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.choiceTitle, { color: P.primaryInk }]}>Save & close</Text>
          <RichText
            text={`Keeps everything editable. Come back and keep working until <b>${A.dueDay} · ${A.dueTime}</b>. Recommended.`}
            style={[styles.choiceDesc, { color: P.primaryInk, opacity: 0.85 }]}
          />
        </View>
      </Touchable>

      <Touchable
        accessibilityLabel="Submit final"
        onPress={() => {
          dispatch({ type: 'finish', open: false });
          dispatch({ type: 'confirm', open: true });
        }}
        style={[styles.choice, styles.choiceSubmit]}
      >
        <View style={[styles.ci, { backgroundColor: T.surfaceAlt }]}>
          <Icon.lock size={18} color={ST.warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.choiceTitle, { color: T.ink }]}>
            Submit <Text style={styles.finalTag}>· FINAL</Text>
          </Text>
          <Text style={[styles.choiceDesc, { color: T.muted }]}>
            Locks your answers for grading. You won’t be able to edit after this.
          </Text>
        </View>
      </Touchable>

      <Touchable accessibilityLabel="Keep editing" onPress={close} style={styles.keep}>
        <Text style={styles.keepText}>Keep editing</Text>
      </Touchable>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 18, fontFamily: FONTS.serif, color: T.ink, ...serifBold(T.ink) },
  sub: { fontSize: 12.5, color: T.muted, marginTop: 5, marginBottom: 14, lineHeight: 19 },
  choice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginBottom: 10,
  },
  choiceSave: { backgroundColor: P.primarySoft, borderWidth: 1.5, borderColor: P.primary },
  choiceSubmit: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
  ci: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  choiceTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold },
  finalTag: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.warning },
  choiceDesc: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  keep: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  keepText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.muted },
});
