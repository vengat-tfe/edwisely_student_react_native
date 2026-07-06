// Host for the whole Assignment flow — a single-screen state machine (mirrors the
// prototype's S.screen) rendering the active view + any open sheet. State (status,
// answers, files, current question) lives here in a reducer.
import { useEffect, useReducer } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SystemBars } from 'react-native-edge-to-edge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ConfirmSubmitSheet,
  DetailView,
  ExitView,
  FinishSheet,
  InstructionsView,
  PaletteSheet,
  ResultsView,
  WorkView,
} from '../components';
import { ASSIGNMENT } from '../data/assignment';
import { initialState, makeReducer } from '../state';
import { T } from '../theme';

const A = ASSIGNMENT;

export const AssignmentScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [s, dispatch] = useReducer(makeReducer(A.qCount), A, initialState);
  const onHome = (): void => navigation.goBack();

  // Status-bar ICON style per active view. The bar is transparent (edge-to-edge), so
  // each view paints its own status-bar area: WorkView is a white surface (needs dark
  // icons); every other view is a plum hero (light icons). Internal view switches don't
  // trigger RootNavigator's route-level sync, so we assert it here.
  useEffect(() => {
    SystemBars.setStyle({ statusBar: s.view === 'work' ? 'dark' : 'light' });
  }, [s.view]);

  // Android hardware back: close an open sheet, else step back through the flow,
  // else leave the module. (No-op on iOS — no hardware back.)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (s.confirm) {
        dispatch({ type: 'confirm', open: false });
        return true;
      }
      if (s.finish) {
        dispatch({ type: 'finish', open: false });
        return true;
      }
      if (s.palette) {
        dispatch({ type: 'palette', open: false });
        return true;
      }
      if (s.view === 'detail') {
        dispatch({ type: 'view', view: 'results' });
        return true;
      }
      if (s.view === 'results') {
        dispatch({ type: 'view', view: 'exit' });
        return true;
      }
      if (s.view === 'work' || s.view === 'exit') {
        dispatch({ type: 'view', view: 'instructions' });
        return true;
      }
      return false; // instructions → let navigation leave the module
    });
    return () => sub.remove();
  }, [s.view, s.palette, s.finish, s.confirm]);

  return (
    <View style={styles.root}>
      {s.view === 'instructions' ? (
        <InstructionsView A={A} s={s} dispatch={dispatch} insets={insets} onHome={onHome} />
      ) : null}
      {s.view === 'work' ? <WorkView A={A} s={s} dispatch={dispatch} insets={insets} /> : null}
      {s.view === 'exit' ? <ExitView A={A} s={s} dispatch={dispatch} insets={insets} /> : null}
      {s.view === 'results' ? (
        <ResultsView A={A} s={s} dispatch={dispatch} insets={insets} />
      ) : null}
      {s.view === 'detail' ? <DetailView A={A} s={s} dispatch={dispatch} insets={insets} /> : null}

      {s.palette ? <PaletteSheet A={A} s={s} dispatch={dispatch} insets={insets} /> : null}
      {s.finish ? <FinishSheet A={A} s={s} dispatch={dispatch} insets={insets} /> : null}
      {s.confirm ? <ConfirmSubmitSheet A={A} s={s} dispatch={dispatch} insets={insets} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
});
