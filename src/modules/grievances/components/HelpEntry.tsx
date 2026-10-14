// The grievance entry point rendered ON the Help Center home — the prototype's `.grv-banner`
// and "My grievances" `.view-all` link. Renders nothing unless the backend has grievances
// switched on for the student's college (same gate as the web Help Center).
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { Touchable } from '@core/components';
import { BRAND_NAME } from '@core/config/brandStrings';

import { useGrievanceConfig, useGrievances } from '../hooks/useGrievances';
import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import { isOpen } from '../utils';
import { B, Pill } from './atoms';

type RootNav = { navigate: (name: string, params?: object) => void };

export const GrievanceHelpEntry = (): JSX.Element | null => {
  const navigation = useNavigation();
  const config = useGrievanceConfig();
  const enabled = config?.enabled === true;
  const list = useGrievances(enabled);

  if (!enabled) return null;

  // Help is a root screen; the grievances navigator is its sibling — go through the parent.
  const go = (screen: 'GrievanceForm' | 'GrievanceList'): void =>
    (navigation.getParent() as RootNav | undefined)?.navigate('grievances', { screen });

  const all = list.data ?? [];
  const open = all.filter(isOpen).length;
  const needsYou = all.filter((g) => g.status === 'resolved' || g.status === 'info').length;

  return (
    <View style={{ gap: 14 }}>
      <Touchable
        accessibilityLabel="Have a concern about your college? Raise a grievance"
        onPress={() => go('GrievanceForm')}
        style={styles.banner}
      >
        <View style={styles.bar} />
        <View style={styles.ico}>
          <Icon.scale size={19} color={C.accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.t}>Have a concern about your college?</Text>
          <View style={{ marginTop: 5 }}>
            <Pill tone="accent" label="Goes to your college" icon="building" />
          </View>
          <Text style={styles.s}>
            Academics, exams, faculty, hostel, facilities, fees, ragging or harassment. Your
            counsellor, HOD or Principal acts on it — not {BRAND_NAME} support.
          </Text>
          {open ? (
            <Text style={styles.n}>
              <B>{open}</B> open
              {needsYou ? (
                <Text>
                  {' · '}
                  <Text style={styles.hot}>
                    {needsYou} need{needsYou === 1 ? 's' : ''} your response
                  </Text>
                </Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        <View style={{ alignSelf: 'center' }}>
          <Icon.chevR size={16} color={T.mutedSoft} />
        </View>
      </Touchable>

      {all.length ? (
        <Touchable
          accessibilityLabel="My grievances"
          onPress={() => go('GrievanceList')}
          pressedStyle={{ backgroundColor: T.surfaceAlt }}
          style={styles.viewAll}
        >
          <Text style={styles.viewAllText}>My grievances</Text>
          <Icon.chevR size={14} color={C.accentInk} />
        </Touchable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // .grv-banner
  banner: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 14,
    paddingRight: 14,
    paddingBottom: 14,
    paddingLeft: 18,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    backgroundColor: T.surface,
    overflow: 'hidden',
  },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: C.accent },
  ico: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  t: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink },
  s: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19, marginTop: 3 },
  n: { fontFamily: FONTS.sans, fontSize: 12, color: T.ink, marginTop: 7 },
  hot: { fontFamily: FONTS.sansBold, color: C.primaryInk },

  // .view-all
  viewAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
  },
  viewAllText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: C.accentInk },
});
