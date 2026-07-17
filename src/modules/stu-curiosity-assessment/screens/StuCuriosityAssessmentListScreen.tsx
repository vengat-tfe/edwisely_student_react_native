// Inbox — the entry screen (prototype "Inbox"). Groups the fake inbox list into
// assigned / results-ready / completed, matching the prototype 1:1. Full-bleed
// custom chrome (not <Screen>) so the hero gradient can bleed under the status
// bar — same approach as src/modules/subjective/screens/SubjectiveListScreen.tsx.
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton, Touchable } from '@core/components';

import {
  Chip,
  Eyebrow,
  HeroBackground,
  HexIcon,
  StuCuriosityInboxSkeleton,
  cardStyle,
} from '../components';
import { useCuriosityInbox } from '../hooks/useStuCuriosityAssessment';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { CuriosityAssessmentSummary, StuCuriosityAssessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<
  StuCuriosityAssessmentStackParamList,
  'StuCuriosityAssessmentList'
>;

export const StuCuriosityAssessmentListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isRefetching, refetch } = useCuriosityInbox();

  const assigned = (data ?? []).filter((a) => a.status === 'assigned');
  const resultsReady = (data ?? []).filter((a) => a.status === 'resultsReady');
  const completed = (data ?? []).filter((a) => a.status === 'completed');

  // Coding Tests lives in its own sibling module (@modules/coding-assessment) —
  // reached as a root route, same pattern as dashboard's `openModule`, not a
  // cross-module code import.
  const openCodingTests = (): void => {
    (navigation.getParent() as { navigate: (name: string) => void } | undefined)?.navigate(
      'coding-assessment',
    );
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 26 }]}>
        <HeroBackground />
        <View style={styles.heroTopRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={styles.heroIcon}>
            <Icon.target size={20} color="#fff" />
          </View>
          <Text style={styles.heroLabel}>Assessments</Text>
        </View>
        {isLoading ? (
          <Skeleton
            width={190}
            height={24}
            radius={6}
            color="rgba(255,255,255,0.22)"
            highlight="rgba(255,255,255,0.5)"
            style={{ marginTop: 2 }}
          />
        ) : (
          <Text style={styles.heroHeadline}>
            {assigned.length > 0 ? (
              <>
                One new assessment <Text style={styles.heroHeadlineItalic}>arrived.</Text>
              </>
            ) : (
              "You're all caught up."
            )}
          </Text>
        )}
      </View>

      {isLoading ? (
        <StuCuriosityInboxSkeleton />
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={PRIMARY.solid}
              colors={[PRIMARY.solid]}
            />
          }
        >
          {assigned.length > 0 ? (
            <>
              <Eyebrow>Assigned to you</Eyebrow>
              {assigned.map((item) => (
                <AssignedCard
                  key={`${item.id}-assigned`}
                  item={item}
                  onPress={() => navigation.navigate('Intro', { assessmentId: item.id })}
                />
              ))}
            </>
          ) : null}

          {resultsReady.length > 0 ? (
            <>
              <Eyebrow style={{ marginTop: 4 }}>Results ready</Eyebrow>
              {resultsReady.map((item) => (
                <ResultsReadyRow
                  key={`${item.id}-results`}
                  item={item}
                  onPress={() => navigation.navigate('Results', { assessmentId: item.id })}
                />
              ))}
            </>
          ) : null}

          {completed.length > 0 ? (
            <>
              <Eyebrow style={{ marginTop: 4 }}>Earlier</Eyebrow>
              {completed.map((item) => (
                <CompletedRow key={item.id} item={item} />
              ))}
            </>
          ) : null}

          <Eyebrow style={{ marginTop: 4 }}>Other assessments</Eyebrow>
          <OtherAssessmentRow
            icon={<Icon.code size={18} color={PRIMARY.solid} />}
            title="Coding Tests"
            subtitle="Timed coding problems from your faculty"
            onPress={openCodingTests}
          />
        </ScrollView>
      )}
    </View>
  );
};

const OtherAssessmentRow = ({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
}): JSX.Element => (
  <Touchable onPress={onPress} style={cardStyle()} pressedStyle={{ opacity: 0.94 }}>
    <View style={styles.rowInner}>
      <View style={[styles.rowIcon, { backgroundColor: PRIMARY.soft }]}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowMeta}>{subtitle.toUpperCase()}</Text>
      </View>
      <Icon.chevronRight size={16} color={T.mutedSoft} />
    </View>
  </Touchable>
);

