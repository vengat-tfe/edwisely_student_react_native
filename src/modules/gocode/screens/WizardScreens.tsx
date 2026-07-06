// AI Adaptive-Track Wizard — MOCK (no generate-track endpoint). Presented as a
// transparent-modal group; selections are carried in the slice. "Start track"
// returns to Home (no real generated track id exists). 4 steps total (Goal=1,
// Topics=3, Review=4) to mirror the prototype's stepper (Generating is an overlay).
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { AiPill, Bar, Diff, Eyebrow, PrimaryButton, Stepper, cardStyle } from '../components';
import { Icon } from '../Icons';
import { WIZARD_GOALS, WIZARD_TOPICS } from '../services/fakeData';
import { useWizardGoals, useWizardTopics } from '../hooks/useGoCode';
import { resetWizard, selectGoCodeState, setWizardGoal, toggleWizardTopic } from '../store/slice';
import { FONTS, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
const TOTAL = 4;

const Shell = ({
  step,
  question,
  children,
  footer,
  onClose,
  maxHeightPct = 88,
}: {
  step: number;
  question: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  maxHeightPct?: number;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.overlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      <View
        style={[styles.panel, { maxHeight: `${maxHeightPct}%`, paddingBottom: insets.bottom + 12 }]}
      >
        <View style={styles.handle} />
        <View style={styles.headRow}>
          <View style={styles.headLeft}>
            <AiPill />
            <Text style={styles.stepText}>
              STEP {step} OF {TOTAL}
            </Text>
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>
        <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>
          <Stepper step={step} total={TOTAL} />
        </View>
        <Text style={styles.question}>{question}</Text>
        {children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </View>
  );
};

export const WizardGoalScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const goal = useAppSelector(selectGoCodeState).wizard.goal;
  const goals = useWizardGoals();
  const list = goals.data ?? WIZARD_GOALS;
  const close = (): void => {
    dispatch(resetWizard());
    navigation.popToTop();
  };
  return (
    <Shell
      step={1}
      question="What’s your goal?"
      onClose={close}
      footer={
        <>
          <View style={[styles.backBtn, styles.backDisabled]}>
            <Icon.chevronLeft size={14} color={T.mutedSoft} />
            <Text style={[styles.backText, { color: T.mutedSoft }]}>Back</Text>
          </View>
          <View style={{ flex: 1 }} />
          <PrimaryButton
            label="Continue"
            rightIcon="arrowRight"
            disabled={!goal}
            onPress={() => navigation.navigate('WizardTopics')}
            height={42}
          />
        </>
      }
    >
      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, gap: 9 }}
        showsVerticalScrollIndicator={false}
      >
        {goals.isLoading ? <Loader fullscreen={false} color={TONE.solid} /> : null}
        {list.map((g, i) => {
          const on = goal === g.id;
          return (
            <Touchable
              key={g.id}
              accessibilityLabel={g.label}
              onPress={() => dispatch(setWizardGoal(g.id))}
              style={[
                styles.opt,
                {
                  borderColor: on ? TONE.solid : T.line,
                  backgroundColor: on ? TONE.soft : T.surface,
                },
              ]}
            >
              <View
                style={[
                  styles.radio,
                  {
                    borderColor: on ? TONE.solid : T.mutedSoft,
                    backgroundColor: on ? TONE.solid : 'transparent',
                  },
                ]}
              >
                {on ? <View style={styles.radioDot} /> : null}
              </View>
              <Text style={styles.optText}>{g.label}</Text>
              <Text style={styles.optNum}>{i + 1}</Text>
            </Touchable>
          );
        })}
      </ScrollView>
    </Shell>
  );
};

