// Live Survey — 1:1 with the prototype's LiveSurveyPage, driven by the real session.
// Phases: code (join by code / QR → validateCode + device-clock guard) → lobby (you're in,
// until the faculty opens question 1) → live (get-ready lead-in, per-question clock from
// Firestore, submit, locked + live class results, time's up) → done (faculty ended the
// session). All real-time rules live in hooks/useLiveSurvey (the Live Interactive Teaching
// engine, ported) — this file only renders.
//
// Every <Text>/<TextInput> sets an explicit `fontFamily` — Android does not
// inherit a default family, so nothing is left unset (see theme.ts FONTS).
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useKeepScreenAwake } from '@core/hooks';
import { ensureOnline, hideLoader, showAlert, showConfirm, showLoader } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { ImageViewer, InlineImage, QrScanner, RichText } from '@modules/live-interactive-teaching';
import { useAppSelector } from '@store/hooks';

import {
  DEFAULT_MAX_WORDS,
  firstImageSrc,
  hasAnswer,
  needsRichRender,
  TEXT_MAX,
  WORD_MAX,
} from '../answers';
import {
  Blink,
  Chip,
  GradientBadge,
  IMAGE_MAX_HEIGHT,
  PageHeader,
  PhaseGradient,
  PrimaryButton,
  PulseRing,
  SurveyResult,
} from '../components';
import { useLiveSurvey, type JoinedSurvey } from '../hooks/useLiveSurvey';
import { Icon } from '../Icons';
import { SV_EMOJI, SV_LIKERT } from '../scales';
import { liveSurveyApi, sessionId, surveyErrorMessage } from '../services/liveSurveyApi';
import type { LiveSurveyStackParamList, SurveyAnswer, SurveyQuestion } from '../types';
import { FONTS, ORANGE, ST, T, TEAL, type Tone } from '../theme';

const tone: Tone = ORANGE;

const mmss = (t: number): string =>
  `${Math.floor(Math.max(0, t) / 60)}:${String(Math.max(0, t) % 60).padStart(2, '0')}`;

/** Join-time block copy. `offsetMs = server − device` (negative = device ahead); null = unknown. */
const clockSkewMessage = (offsetMs: number | null): string => {
  const tail =
    `so the live survey can't stay in sync. Please set the correct date & time on your device — ` +
    `turn on automatic date & time — then join again.`;
  if (offsetMs == null) return `Your device time doesn't match the correct time, ${tail}`;
  const sec = Math.round(Math.abs(offsetMs) / 1000);
  const unit = (n: number, u: string): string => `${n} ${u}${n === 1 ? '' : 's'}`;
  const amount =
    sec >= 86400
      ? unit(Math.round(sec / 86400), 'day')
      : sec >= 3600
        ? unit(Math.round(sec / 3600), 'hour')
        : sec >= 60
          ? unit(Math.round(sec / 60), 'minute')
          : unit(sec, 'second');
  const dir = offsetMs < 0 ? 'ahead of' : 'behind';
  return `Your device clock is about ${amount} ${dir} the correct time, ${tail}`;
};

