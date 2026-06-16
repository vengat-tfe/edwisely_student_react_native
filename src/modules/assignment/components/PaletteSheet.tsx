// Question-palette sheet — transcribed from the prototype's PaletteSheet().
import { StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { answeredCount, type Action, type AsgState } from '../state';
import { FONTS, P, T, serifBold } from '../theme';
import type { Assignment } from '../types';
import { Icon, Sheet } from './atoms';

export const PaletteSheet = ({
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
  const close = (): void => dispatch({ type: 'palette', open: false });
  return (
    <Sheet onClose={close} insets={insets}>
      <Text style={styles.title}>All questions</Text>
      <Text style={styles.sub}>
        {answeredCount(s)} of {A.qCount} answered · tap to jump.
      </Text>
      <View style={styles.grid}>
        {A.questions.map((_, i) => {
          const done = (s.answers[i] ?? '').trim().length > 0 || (s.files[i] ?? 0) > 0;
          const cur = i === s.idx;
          return (
            <Touchable
              key={i}
              accessibilityLabel={`Question ${i + 1}`}
              onPress={() => {
                dispatch({ type: 'setIdx', idx: i });
                close();
              }}
              style={[styles.cell, cur ? styles.cellCur : done ? styles.cellDone : styles.cellTodo]}
            >
              <Text
                style={[styles.cellText, { color: cur ? P.primaryInk : done ? '#fff' : T.muted }]}
              >
                {i + 1}
              </Text>
            </Touchable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: P.primary }]} />
          <Text style={styles.legendText}>Answered</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.swatch,
              { backgroundColor: T.surface, borderWidth: 1.5, borderColor: P.primary },
            ]}
          />
          <Text style={styles.legendText}>Current</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.swatch,
              { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
            ]}
          />
          <Text style={styles.legendText}>Blank</Text>
        </View>
      </View>
      <Touchable
        accessibilityLabel="Finish"
        onPress={() => {
          dispatch({ type: 'palette', open: false });
          dispatch({ type: 'finish', open: true });
        }}
        style={[styles.btnPrimary, { marginTop: 15 }]}
      >
        <Text style={styles.btnPrimaryText}>Finish</Text>
        <Icon.arrowR size={14} color="#fff" />
      </Touchable>
      <Touchable
        accessibilityLabel="Close"
        onPress={close}
        style={[styles.btnGhost, { marginTop: 9 }]}
      >
        <Text style={styles.btnGhostText}>Close</Text>
      </Touchable>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink, ...serifBold(T.ink) },
  sub: { fontSize: 12, color: T.muted, marginTop: 4, marginBottom: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  cell: {
    width: '15%',
    flexGrow: 1,
    height: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cellCur: { borderWidth: 2, borderColor: P.primary, backgroundColor: P.primarySoft },
  cellDone: { backgroundColor: P.primary, borderColor: P.primary },
  cellTodo: { backgroundColor: T.surface, borderColor: T.line },
  cellText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 13, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 11, height: 11, borderRadius: 4 },
  legendText: { fontSize: 10.5, color: T.muted, fontFamily: FONTS.mono },
  btnPrimary: {
    height: 46,
    borderRadius: 12,
    backgroundColor: P.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  btnPrimaryText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
  btnGhost: {
    height: 46,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGhostText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
});