export const WizardTopicsScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const topics = useAppSelector(selectGoCodeState).wizard.topics;
  const all = useWizardTopics();
  const list = all.data ?? WIZARD_TOPICS;
  const close = (): void => {
    dispatch(resetWizard());
    navigation.popToTop();
  };
  const selectedLabels = topics
    .map((id) => ({ id, label: WIZARD_TOPICS.find((t) => t.id === id)?.label ?? id }))
    .filter((x) => x.label);
  return (
    <Shell
      step={3}
      question="What topics do you want to cover?"
      onClose={close}
      footer={
        <>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Icon.chevronLeft size={14} color={T.muted} />
            <Text style={styles.backText}>Back</Text>
          </Touchable>
          <View style={{ flex: 1 }} />
          <PrimaryButton
            label="Continue"
            rightIcon="arrowRight"
            disabled={topics.length === 0}
            onPress={() => navigation.navigate('WizardGenerating')}
            height={42}
          />
        </>
      }
    >
      {selectedLabels.length ? (
        <View style={styles.chipRow}>
          {selectedLabels.map((s) => (
            <Touchable
              key={s.id}
              accessibilityLabel={`Remove ${s.label}`}
              onPress={() => dispatch(toggleWizardTopic(s.id))}
              style={styles.selChip}
            >
              <Text style={styles.selChipText}>{s.label}</Text>
              <Icon.x size={11} color={TONE.ink} />
            </Touchable>
          ))}
        </View>
      ) : null}
      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 4, gap: 9 }}
        showsVerticalScrollIndicator={false}
      >
        {list.map((tp, i) => {
          const on = topics.includes(tp.id);
          return (
            <Touchable
              key={tp.id}
              accessibilityLabel={tp.label}
              onPress={() => dispatch(toggleWizardTopic(tp.id))}
              style={[
                styles.opt,
                {
                  borderColor: on ? TONE.solid : T.line,
                  backgroundColor: on ? TONE.soft : T.surface,
                },
              ]}
            >
              <View
                style={[
                  styles.check,
                  {
                    borderColor: on ? TONE.solid : T.mutedSoft,
                    backgroundColor: on ? TONE.solid : 'transparent',
                  },
                ]}
              >
                {on ? <Icon.check size={11} color="#fff" strokeWidth={3} /> : null}
              </View>
              <Text style={styles.optText}>{tp.label}</Text>
              <Text style={styles.optNum}>{i + 1}</Text>
            </Touchable>
          );
        })}
      </ScrollView>
    </Shell>
  );
};

export const WizardGeneratingScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  useEffect(() => {
    const id = setTimeout(() => navigation.replace('WizardReview'), 2400);
    return () => clearTimeout(id);
  }, [navigation]);
  return (
    <View style={[styles.overlay, styles.genOverlay]}>
      <View style={styles.genCard}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[styles.genSparkle, { left: `${10 + i * 18}%`, top: `${(i % 3) * 22 + 6}%` }]}
          >
            <Icon.sparkles size={12} color={TONE.solid} />
          </View>
        ))}
        <View style={styles.genIcon}>
          <Icon.sparkles size={30} color="#fff" />
        </View>
        <Eyebrow color={TONE.ink} style={{ marginTop: 16, textAlign: 'center' }}>
          AI is building your track
        </Eyebrow>
        <Text style={styles.genTitle}>Tuning to your goals</Text>
        <View style={{ marginTop: 16, gap: 9 }}>
          <View style={styles.genRow}>
            <Icon.check size={14} color={TONE.solid} />
            <Text style={styles.genRowText}>Analysed your goals</Text>
          </View>
          <View style={styles.genRow}>
            <Icon.check size={14} color={TONE.solid} />
            <Text style={styles.genRowText}>Selecting optimal problems</Text>
          </View>
          <View style={styles.genRow}>
            <ActivityIndicator size="small" color={TONE.solid} />
            <Text style={styles.genRowText}>Customising difficulty curve…</Text>
          </View>
        </View>
        <Bar value={64} color={TONE.solid} style={{ marginTop: 18, width: '100%' }} />
      </View>
    </View>
  );
};