/** A scanned QR carries `…/join?code=48219073`; typed input is the code itself. */
const parseCode = (raw: string): string => {
  const fromUrl = /[?&]code=([^&#\s]+)/.exec(raw);
  return decodeURIComponent(fromUrl?.[1] ?? raw).trim();
};

// ── Rich question / option bodies (ISS_001) — the SAME renderer Live Interactive Teaching uses:
// plain text stays a native <Text> in the survey's own style; HTML / tables / images render
// natively, code + LaTeX via its stable-source WebView. memo'd so the 4×/s timer re-render never
// re-parses (or reloads) a body. `onImage` must be a stable ref (a setState fn). ──
/** The expand badge is deliberately small so it does not cover the picture; the hit area is
 *  padded out to a comfortable tap target instead. */
const EXPAND_HIT_SLOP = 8;

const QuestionBody = memo(function QuestionBody({
  html,
  plain,
  image,
  onImage,
}: {
  html: string;
  plain: string;
  image?: string;
  onImage: (uri: string) => void;
}): JSX.Element {
  return (
    <View style={s.promptWrap}>
      {needsRichRender(html) ? (
        <RichText
          value={html}
          fontSize={17}
          onImagePress={onImage}
          maxImageHeight={IMAGE_MAX_HEIGHT}
        />
      ) : (
        <Text style={s.prompt}>{plain}</Text>
      )}
      {image ? <InlineImage uri={image} height={200} onPress={() => onImage(image)} /> : null}
    </View>
  );
});

const OptionBody = memo(function OptionBody({
  html,
  plain,
  image,
  on,
  onImage,
}: {
  html: string;
  plain: string;
  image?: string;
  on: boolean;
  onImage: (uri: string) => void;
}): JSX.Element {
  // A picture authored INTO the option body cannot be tapped (see below), so it needs its own
  // affordance. `image` is the separately-attached option picture and already has one.
  const htmlImage = needsRichRender(html) ? firstImageSrc(html) : null;
  return (
    <View style={s.optBody}>
      {needsRichRender(html) ? (
        // pointerless (default): the WebView/HTML ignores touches so the option row still selects.
        // That is deliberate — choosing the option has to stay the primary action, and a picture
        // covers most of the row. The badge below is the way in to the full-size view instead.
        <RichText value={html} fontSize={14.5} maxImageHeight={IMAGE_MAX_HEIGHT} />
      ) : (
        <Text style={[s.optText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}>
          {plain}
        </Text>
      )}
      {htmlImage ? (
        <Touchable
          style={s.optExpand}
          hitSlop={EXPAND_HIT_SLOP}
          accessibilityLabel="View the picture full screen"
          onPress={() => onImage(htmlImage)}
        >
          <Icon.expand size={14} color={T.ink} strokeWidth={1.8} />
        </Touchable>
      ) : null}
      {image ? <InlineImage uri={image} height={140} onPress={() => onImage(image)} /> : null}
    </View>
  );
});

// ── The per-question answer input (its own component so the controls stay local
// to the live body). Renders the right control for each of the nine kinds. ──
function QuestionInput({
  q,
  draft,
  setDraft,
  anonymous,
  onImage,
}: {
  q: SurveyQuestion;
  draft: SurveyAnswer;
  setDraft: (v: SurveyAnswer) => void;
  anonymous: boolean;
  onImage: (uri: string) => void;
}): JSX.Element | null {
  if (q.kind === 'mcq-single') {
    return (
      <View style={s.optCol}>
        {q.options.map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={o.id}
              onPress={() => setDraft(i)}
              accessibilityLabel={o.label}
              style={[
                s.opt,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[s.radioOuter, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[s.radioDot, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <OptionBody html={o.html} plain={o.label} image={o.image} on={on} onImage={onImage} />
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'mcq-multi') {
    const arr = Array.isArray(draft) ? draft : [];
    return (
      <View style={s.optCol}>
        {q.options.map((o, i) => {
          const on = arr.includes(i);
          return (
            <Touchable
              key={o.id}
              onPress={() => setDraft(on ? arr.filter((x) => x !== i) : [...arr, i])}
              accessibilityLabel={o.label}
              style={[
                s.opt,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View
                style={[
                  s.checkBox,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : 'transparent',
                  },
                ]}
              >
                {on ? <Icon.check size={13} color="#fff" /> : null}
              </View>
              <OptionBody html={o.html} plain={o.label} image={o.image} on={on} onImage={onImage} />
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'yes-no') {
    return (
      <View style={s.yesNoRow}>
        {['Yes', 'No'].map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={o}
              style={[
                s.yesNo,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <Text style={[s.yesNoText, { color: on ? tone.ink : T.ink }]}>{o}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'rating-5') {
    const val = typeof draft === 'number' ? draft : 0;
    return (
      <View>
        <View style={s.starsRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Touchable key={n} onPress={() => setDraft(n)} accessibilityLabel={`${n} stars`}>
              <Text style={[s.star, { color: val >= n ? tone.solid : T.line }]}>★</Text>
            </Touchable>
          ))}
        </View>
        <View style={s.ratingLabels}>
          <Text style={s.ratingLabel}>{q.labelMin ?? ''}</Text>
          <Text style={s.ratingLabel}>{q.labelMax ?? ''}</Text>
        </View>
      </View>
    );
  }

  if (q.kind === 'likert-5') {
    return (
      <View style={s.likertCol}>
        {SV_LIKERT.map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={o}
              style={[
                s.likert,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[s.radioOuterSm, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[s.radioDotSm, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <Text
                style={[s.likertText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
              >
                {o}
              </Text>
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'emoji') {
    return (
      <View style={s.emojiRow}>
        {SV_EMOJI.map((em, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={em.l}
              style={[
                s.emojiBtn,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              {/* RN <Text> has no CSS `filter: grayscale` — dim the unselected emoji with opacity. */}
              <Text style={[s.emojiGlyph, on ? null : s.emojiGlyphDim]}>{em.e}</Text>
              <Text style={[s.emojiLabel, { color: on ? tone.ink : T.muted }]}>{em.l}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'nps') {
    return (
      <View>
        <View style={s.npsRow}>
          {Array.from({ length: 11 }).map((_, n) => {
            const on = draft === n;
            return (
              <Touchable
                key={n}
                onPress={() => setDraft(n)}
                accessibilityLabel={String(n)}
                // Selected = the prototype's 135° tone.solid→tone.ink gradient; a
                // solid tone.solid reads the same at this button size.
                style={[
                  s.npsBtn,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : T.surface,
                  },
                ]}
              >
                <Text style={[s.npsNum, { color: on ? '#fff' : T.ink }]}>{n}</Text>
              </Touchable>
            );
          })}
        </View>
        <View style={s.npsEnds}>
          <Text style={s.npsEndText}>Not likely</Text>
          <Text style={s.npsEndText}>Very likely</Text>
        </View>
      </View>
    );
  }

  if (q.kind === 'word-cloud') {
    const val = typeof draft === 'string' ? draft : '';
    // However many words the author asked for — the faculty field accepts that many, so this one
    // has to as well. Extra words past the limit are dropped rather than blocking the keystroke,
    // which is what happens when you paste a sentence into the faculty field too.
    const maxWords = q.maxWords ?? DEFAULT_MAX_WORDS;
    const trimToWords = (t: string): string => {
      const parts = t.split(/\s+/);
      return parts.length <= maxWords ? t : parts.slice(0, maxWords).join(' ');
    };
    return (
      <View style={s.wordWrap}>
        {/* No autoFocus — the keyboard opens only when the student taps the field (ISS_005). */}
        <TextInput
          value={val}
          onChangeText={(t) => setDraft(trimToWords(t))}
          maxLength={WORD_MAX * maxWords}
          placeholder={maxWords === 1 ? 'One word…' : `Up to ${maxWords} words…`}
          placeholderTextColor={T.mutedSoft}
          style={[s.wordInput, { borderColor: val ? tone.solid : T.line }]}
        />
        <Text style={s.wordHint}>
          {maxWords === 1
            ? 'Just one word — it joins the class word cloud.'
            : `Up to ${maxWords} words — they join the class word cloud.`}
        </Text>
      </View>
    );
  }

  if (q.kind === 'short-text') {
    const val = typeof draft === 'string' ? draft : '';
    return (
      <View>
        <TextInput
          value={val}
          onChangeText={setDraft}
          multiline
          // The same ceiling the faculty field uses, and the one the answer is stored under.
          maxLength={TEXT_MAX}
          placeholder={q.placeholder ?? 'Your answer…'}
          placeholderTextColor={T.mutedSoft}
          style={[s.textArea, { borderColor: val ? tone.solid : T.line }]}
        />
        <View style={s.textFoot}>
          {anonymous ? (
            <View style={s.anonRow}>
              <Icon.shield size={12} color={T.mutedSoft} />
              <Text style={s.anonText}>Submitted anonymously.</Text>
            </View>
          ) : (
            <View />
          )}
          <Text style={s.textCount}>
            {val.length}/{TEXT_MAX}
          </Text>
        </View>
      </View>
    );
  }

  return null;
}

export function LiveSurveyScreen(): JSX.Element {
  const navigation = useNavigation<NativeStackNavigationProp<LiveSurveyStackParamList>>();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<LiveSurveyStackParamList, 'LiveSurveyHome'>>();
  const uid = useAppSelector(selectAuthProfile)?.user_id ?? 0;

  const [code, setCode] = useState('');
  // A rejected code (unknown, already completed, not enrolled…) is shown under the input.
  const [codeError, setCodeError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [session, setSession] = useState<JoinedSurvey | null>(null);
  const live = useLiveSurvey(session, uid);
  // Full-screen preview of a tapped question / option image. `setViewer` is a stable ref, so the
  // memo'd rich bodies aren't re-rendered by it. Closed whenever the question changes.
  const [viewer, setViewer] = useState<string | null>(null);
  const currentQid = live.current?.id;
  useEffect(() => {
    setViewer(null);
  }, [currentQid]);

  const join = async (raw: string): Promise<void> => {
    const value = parseCode(raw);
    if (!value || !ensureOnline()) return;
    setCodeError(null);
    if (!uid) {
      setCodeError("Couldn't join the session. Please try again.");
      return;
    }
    showLoader('Joining…');
    try {
      const d = await liveSurveyApi.validateCode(value);
      const sid = sessionId(d.survey_id, d.code);
      // Block entry when the device clock is too far off the server clock — a wrong system time
      // desyncs the live timer (same guard as Live Interactive Teaching).
      const clock = await liveSurveyApi.checkJoinClock(sid, uid);
      if (!clock.ok) {
        showAlert(clockSkewMessage(clock.skewMs), undefined, 'Device time is incorrect');
        return;
      }
      setSession({
        surveyId: d.survey_id,
        code: String(d.code),
        sid,
        name: d.name,
        faculty: d.faculty_name,
        anonymous: d.anonymous,
        reveal: d.reveal_results,
        studentName: d.student_name,
        rollNumber: d.student_rollnumber,
      });
    } catch (e) {
      setCodeError(surveyErrorMessage(e, "Couldn't join the session. Please try again."));
    } finally {
      hideLoader();
    }
  };

  // Opened with a session's code (QR deep link / a card carrying it) → join it once.
  const autoCode = route.params?.code;
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (!autoCode || autoJoinedRef.current) return;
    autoJoinedRef.current = true;
    setCode(parseCode(autoCode));
    void join(autoCode);
    // join is re-created each render but guarded by the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCode]);

  const phase = session ? live.phase : 'code';
  const inSession = session != null && phase !== 'done';

  // Keep the screen on for the whole joined session (a student can sit on one question for
  // a while without touching the screen).
  useKeepScreenAwake(inSession, 'live-survey');

  const leavingRef = useRef(false); // set when WE navigate away so beforeRemove lets it through
  const confirmingRef = useRef(false); // a leave confirm is already open

  // The faculty ended the session → the final results replace the live screen, so
  // Back from the results returns to wherever the student came from.
  useEffect(() => {
    if (!session || phase !== 'done') return;
    leavingRef.current = true;
    navigation.replace('LiveSurveyResult', {
      surveyId: session.surveyId,
      name: session.name,
      faculty: session.faculty,
      anonymous: live.anonymous,
      sid: session.sid,
      reveal: live.reveal,
    });
  }, [session, phase, navigation, live.anonymous, live.reveal]);

  const leave = useCallback((): void => {
    leavingRef.current = true;
    navigation.goBack();
  }, [navigation]);

  // While joined, confirm before leaving (the student misses questions meanwhile). Leaving never
  // ends the survey — they can rejoin with the code while it's running.
  const requestExit = useCallback((): void => {
    if (!inSession) {
      leave();
      return;
    }
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    showConfirm({
      title: 'Leave the live survey?',
      message:
        "The survey is still live. You can rejoin while it's running, but you'll miss any questions asked in the meantime.",
      confirmText: 'Leave',
      cancelText: 'Stay',
      destructive: true,
      onConfirm: () => {
        confirmingRef.current = false;
        leave();
      },
      onCancel: () => {
        confirmingRef.current = false;
      },
    });
  }, [inSession, leave]);

  // Intercept ALL back navigation (header back AND Android hardware back) while joined.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (leavingRef.current || !inSession) return;
      e.preventDefault();
      requestExit();
    });
    return unsub;
  }, [navigation, inSession, requestExit]);

  const onBack = requestExit;

  // ── Join by code / QR ──
  if (!session) {
    return (
      <View style={s.root}>
        <PhaseGradient from={tone.soft} stopAt={0.4} />
        <PageHeader
          title="Join a live survey"
          subtitle="Enter the code or scan the QR"
          onBack={onBack}
          topInset={insets.top}
        />
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.codeScroll}
        >
          <View style={s.codeInner}>
            <GradientBadge
              size={60}
              radius={16}
              from={tone.solid}
              to={tone.ink}
              style={s.codeBadge}
            >
              <Icon.chat size={26} color="#fff" />
            </GradientBadge>
            <Text style={s.joinTitle}>Join a live survey</Text>
            <Text style={s.joinBody}>
              When your faculty starts a live survey or poll, scan the QR on the class screen or
              type the code they show. You&apos;ll see the survey the moment you&apos;re in.
            </Text>
            <Touchable
              onPress={() => setScanning(true)}
              accessibilityLabel="Scan QR"
              style={s.qrCard}
            >
              <View style={s.qrGrid}>
                {Array.from({ length: 49 }).map((_, i) => {
                  const on =
                    [
                      0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 18, 20, 21, 24, 26, 28, 30, 33, 35, 36,
                      37, 38, 42, 44, 46, 48,
                    ].includes(i) || i % 3 === 0;
                  return (
                    <View
                      key={i}
                      style={[s.qrCell, { backgroundColor: on ? T.ink : 'transparent' }]}
                    />
                  );
                })}
              </View>
              <View style={s.qrScan}>
                <Icon.search size={11} color={T.mutedSoft} />
                <Text style={s.qrScanText}>Tap to scan</Text>
              </View>
            </Touchable>
            <View style={s.orRow}>
              <View style={s.orLine} />
              <Text style={s.orText}>OR</Text>
              <View style={s.orLine} />
            </View>
            <TextInput
              value={code}
              // Join codes are numeric only — strip anything else (pasted text, a
              // hardware keyboard) rather than letting the server reject it.
              onChangeText={(t) => {
                setCode(t.replace(/\D/g, ''));
                setCodeError(null);
              }}
              maxLength={8}
              placeholder="ENTER CODE"
              placeholderTextColor={T.mutedSoft}
              autoCorrect={false}
              keyboardType="number-pad"
              style={[
                s.codeInput,
                { borderColor: codeError ? ST.danger : code ? tone.solid : T.line },
              ]}
            />
            {codeError ? (
              <Text style={s.codeError} accessibilityLiveRegion="polite">
                {codeError}
              </Text>
            ) : (
              // Same hint as web.
              <Text style={s.codeHint}>Codes are 8 characters</Text>
            )}
            <PrimaryButton
              label="Join"
              tone={tone}
              trailingArrow
              disabled={code.trim().length < 4}
              onPress={() => void join(code)}
              style={s.joinBtn}
            />
          </View>
        </KeyboardAwareScrollView>

        {scanning ? (
          <QrScanner
            onScanned={(value) => {
              setScanning(false);
              void join(value);
            }}
            onClose={() => setScanning(false)}
          />
        ) : null}
      </View>
    );
  }

  const faculty = session.faculty;
  const anonymous = live.anonymous;
  const total = live.total;
  const q = live.current;
  const qNo = live.currentIndex; // 1-based
  const last = total > 0 && qNo >= total;

  // ── Lobby ──
  if (phase === 'lobby') {
    return (
      <View style={s.root}>
        <PhaseGradient from={tone.soft} stopAt={0.45} />
        <PageHeader title="Live survey" onBack={onBack} topInset={insets.top} />
        <View style={s.centerBody}>
          <View style={s.lobbyBadgeWrap}>
            <PulseRing color={`${tone.solid}22`} size={84} />
            <GradientBadge size={64} radius={32} from={tone.solid} to={tone.ink}>
              <Icon.check size={30} color="#fff" />
            </GradientBadge>
          </View>
          <Text style={s.bigSerif24}>You&apos;re in!</Text>
          <Text style={s.centerMuted}>
            {/* Full faculty name — the old last-word-only form read "…the moment AI starts" for
                "Edwisely2001 AI" (ISS_012). */}
            {session.name} · started by {faculty}. It&apos;ll begin as soon as {faculty} starts the
            survey.
          </Text>
          {/* Why the survey is being run. The faculty writes it when creating the survey
              and it reached nobody — the lobby is the one moment a respondent has time
              to read it. */}
          {live.description ? <Text style={s.lobbyDescription}>{live.description}</Text> : null}
          <View style={s.chipRow}>
            {total > 0 ? (
              <Chip
                icon={<Icon.docs size={12} color={tone.solid} />}
                label={`${total} questions`}
                color={tone.ink}
                bg={tone.soft}
              />
            ) : null}
            {anonymous ? (
              <Chip
                icon={<Icon.shield size={12} color={TEAL.solid} />}
                label="Anonymous"
                color={TEAL.ink}
                bg={TEAL.soft}
              />
            ) : null}
            <Chip
              icon={<Icon.users size={12} color={T.mutedSoft} />}
              label={`${live.joined} joined`}
              color={T.muted}
              bg={T.surfaceAlt}
            />
          </View>
          <View style={s.waitingRow}>
            <Blink style={[s.waitingDot, { backgroundColor: tone.solid }]}>
              <View />
            </Blink>
            <Text style={s.waitingText}>Waiting for {faculty} to start…</Text>
          </View>
        </View>
      </View>
    );
  }

  // Ended — the results screen is replacing this one.
  if (phase === 'done') return <View style={s.root} />;

  // ── Live ──
  const timeLeft = live.timeLeft;
  const getReady = live.clock === 'getready';
  // Time ran out with nothing locked — web parity: the question stays on screen, closed, with a
  // "Time's up · no answer submitted" pill + the class results until the faculty moves on / ends.
  const timedOut = live.clock === 'timeout';
  // Red in the last 5s and once time is up, like web.
  const urgent = !getReady && timeLeft != null && timeLeft <= 5;
  // The question's time has fully run out → the timer pill reads "Time's up", not a frozen 0:00
  // (ISS_004).
  const timeUp = live.timeUp;
  // Nobody — not this student, not the class — has answered yet → a plain line, not an empty
  // results box (ISS_006).
  const noResponses = live.tally != null && live.tally.respondents === 0 && !hasAnswer(live.mine);
  // Anonymous hides the live class panel too — same rule as the Live Interactive Teaching poll.
  // A running percentage is an aggregate, but the panel also lists other people's free text, and
  // in a small room that is attributable. The faculty still sees everything.
  const showResults = live.reveal === 'on-submit' && !live.anonymous;
  const canSubmit = hasAnswer(live.draft) && !live.locked && live.clock === 'open';
  const pauseLeft = live.pauseLeft != null && live.pauseLeft > 0 ? live.pauseLeft : null;
  // Before the question: the get-ready lead-in. `!q` = a question kind the app can't render —
  // wait for the next one rather than showing a broken input.
  const transitioning = getReady || !q;
  const transTitle = getReady ? 'Get ready' : `${faculty} is moving on…`;
  const transSub = getReady
    ? `Question ${qNo} of ${total} starts in ${live.getReadyLeft ?? 0}s`
    : pauseLeft != null
      ? `Next question in ${mmss(pauseLeft)}`
      : last
        ? `${faculty} will end the survey`
        : `Question ${qNo + 1} of ${total} coming up`;
  const nextLine =
    pauseLeft != null
      ? `Next question in ${mmss(pauseLeft)} · ${faculty} sets the pace`
      : !live.locked
        ? // Closed without an answer — web's copy (ISS_002).
          `${faculty} will ${last ? 'end the survey' : 'move to the next question'} shortly`
        : timeLeft != null && timeLeft > 0
          ? `${last ? 'Wrapping up' : 'Next question'} in ${mmss(timeLeft)} · ${faculty} sets the pace`
          : `Waiting for ${last ? 'the survey to end' : 'the next question'} · ${faculty} sets the pace`;
  return (
    <View style={s.root}>
      <PageHeader
        title={session.name}
        subtitle={faculty}
        onBack={onBack}
        topInset={insets.top}
        action={
          anonymous ? (
            <View style={[s.anonChip, { backgroundColor: TEAL.soft }]}>
              <Icon.shield size={12} color={TEAL.solid} />
              <Text style={[s.anonChipText, { color: TEAL.ink }]}>Anonymous</Text>
            </View>
          ) : undefined
        }
      />

      {/* live status bar */}
      <View style={s.statusBar}>
        <View style={s.statusTop}>
          <View style={s.liveTag}>
            <Blink style={[s.liveDot, { backgroundColor: ST.danger }]}>
              <View />
            </Blink>
            <Text style={s.liveTagText}>
              LIVE · Question {qNo} of {total}
            </Text>
          </View>
          {timeLeft != null && !getReady ? (
            <View
              style={[
                s.timer,
                {
                  backgroundColor: urgent ? ST.danger : tone.soft,
                  borderColor: urgent ? ST.danger : `${tone.solid}44`,
                },
              ]}
            >
              <Icon.clock size={13} color={urgent ? '#fff' : tone.solid} />
              <Text style={[s.timerText, { color: urgent ? '#fff' : tone.ink }]}>
                {timeUp ? 'Time’s up' : mmss(timeLeft)}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={s.segRow}>
          {Array.from({ length: total }).map((_, i) => (
            <View
              key={i}
              style={[
                s.seg,
                {
                  backgroundColor:
                    i < qNo - 1 ? tone.solid : i === qNo - 1 ? `${tone.solid}99` : T.surfaceAlt,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {live.clockError ? (
        // Device date moved to the PAST mid-session → answering is blocked until it's fixed.
        <View style={s.centerBody}>
          <View style={s.clockIcon}>
            <Icon.clock size={30} color={ST.danger} />
          </View>
          <Text style={s.bigSerif24}>Device time is incorrect</Text>
          <Text style={s.centerMuted}>
            Your device clock doesn&apos;t match the correct time, so the live survey can&apos;t
            stay in sync. Please set the correct date &amp; time on your device — turn on automatic
            date &amp; time — then tap below to continue.
          </Text>
          <PrimaryButton
            label="I've fixed the time"
            tone={tone}
            onPress={live.recheckClock}
            height={44}
            fontSize={14}
            style={s.doneBtn}
          />
        </View>
      ) : transitioning ? (
        <View style={s.centerBody}>
          <View style={s.transBadgeWrap}>
            <PulseRing color={`${tone.solid}22`} size={60} />
            <GradientBadge size={44} radius={22} from={tone.solid} to={tone.ink}>
              {getReady ? (
                <Text style={s.getReadyNum}>{live.getReadyLeft ?? ''}</Text>
              ) : (
                <Icon.arrowRight size={22} color="#fff" />
              )}
            </GradientBadge>
          </View>
          <Text style={s.transTitle}>{transTitle}</Text>
          <Text style={s.transSub}>{transSub}</Text>
        </View>
      ) : !q ? null : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.liveBody}
        >
          <QuestionBody html={q.promptHtml} plain={q.prompt} image={q.image} onImage={setViewer} />

          {!live.locked && !timedOut ? (
            <>
              <QuestionInput
                q={q}
                draft={live.draft}
                setDraft={live.setDraft}
                anonymous={anonymous}
                onImage={setViewer}
              />
              <PrimaryButton
                label="Submit answer"
                tone={tone}
                trailingArrow
                disabled={!canSubmit}
                onPress={live.submit}
                height={48}
                style={s.submitBtn}
              />
              {timeLeft != null ? (
                <Text style={s.autoLock}>Locks automatically when the timer ends.</Text>
              ) : null}
            </>
          ) : (
            <View>
              {live.missed ? (
                // Joined after this question had already closed — neutral, not "no answer" (ISS_007).
                <View style={[s.lockedPill, s.missedPill]}>
                  <Icon.clock size={14} color={T.muted} />
                  <Text style={[s.lockedPillText, s.missedPillText]}>
                    You joined after this question closed
                  </Text>
                </View>
              ) : (
                <View style={s.lockedPill}>
                  <Icon.check size={14} color={ST.success} />
                  <Text style={s.lockedPillText}>
                    {!live.locked
                      ? 'Time’s up · no answer submitted'
                      : live.autoSubmitted
                        ? 'Answer submitted automatically'
                        : 'Answer locked in'}
                  </Text>
                </View>
              )}
              {live.missed ? (
                <View style={s.hiddenCard}>
                  <View style={s.hiddenIcon}>
                    <Icon.clock size={20} color={T.mutedSoft} />
                  </View>
                  <Text style={s.hiddenTitle}>You missed this question</Text>
                  <Text style={s.hiddenBody}>
                    {last
                      ? `It had already closed when you joined. ${faculty} will end the survey shortly.`
                      : 'It had already closed when you joined. You can answer the next question as soon as it opens.'}
                  </Text>
                </View>
              ) : !live.locked ? (
                // Closed before this student answered → no class results, like web (ISS_002).
                <View style={s.hiddenCard}>
                  <View style={s.hiddenIcon}>
                    <Icon.shield size={20} color={T.mutedSoft} />
                  </View>
                  <Text style={s.hiddenTitle}>
                    Results are shown only for questions you answered
                  </Text>
                  <Text style={s.hiddenBody}>This question closed before you answered it.</Text>
                </View>
              ) : showResults && live.tally ? (
                <View style={s.resultsCard}>
                  <View style={s.resultsHead}>
                    <Blink style={[s.resultsHeadDot, { backgroundColor: ST.danger }]}>
                      <View />
                    </Blink>
                    <Text style={s.resultsHeadText}>CLASS RESULTS · LIVE</Text>
                  </View>
                  {noResponses ? (
                    <Text style={s.noResponses}>No one has answered this question yet.</Text>
                  ) : (
                    <SurveyResult
                      q={q}
                      mine={live.mine}
                      tone={tone}
                      tally={live.tally}
                      onImagePress={setViewer}
                    />
                  )}
                </View>
              ) : (
                <View style={s.hiddenCard}>
                  <View style={s.hiddenIcon}>
                    <Icon.shield size={20} color={T.mutedSoft} />
                  </View>
                  <Text style={s.hiddenTitle}>Results are hidden for this one</Text>
                  <Text style={s.hiddenBody}>
                    {faculty} will share the responses with the class. Your answer was still
                    counted.
                  </Text>
                </View>
              )}
              <View style={s.nextRow}>
                <Blink style={[s.nextDot, { backgroundColor: tone.solid }]}>
                  <View />
                </Blink>
                <Text style={s.nextText}>{nextLine}</Text>
              </View>
            </View>
          )}
        </KeyboardAwareScrollView>
      )}

      {/* Root-level absolute overlay (not a native Modal) for a tapped question / option image. */}
      {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },

  // Centered phase bodies (lobby / done / transition)
  centerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  centerMuted: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 380,
  },
  bigSerif24: { fontFamily: FONTS.serif, fontSize: 24, letterSpacing: -0.3, color: T.ink },
  bigSerif26: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    letterSpacing: -0.3,
    color: T.ink,
    textAlign: 'center',
  },

  // Code / join
  codeScroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 40 },
  codeInner: { alignItems: 'center', maxWidth: 460, alignSelf: 'center', width: '100%' },
  codeBadge: { marginBottom: 16 },
  joinTitle: { fontFamily: FONTS.serif, fontSize: 22, letterSpacing: -0.3, color: T.ink },
  joinBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 380,
  },
  qrCard: {
    marginTop: 24,
    width: 168,
    height: 168,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrGrid: { width: 102, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  qrCell: { width: 12, height: 12, borderRadius: 1 },
  qrScan: { position: 'absolute', bottom: 9, flexDirection: 'row', alignItems: 'center', gap: 4 },
  qrScanText: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: 260,
    marginTop: 20,
    marginBottom: 16,
  },
  orLine: { flex: 1, height: 1, backgroundColor: T.line },
  orText: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  codeInput: {
    width: 260,
    textAlign: 'center',
    letterSpacing: 3,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    fontFamily: FONTS.monoBold,
    fontSize: 19,
    color: T.ink,
    backgroundColor: T.surface,
  },
  codeHint: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft, marginTop: 8 },
  codeError: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    lineHeight: 16,
    color: ST.danger,
    marginTop: 8,
    maxWidth: 260,
    textAlign: 'center',
  },
  joinBtn: { width: 260, marginTop: 20 },

  // Lobby
  lobbyBadgeWrap: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginTop: 18,
    justifyContent: 'center',
  },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28 },
  waitingDot: { width: 8, height: 8, borderRadius: 4 },
  waitingText: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted },

  // Done
  doneBadge: {
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  doneBtn: { marginTop: 24, paddingHorizontal: 24, alignSelf: 'center' },

  // Live status bar
  anonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  anonChipText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  statusBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 13,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveTagText: { fontFamily: FONTS.monoMedium, fontSize: 11, color: T.muted },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 58,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  segRow: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 999 },

  // Live body
  liveBody: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 36 },
  // Plain and rich prompts share this wrapper's spacing (the rich body + an inline image stack).
  promptWrap: { gap: 12, marginBottom: 22 },
  prompt: {
    fontFamily: FONTS.sansBold,
    fontSize: 21,
    color: T.ink,
    lineHeight: 28,
    letterSpacing: -0.2,
  },

  // Options (mcq-single / multi)
  optCol: { gap: 10 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 13,
    borderWidth: 1.5,
  },
  optText: { fontSize: 14.5, color: T.ink, flexShrink: 1 },
  // Takes the rest of the row so a rich body (code / table / LaTeX) gets a real width.
  optBody: { flex: 1, minWidth: 0, gap: 8 },
  optExpand: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 11, height: 11, borderRadius: 6 },
  checkBox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Yes/No
  yesNoRow: { flexDirection: 'row', gap: 12 },
  yesNo: {
    flex: 1,
    paddingVertical: 24,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yesNoText: { fontFamily: FONTS.sansBold, fontSize: 17 },

  // Rating (stars)
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  star: { fontSize: 42, lineHeight: 46, paddingHorizontal: 2 },
  ratingLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
    marginTop: 10,
    paddingHorizontal: 6,
  },
  ratingLabel: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Likert
  likertCol: { gap: 9 },
  likert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  likertText: { fontSize: 14, color: T.ink, flexShrink: 1 },
  radioOuterSm: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDotSm: { width: 10, height: 10, borderRadius: 5 },

  // Emoji
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  emojiBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 7,
    paddingVertical: 16,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  emojiGlyph: { fontSize: 32, lineHeight: 38 },
  emojiGlyphDim: { opacity: 0.55 },
  emojiLabel: { fontFamily: FONTS.sansSemibold, fontSize: 10.5 },

  // NPS
  npsRow: { flexDirection: 'row', gap: 6 },
  npsBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  npsNum: { fontFamily: FONTS.monoBold, fontSize: 15 },
  npsEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 9,
    paddingHorizontal: 2,
  },
  npsEndText: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Word cloud
  wordWrap: { maxWidth: 420, alignSelf: 'center', width: '100%' },
  wordInput: {
    borderWidth: 1.5,
    borderRadius: 13,
    padding: 16,
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: T.ink,
    backgroundColor: T.surface,
    textAlign: 'center',
  },
  wordHint: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 8,
  },

  // Short text
  textArea: {
    borderWidth: 1.5,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: T.ink,
    backgroundColor: T.surface,
    lineHeight: 22,
    minHeight: 108,
    // Grows to about six lines, then scrolls inside itself. Unbounded, a long answer
    // pushed the Submit button and the rest of the page off the screen as it was typed.
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  anonRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  textFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  textCount: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },
  anonText: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Submit + locked
  submitBtn: { marginTop: 24 },
  autoLock: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 11,
  },
  lockedPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: ST.successSoft,
    marginBottom: 18,
  },
  lockedPillText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ST.success },
  missedPill: { backgroundColor: T.surfaceAlt },
  missedPillText: { color: T.muted },
  resultsCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 18,
  },
  resultsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  noResponses: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, lineHeight: 19 },
  resultsHeadDot: { width: 6, height: 6, borderRadius: 3 },
  resultsHeadText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
  },
  hiddenCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  hiddenIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  // Centred like the body below it (a two-line title used to sit left-aligned).
  hiddenTitle: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 14.5,
    color: T.ink,
    textAlign: 'center',
  },
  hiddenBody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 5,
    maxWidth: 420,
  },
  lobbyDescription: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: T.muted,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  nextRow: {
    flexDirection: 'row',
    // Top, not centre: this line wraps to two rows on a narrow phone, and centring put
    // the dot halfway down the block instead of beside the first line.
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 20,
  },
  // Nudged down so it sits on the first line's centre rather than its cap.
  nextDot: { width: 7, height: 7, borderRadius: 4, marginTop: 5 },
  nextText: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 17,
    // Was mutedSoft, which on the pale card was too faint to read the countdown in.
    color: T.muted,
    textAlign: 'center',
    flexShrink: 1,
  },

  // Transition
  transBadgeWrap: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  transTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink, textAlign: 'center' },
  getReadyNum: { fontFamily: FONTS.monoBold, fontSize: 20, color: '#fff' },

  // Clock guard
  clockIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  transSub: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.muted, marginTop: 5 },
});
