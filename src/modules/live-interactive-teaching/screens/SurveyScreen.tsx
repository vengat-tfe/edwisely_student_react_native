// Live survey — student runner, Firestore-driven via useLiveAssessment (faculty-paced, same
// plumbing as the assessment). Anonymous poll: options are selectable with NO correctness /
// reveal, and there's no graded result — completion shows a "thanks" screen. Option-less kinds
// (word-cloud / short-text) fall back to a free-text input. Back exits the module.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Touchable } from '@core/components';

import {
  LeaveLiveSheet,
  LiveProgressBar,
  mmss,
  PageHeader,
  PrimaryButton,
  PulseDot,
  ScreenWash,
} from '../components';
import { useLiveAssessment } from '../hooks/useLiveAssessment';
import { Icon } from '../Icons';
import { ImageViewer, isRichContent, RichText } from '../RichContent';
import type { LiveOption } from '../services/liveTypes';
import { FONTS, ORANGE, ST, T } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Rt = RouteProp<LiveInteractiveTeachingStackParamList, 'SurveyLive'>;

const letter = (i: number): string => String.fromCharCode(65 + i);

/* ── One poll option (HTML/plain + optional image). Selection only, EXCEPT when the faculty
   reveals answers (auto_result 1) — then it also shows correct (green) / your wrong pick (red). ── */
