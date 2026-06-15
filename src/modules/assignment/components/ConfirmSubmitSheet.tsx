// Confirm-submit sheet — transcribed from the prototype's ConfirmSubmit().
import { StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { answeredCount, type Action, type AsgState } from '../state';
import { FONTS, ST, T, serifBold } from '../theme';
import type { Assignment } from '../types';
import { Icon, Sheet } from './atoms';

export const ConfirmSubmitSheet = ({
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
  const ans = answeredCount(s);
  const blank = A.qCount - ans;
  const close = (): void => dispatch({ type: 'confirm', open: false });
  return (
    <Sheet onClose={close} insets={insets}>
      <View style={styles.iconBox}>
        <Icon.lock size={20} color={ST.warning} />
      </View>
      <Text style={styles.title}>Submit as final?</Text>
      <Text style={styles.body}>
        {ans} of {A.qCount} answered.
        {blank > 0 ? <Text style={{ color: ST.warning }}> {blank} still blank.</Text> : null} This
        is <Text style={styles.bodyStrong}>final</Text> — once submitted you can’t edit, even though
        the window is still open. If you’re not sure, choose Save & close instead.
      </Text>
      <View style={styles.row}>
        <Touchable accessibilityLabel="Go back" onPress={close} style={styles.btnGhost}>
          <Text style={styles.btnGhostText}>Go back</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Submit final"
          onPress={() => dispatch({ type: 'submit' })}
          style={styles.btnSubmit}
        >
          <Icon.lock size={14} color="#fff" />
          <Text style={styles.btnSubmitText}>Submit final</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 18, fontFamily: FONTS.serif, color: T.ink, ...serifBold(T.ink) },
  body: { fontSize: 12.5, color: T.muted, marginTop: 5, lineHeight: 20 },
  bodyStrong: { fontFamily: FONTS.sansBold, color: T.ink },
  row: { flexDirection: 'row', gap: 9, marginTop: 16 },
  btnGhost: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGhostText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  btnSubmit: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: ST.warning,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  btnSubmitText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