export const WizardReviewScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const wizard = useAppSelector(selectGoCodeState).wizard;
  const [showAllProblems, setShowAllProblems] = useState(false);
  const goalLabel = WIZARD_GOALS.find((g) => g.id === wizard.goal)?.label ?? 'Learn a New Language';
  const topicLabels = wizard.topics.map(
    (id) => WIZARD_TOPICS.find((t) => t.id === id)?.label ?? id,
  );
  const problems = [
    { n: 1, name: 'Linear Search', d: 'Easy' },
    { n: 2, name: 'Binary Search Basics', d: 'Easy' },
    { n: 3, name: 'Merge Sort', d: 'Medium' },
    { n: 4, name: 'Quick Sort', d: 'Medium' },
    { n: 5, name: 'Search in Rotated Array', d: 'Hard' },
    { n: 6, name: 'Kth Largest Element', d: 'Medium' },
    { n: 7, name: 'Find Peak Element', d: 'Medium' },
    { n: 8, name: 'Search a 2D Matrix', d: 'Medium' },
    { n: 9, name: 'Median of Two Sorted Arrays', d: 'Hard' },
    { n: 10, name: 'Sort Colors', d: 'Easy' },
  ];
  const visibleProblems = showAllProblems ? problems : problems.slice(0, 6);
  const finish = (): void => {
    dispatch(resetWizard());
    // Adaptive tracks aren't persisted yet (needs the Adaptive Track API, #A) — there
    // is no generated problem list to open, so explain and return home for now.
    showToast('Adaptive tracks are coming soon — browse a live track meanwhile.');
    navigation.popToTop();
  };
  return (
    <Shell
      step={4}
      maxHeightPct={94}
      question="Here’s your adaptive track"
      onClose={finish}
      footer={
        <>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Icon.chevronLeft size={14} color={T.muted} />
            <Text style={styles.backText}>Back</Text>
          </Touchable>
          <PrimaryButton
            label="Start track"
            leftIcon="sparkles"
            onPress={finish}
            height={44}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[cardStyle, styles.reviewCard]}>
          <View style={styles.reviewHead}>
            <Eyebrow color={TONE.ink}>Custom · Python · Adaptive</Eyebrow>
            <AiPill small />
          </View>
          <Text style={styles.reviewTitle}>{goalLabel}</Text>
          <Text style={styles.reviewSub}>10 problems · ~3 weeks · ramping difficulty</Text>
          <View style={styles.reviewGrid}>
            {[
              ['Language', 'Python 🐍'],
              ['Timeframe', '1 Month'],
              ['Topics', topicLabels.slice(0, 2).join(' · ') || 'Mixed'],
              ['Level', 'Intermediate'],
            ].map(([k, v]) => (
              <View key={k} style={{ width: '47%' }}>
                <Eyebrow>{k}</Eyebrow>
                <Text style={styles.reviewVal}>{v}</Text>
              </View>
            ))}
          </View>
        </View>
        <Eyebrow style={{ paddingTop: 2 }}>Generated problems</Eyebrow>
        <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
          {visibleProblems.map((p, i) => (
            <View
              key={p.n}
              style={[styles.probRow, i < visibleProblems.length - 1 ? styles.probDivider : null]}
            >
              <Text style={styles.probNum}>{String(p.n).padStart(2, '0')}</Text>
              <Text style={styles.probName}>{p.name}</Text>
              <Diff d={p.d} />
            </View>
          ))}
          {!showAllProblems && problems.length > visibleProblems.length ? (
            <Touchable
              accessibilityLabel="Show all problems"
              onPress={() => setShowAllProblems(true)}
              style={styles.probMoreDivider}
            >
              <Text style={styles.probMore}>+ {problems.length - visibleProblems.length} MORE</Text>
            </Touchable>
          ) : null}
        </View>
      </ScrollView>
    </Shell>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.45)', justifyContent: 'flex-end' },
  genOverlay: { justifyContent: 'center', alignItems: 'center' },
  panel: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 10,
    overflow: 'hidden',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 4,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stepText: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.5 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  question: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    color: T.ink,
    letterSpacing: -0.3,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 4,
  },
  bodyScroll: { flexShrink: 1, minHeight: 0 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 6,
  },
  selChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: T.line,
  },
  selChipText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: TONE.ink },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  check: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: { flex: 1, fontSize: 14.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  optNum: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
  },
  backDisabled: { opacity: 0.5 },
  backText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.muted },
  genCard: {
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 20,
    padding: 26,
    alignItems: 'center',
    width: '88%',
    maxWidth: 360,
    overflow: 'hidden',
  },
  genSparkle: { position: 'absolute', opacity: 0.3 },
  genIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genTitle: {
    fontFamily: FONTS.serif,
    fontSize: 22,
    color: T.ink,
    marginTop: 6,
    letterSpacing: -0.3,
  },
  genRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  genRowText: { fontSize: 13, color: T.muted },
  reviewCard: { backgroundColor: TONE.soft, borderColor: `${TONE.solid}33` },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reviewTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    marginTop: 8,
    letterSpacing: -0.3,
  },
  reviewSub: { fontSize: 12.5, color: T.muted, marginTop: 4 },
  reviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  reviewVal: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 },
  probRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  probDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  probNum: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, minWidth: 20 },
  probName: { flex: 1, fontFamily: FONTS.serif, fontSize: 14.5, color: T.ink },
  probMoreDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  probMore: {
    textAlign: 'center',
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: TONE.ink,
    paddingVertical: 12,
    letterSpacing: 0.5,
  },
});