const OptionRow = ({
  opt,
  index,
  selected,
  reveal = false,
  disabled,
  onPress,
  onImage,
}: {
  opt: LiveOption;
  index: number;
  selected: boolean;
  reveal?: boolean;
  disabled: boolean;
  onPress: () => void;
  onImage: (uri: string) => void;
}): JSX.Element => {
  const isCorrect = reveal && opt.is_answer === 1;
  const isWrongPick = reveal && selected && opt.is_answer !== 1;
  const border = isCorrect
    ? ST.success
    : isWrongPick
      ? ST.danger
      : selected
        ? ORANGE.solid
        : T.line;
  const bg = isCorrect
    ? ST.successSoft
    : isWrongPick
      ? `${ST.danger}14`
      : selected
        ? ORANGE.soft
        : T.surface;
  const name = opt.name ?? '';
  return (
    <Touchable
      accessibilityLabel={`Option ${letter(index)}`}
      disabled={disabled}
      onPress={onPress}
      style={[styles.optRow, { borderColor: border, backgroundColor: bg }]}
    >
      <View
        style={[
          styles.optLetter,
          { backgroundColor: selected || isCorrect ? ORANGE.solid : T.surfaceAlt },
        ]}
      >
        <Text
          style={{
            color: selected || isCorrect ? '#fff' : T.muted,
            fontFamily: FONTS.monoBold,
            fontSize: 12,
          }}
        >
          {letter(index)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        {isRichContent(name) ? (
          <RichText value={name} fontSize={13.5} />
        ) : (
          <Text style={styles.optText}>{name}</Text>
        )}
        {opt.option_image ? (
          <Touchable
            accessibilityLabel="View option image"
            onPress={() => onImage(opt.option_image!)}
          >
            <Text style={styles.imgLink}>View image</Text>
          </Touchable>
        ) : null}
      </View>
    </Touchable>
  );
};

/* ── After submit — "response recorded" placeholder (1:1 with the prototype's locked survey
   state). The prototype's live class-results bars are shown only when the faculty reveals results
   AND the poll aggregates are available; those aren't wired yet, so we always show the
   results-hidden variant (the honest state — the answer is counted, results shared by faculty). ── */
const SurveyWaiting = ({ remainingSec }: { remainingSec: number | null }): JSX.Element => (
  <View style={{ marginTop: 16 }}>
    <View style={styles.lockedChip}>
      <Icon.check size={14} color={ST.success} />
      <Text style={styles.lockedChipText}>Answer locked in</Text>
    </View>
    <View style={styles.waitCard}>
      <View style={styles.waitCardIcon}>
        <Icon.shield size={18} color={T.mutedSoft} />
      </View>
      <Text style={styles.waitCardHead}>Your response is in</Text>
      <Text style={styles.waitCardSub}>
        Your faculty will share the class results. Your answer was counted.
      </Text>
    </View>
    <View style={styles.waitFooter}>
      <PulseDot size={7} color={ORANGE.solid} />
      <Text style={styles.waitFooterText}>
        {remainingSec != null && remainingSec > 0
          ? `Next question in ${mmss(remainingSec)} · your faculty sets the pace`
          : 'Waiting for your faculty'}
      </Text>
    </View>
  </View>
);

/* ── Reveal (auto_result 1): the faculty published the answer → show correct/wrong. Same shape as
   the assessment reveal, adapted to the poll screen's tone. Only used for option questions. ── */
const PollReveal = ({
  options,
  selectedId,
  presentationNotes,
  onImage,
}: {
  options: LiveOption[];
  selectedId: number | null;
  presentationNotes?: string;
  onImage: (uri: string) => void;
}): JSX.Element => {
  const answered = selectedId != null;
  const answeredCorrect = answered && options.find((o) => o.id === selectedId)?.is_answer === 1;
  const tone = !answered ? T.mutedSoft : answeredCorrect ? ST.success : ST.danger;
  const label = !answered
    ? 'Time’s up — no answer submitted'
    : answeredCorrect
      ? 'Correct'
      : 'Not quite';
  return (
    <View style={{ marginTop: 14 }}>
      <View
        style={[styles.revealChip, { backgroundColor: !answered ? T.surfaceAlt : `${tone}14` }]}
      >
        {answeredCorrect ? (
          <Icon.check size={15} color={ST.success} />
        ) : answered ? (
          <Icon.x size={14} color={ST.danger} />
        ) : (
          <Icon.clock size={14} color={T.mutedSoft} />
        )}
        <Text style={[styles.revealChipText, { color: tone }]}>{label}</Text>
      </View>
      <View style={{ gap: 8 }}>
        {options.map((opt, i) => (
          <OptionRow
            key={opt.id ?? i}
            opt={opt}
            index={i}
            selected={selectedId === opt.id}
            reveal
            disabled
            onPress={() => undefined}
            onImage={onImage}
          />
        ))}
      </View>
      {presentationNotes ? (
        <View style={styles.whyCard}>
          <Text style={styles.whyText}>
            <Text style={styles.whyLabel}>Why: </Text>
            {presentationNotes.replace(/<[^>]+>/g, '')}
          </Text>
        </View>
      ) : null}
      <View style={styles.waitFooter}>
        <PulseDot size={7} color={ORANGE.solid} />
        <Text style={styles.waitFooterText}>Waiting for your faculty</Text>
      </View>
    </View>
  );
};

export const SurveyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const tone = ORANGE;

  const live = useLiveAssessment({
    testId: params.testId,
    code: params.code,
    studentId: params.studentId,
    revealCorrect: params.revealCorrect,
    student: params.student,
  });

  const [viewer, setViewer] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [confirmExit, setConfirmExit] = useState(false);
  const bgCountRef = useRef(0);

  const goHome = useCallback((): void => {
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);

  // Back (top button OR system): once the poll is over just leave; while it's live, confirm first.
  const requestExit = useCallback((): void => {
    if (live.completed) {
      goHome();
      return;
    }
    setConfirmExit(true);
  }, [live.completed, goHome]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (confirmExit) {
        setConfirmExit(false);
        return true;
      }
      requestExit();
      return true;
    });
    return () => sub.remove();
  }, [confirmExit, requestExit]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'background' && s !== 'inactive') return;
      if (live.currentIndex <= 0 || live.completed) return;
      bgCountRef.current += 1;
      if (bgCountRef.current >= 2) void live.end(true, true).then(goHome);
    });
    return () => sub.remove();
  }, [live, goHome]);

  const q = live.question;
  const hasOptions = live.options.length > 0;
  // Option-less kinds (word-cloud / short-text): free-text answer.
  // TODO: persist the free text once the survey's Firestore text field is confirmed — for now
  // submit records participation (same as the assessment's empty answer).
  const canSubmit = live.isSubmitted
    ? false
    : hasOptions
      ? live.selectedId != null
      : text.trim().length > 0;

  // ── Completed → "thanks" (anonymous poll, no graded result) ──
  if (live.completed) {
    return (
      <View style={styles.flex}>
        <ScreenWash soft={tone.soft} />
        <PageHeader title="Survey ended" subtitle={params.title} onBack={goHome} tone={tone} />
        <View style={styles.center}>
          <View style={styles.doneIcon}>
            <Icon.check size={26} color="#fff" />
          </View>
          <Text style={styles.doneTitle}>All done — thank you!</Text>
          <Text style={styles.doneDesc}>Your responses have been recorded.</Text>
        </View>
        <View style={styles.footer}>
          <PrimaryButton label="Back to home" tone={tone} onPress={goHome} height={46} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader title={params.title} subtitle="Live poll" onBack={requestExit} tone={tone} />

      {live.phase === 'getready' ? (
        /* Get-ready lead-in before the question starts (faculty publishes ques_published_time ~10s
           ahead). Big countdown = ques_published_time − now; flips to the live question at 0. */
        <View style={styles.getReadyBox}>
          <Text style={[styles.getReadyNum, { color: tone.solid }]}>{live.getReadyLeft ?? ''}</Text>
          <Text style={styles.getReadyTitle}>Question {live.currentIndex} starts in…</Text>
          <Text style={styles.getReadyHint}>Get ready</Text>
        </View>
      ) : live.phase === 'waiting' || !q ? (
        <View style={styles.center}>
          <PulseDot size={8} color={tone.solid} />
          <Text style={styles.waitText}>Please wait for your faculty to start…</Text>
        </View>
      ) : (
        <>
          <LiveProgressBar
            qIdx={live.currentIndex - 1}
            total={live.total}
            timeLeft={live.remainingSec ?? 0}
            tone={tone}
          />
          <KeyboardAwareScrollView
            bottomOffset={24}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.qBody}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.qNum}>Question {live.currentIndex}</Text>
            {isRichContent(q.name ?? '') ? (
              <RichText value={q.name ?? ''} fontSize={16} />
            ) : (
              <Text style={styles.qText}>{q.name}</Text>
            )}
            {q.question_image ? (
              <Touchable
                accessibilityLabel="View question image"
                onPress={() => setViewer(q.question_image!)}
              >
                <Text style={styles.imgLink}>View question image</Text>
              </Touchable>
            ) : null}

            {live.isReveal && hasOptions ? (
              /* Faculty published the answer (auto_result 1) — show correct/wrong. */
              <PollReveal
                options={live.options}
                selectedId={live.selectedId}
                presentationNotes={q.presentation_notes}
                onImage={setViewer}
              />
            ) : live.isSubmitted ? (
              /* Answered — options/input are replaced by the locked placeholder. */
              <SurveyWaiting remainingSec={live.remainingSec} />
            ) : hasOptions ? (
              <View style={{ gap: 8, marginTop: 14 }}>
                {live.options.map((opt, i) => (
                  <OptionRow
                    key={opt.id ?? i}
                    opt={opt}
                    index={i}
                    selected={live.selectedId === opt.id}
                    disabled={live.phase === 'timeout'}
                    onPress={() => opt.id != null && live.select(opt.id)}
                    onImage={setViewer}
                  />
                ))}
              </View>
            ) : (
              <TextInput
                value={text}
                onChangeText={setText}
                editable={live.phase !== 'timeout'}
                placeholder="Type your response…"
                placeholderTextColor={T.mutedSoft}
                multiline
                style={styles.textInput}
              />
            )}

            {live.phase === 'timeout' && !live.isSubmitted ? (
              <Text style={styles.timeout}>Time&apos;s up — waiting for the next question.</Text>
            ) : null}
          </KeyboardAwareScrollView>

          {!live.isSubmitted && !live.isReveal && live.phase !== 'timeout' ? (
            <View style={styles.footer}>
              <PrimaryButton
                label="Submit"
                tone={tone}
                disabled={!canSubmit}
                onPress={live.submit}
                height={46}
              />
            </View>
          ) : null}
        </>
      )}

      {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}

      <LeaveLiveSheet
        visible={confirmExit}
        title="Leave the live poll?"
        message="The poll is still live. If you leave now, you won't be able to respond to the remaining questions."
        leaveLabel="Leave poll"
        onLeave={goHome}
        onStay={() => setConfirmExit(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: T.bg },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  waitText: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.muted, textAlign: 'center' },
  // get-ready interstitial ("Question N starts in… / <count> / Get ready")
  getReadyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  getReadyNum: { fontFamily: FONTS.serif, fontSize: 72, lineHeight: 78 },
  getReadyTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 22,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 10,
    textAlign: 'center',
  },
  getReadyHint: { fontFamily: FONTS.mono, fontSize: 14, color: T.muted, marginTop: 8 },
  qBody: { padding: 18, paddingBottom: 30 },
  qNum: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  qText: { fontFamily: FONTS.sans, fontSize: 16, color: T.ink, lineHeight: 24 },
  imgLink: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: ORANGE.solid, marginTop: 6 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.ink, lineHeight: 20 },
  textInput: {
    marginTop: 14,
    minHeight: 96,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    textAlignVertical: 'top',
    backgroundColor: T.surface,
  },
  timeout: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 13,
    color: ORANGE.ink,
    marginTop: 16,
    textAlign: 'center',
  },
  // answered-waiting placeholder
  lockedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    backgroundColor: ST.successSoft,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginBottom: 16,
  },
  lockedChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: ST.success },
  waitCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  waitCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  waitCardHead: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 13.5,
    color: T.ink,
    textAlign: 'center',
  },
  waitCardSub: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: T.muted,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 4,
  },
  waitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  waitFooterText: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft, textAlign: 'center' },
  // reveal (auto_result 1) — correct/wrong chip + "Why" note
  revealChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    marginBottom: 14,
    marginTop: 14,
  },
  revealChipText: { fontFamily: FONTS.sansBold, fontSize: 13 },
  whyCard: {
    backgroundColor: ORANGE.soft,
    borderWidth: 1,
    borderColor: `${ORANGE.solid}33`,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  whyText: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 19 },
  whyLabel: { fontFamily: FONTS.sansSemibold, color: ORANGE.ink },
  footer: { paddingHorizontal: 18, paddingBottom: 18, paddingTop: 6 },
  doneIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: ORANGE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: { fontFamily: FONTS.serif, fontSize: 24, color: T.ink, marginTop: 6 },
  doneDesc: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, textAlign: 'center' },
});