const AssignedCard = ({
  item,
  onPress,
}: {
  item: CuriosityAssessmentSummary;
  onPress: () => void;
}): JSX.Element => (
  <Touchable onPress={onPress} style={styles.assignedCard} pressedStyle={{ opacity: 0.94 }}>
    <View style={styles.assignedStripe} />
    <View style={{ padding: 15 }}>
      <View style={styles.assignedHeadRow}>
        <HexIcon size={46} colors={[PRIMARY.solid, PRIMARY.ink]}>
          <Icon.sparkles size={20} color="#fff" />
        </HexIcon>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.assignedChipsRow}>
            <Eyebrow color={PRIMARY.ink}>{item.kind}</Eyebrow>
            <Chip bg={ST.warningSoft} color={ST.warning} mono>
              New
            </Chip>
          </View>
          <Text style={styles.assignedTitle}>{item.title}</Text>
          <Text style={styles.assignedMeta}>
            {item.course} · {item.chapter}
          </Text>
        </View>
      </View>
      <View style={styles.assignedInfoRow}>
        <View style={styles.assignedInfoItem}>
          <Icon.book size={12} color={T.mutedSoft} />
          <Text style={styles.assignedInfoText}>{item.questionsTarget} QUESTIONS</Text>
        </View>
        <View style={styles.assignedInfoItem}>
          <Icon.clock size={12} color={T.mutedSoft} />
          <Text style={styles.assignedInfoText}>~{item.estMin} MIN</Text>
        </View>
        <View style={styles.assignedInfoItem}>
          <Icon.calendar size={12} color={ST.danger} />
          <Text style={[styles.assignedInfoText, { color: ST.danger }]}>
            DUE {item.due.toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={styles.assignedCta}>
        <Text style={styles.assignedCtaText}>View & start</Text>
        <Icon.arrowRight size={15} color="#fff" />
      </View>
    </View>
  </Touchable>
);

const ResultsReadyRow = ({
  item,
  onPress,
}: {
  item: CuriosityAssessmentSummary;
  onPress: () => void;
}): JSX.Element => (
  <Touchable onPress={onPress} style={cardStyle()} pressedStyle={{ opacity: 0.94 }}>
    <View style={styles.rowInner}>
      <View style={styles.rowIcon}>
        <Icon.check size={18} color={ST.success} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{item.title}</Text>
        <Text style={styles.rowMeta}>{item.chapter.toUpperCase()} · GRADED</Text>
      </View>
      <Chip bg={ST.successSoft} color={ST.success} mono>
        View results
      </Chip>
      <Icon.chevronRight size={16} color={T.mutedSoft} />
    </View>
  </Touchable>
);

const CompletedRow = ({ item }: { item: CuriosityAssessmentSummary }): JSX.Element => (
  <View style={[cardStyle(), { opacity: 0.7 }]}>
    <View style={styles.rowInner}>
      <View style={[styles.rowIcon, { backgroundColor: T.surfaceAlt }]}>
        <Icon.check size={17} color={T.mutedSoft} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{item.title}</Text>
        <Text style={styles.rowMeta}>
          {item.chapter.toUpperCase()} · COMPLETED · BEST {(item.best ?? 0).toFixed(2)}
        </Text>
      </View>
      <Chip bg={T.surfaceAlt} color={T.muted} mono>
        Done
      </Chip>
    </View>
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  hero: { overflow: 'hidden', paddingBottom: 24, paddingHorizontal: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: { fontFamily: FONTS.sansSemibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 },
  heroHeadline: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  heroHeadlineItalic: { fontFamily: FONTS.serifItalic, letterSpacing: 0.3 },
  assignedCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: `${PRIMARY.solid}33`,
    borderRadius: 16,
    overflow: 'hidden',
  },
  assignedStripe: { height: 5, backgroundColor: PRIMARY.solid },
  assignedHeadRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  assignedChipsRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  assignedTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    marginTop: 5,
    letterSpacing: -0.2,
  },
  assignedMeta: { fontSize: 12, color: T.muted, marginTop: 2 },
  assignedInfoRow: { flexDirection: 'row', gap: 14, marginTop: 13, flexWrap: 'wrap' },
  assignedInfoItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  assignedInfoText: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  assignedCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    height: 42,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
  },
  assignedCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: FONTS.serif, fontSize: 15.5, color: T.ink },
  rowMeta: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 2,
  },
});
