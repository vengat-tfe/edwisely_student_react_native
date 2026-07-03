// Assessments inbox — 1:1 with the prototype's Inbox. Dark plum→teal hero (with an
// added back button), "Assigned to you" cards (Objective + Adaptive), and a static
// "Results ready" section (two non-interactive tiles — no flow, per the brief).
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Chip, Eyebrow, GradientHeader, HexIcon, PrimaryButton } from '../components';
import { ADP, OBJ } from '../data/assessments';
import { Icon, type IconName } from '../Icons';
import type { Assessment, AssessKind, AssessmentsStackParamList } from '../types';
import { FONTS, inkOn, ORANGE, ST, T, TEAL, toneOf } from '../theme';

const STUDENT = { program: 'B.Tech · Computer Science', meta: 'Semester 5 · Section A' };

// ⚠️ DEV placeholder — the objective list API isn't in this handoff, so the Inbox is
// still fake. The REAL flow passes the actual questionnaire id here (from wherever
// assessments are listed — activity wall / dashboard). Swap this for a live test_id.
const DEV_OBJECTIVE_TEST_ID = 61294;

export const InboxScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();

  const assigned: { A: Assessment; badge: string; meta: string[]; icon: IconName }[] = [
    {
      A: OBJ,
      badge: 'New',
      meta: [`${OBJ.questions.length} QUESTIONS`, `${OBJ.durationMin} MIN`],
      icon: 'target',
    },
    { A: ADP, badge: 'New', meta: ['ADAPTIVE', `${ADP.durationMin} MIN`], icon: 'zap' },
  ];

  const open = (kind: AssessKind): void =>
    navigation.navigate(
      'AssessmentsIntro',
      kind === 'obj' ? { kind, testId: DEV_OBJECTIVE_TEST_ID } : { kind },
    );

  return (
    <View style={styles.screen}>
      <GradientHeader
        from={ORANGE.ink}
        mid={ORANGE.solid}
        to={TEAL.solid}
        style={{ paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 24 }}
      >
        <View style={styles.heroRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.heroBack}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={styles.heroBadge}>
            <Icon.target size={18} color="#fff" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroName}>Assessments</Text>
            <Text style={styles.heroMeta}>
              {STUDENT.program} · {STUDENT.meta}
            </Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>
          Two assessments <Text style={styles.heroTitleItalic}>to take.</Text>
        </Text>
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Eyebrow>Assigned to you</Eyebrow>
        {assigned.map(({ A, badge, meta, icon }) => {
          const tone = toneOf(A.kind);
          const Ic = Icon[icon];
          return (
            <Touchable
              key={A.kind}
              accessibilityLabel={A.title}
              onPress={() => open(A.kind)}
              style={[styles.assignCard, { borderColor: `${tone.solid}33` }]}
            >
              <View style={[styles.assignTopBar, { backgroundColor: tone.solid }]} />
              <View style={{ padding: 15 }}>
                <View style={styles.assignHead}>
                  <HexIcon size={46} from={tone.solid} to={tone.ink}>
                    <Ic size={20} color="#fff" />
                  </HexIcon>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.assignEyeRow}>
                      <Eyebrow color={tone.ink}>{A.kindLabel}</Eyebrow>
                      <Chip bg={ST.warningSoft} color={ST.warning} mono>
                        {badge}
                      </Chip>
                    </View>
                    <Text style={styles.assignTitle}>{A.title}</Text>
                    <Text style={styles.assignSub}>
                      {A.course} · {A.from}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaRow}>
                  {meta.map((mt) => (
                    <View key={mt} style={styles.metaItem}>
                      <Icon.docs size={12} color={T.mutedSoft} />
                      <Text style={styles.metaText}>{mt}</Text>
                    </View>
                  ))}
                  <View style={styles.metaItem}>
                    <Icon.clock size={12} color={ST.danger} />
                    <Text style={[styles.metaText, { color: ST.danger }]}>
                      {A.due.toUpperCase()}
                    </Text>
                  </View>
                </View>
                <PrimaryButton
                  label="View & start"
                  bg={tone.solid}
                  height={42}
                  fontSize={14}
                  full
                  trailing={<Icon.arrowRight size={15} color={inkOn(tone.solid)} />}
                  style={{ marginTop: 14 }}
                  onPress={() => open(A.kind)}
                />
              </View>
            </Touchable>
          );
        })}

        <Eyebrow style={{ marginTop: 4 }}>Results ready</Eyebrow>
        {[OBJ, ADP].map((A) => (
          <Touchable
            key={A.kind}
            accessibilityLabel={`${A.kindLabel} results`}
            onPress={() => {
              if (A.kind === 'obj')
                navigation.navigate('ObjectiveResults', { testId: DEV_OBJECTIVE_TEST_ID });
              else navigation.navigate('AdaptiveResults');
            }}
            style={[styles.resultTile, { borderColor: `${ST.success}40` }]}
          >
            <View style={styles.resultIcon}>
              <Icon.check size={18} color={ST.success} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.resultTitle} numberOfLines={1}>
                {A.title}
              </Text>
              <Text style={styles.resultSub}>{A.kindLabel.toUpperCase()} · GRADED</Text>
            </View>
            <Chip bg={ST.successSoft} color={ST.success} mono>
              View results
            </Chip>
            <Icon.chevronRight size={16} color={T.mutedSoft} />
          </Touchable>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 },
  heroBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroName: { fontFamily: FONTS.sansSemibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 },
  heroMeta: { fontSize: 10, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.75)' },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 27,
  },
  heroTitleItalic: { fontFamily: FONTS.serifItalic, color: '#fff' },
  body: { padding: 16, paddingBottom: 28, gap: 14 },
  assignCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  assignTopBar: { height: 5 },
  assignHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  assignEyeRow: { flexDirection: 'row', gap: 7, alignItems: 'center', flexWrap: 'wrap' },
  assignTitle: {
    fontFamily: FONTS.serif,
    fontSize: 17.5,
    color: T.ink,
    marginTop: 5,
    letterSpacing: -0.2,
    lineHeight: 21,
  },
  assignSub: { fontSize: 12, color: T.muted, marginTop: 2 },
  metaRow: { flexDirection: 'row', gap: 14, marginTop: 13, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  resultTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  resultIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultTitle: { fontFamily: FONTS.serif, fontSize: 15, color: T.ink },
  resultSub: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 2,
  },
});
