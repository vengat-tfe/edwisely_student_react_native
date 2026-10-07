// Case Study lab — the full student flow (1:1 with the prototype's CaseStudyFlow).
// Phases: select → brief → individual → ireport(gate) → group → ireport(gate) →
// greport; solo path: individual → soloreport.
//
// Fully API-driven (no mock data). The assignment id arrives as a route param from
// the entry screen; studentViewCaseStudies is called ONCE for the case content.
// viewGroupDetails (is_solo_mode tells solo vs group) is the source of truth — it
// decides which screen to show, supplies both chat transcripts, and carries the
// evaluations/report. It is NOT polled: it's re-fetched on entry/focus, after each
// action, and when realtime says something changed (useCaseStudySocket + the notify
// channel's schedule_updated). socraticDialogue handles every chat action. The countdown
// derives from start_date ("starts in") then expiry_date ("closes in").
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
// RN's KeyboardAvoidingView no-ops on Android (behavior=undefined); the keyboard-
// controller one avoids the keyboard correctly on both platforms (KeyboardProvider is
// mounted in AppProviders).
import { KeyboardAvoidingView, KeyboardEvents } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setScreenCaptureBlocked } from 'react-native-exam-guard';

import { normalizeError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { useNetwork } from '@core/hooks';
import { realtime } from '@core/realtime';
import { storage } from '@core/storage';
import { hideLoader, logger, showAlert, showLoader, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import {
  Avatar,
  Bar,
  Card,
  CardList,
  CaseDetailSheet,
  Chip,
  CreditChip,
  MsgBubble,
  PageHeader,
  PerfHero,
  PrimaryButton,
  RubricTable,
  SecHead,
  SlideDrawer,
  TimerPill,
  TypingBubble,
} from '../components';
import {
  adaptCaseFromGroupDetails,
  adaptGroupReport,
  adaptIndividualReport,
  adaptMessages,
} from '../data/adapters';
import { downloadReportFile } from '../download';
import { CS_MAX } from '../data/caseStudy';
import { caseStudyKeys, useAssignmentDetail, useGroupDetails } from '../hooks/useCaseStudies';
import {
  useCaseStudySocket,
  type AssessmentClosedPayload,
  type GroupResponsePayload,
  type GroupMessagePayload,
  type MemberStatusPayload,
} from '../hooks/useCaseStudySocket';
import { Icon } from '../Icons';
import { insertedRun, useClipboardCache } from '../pasteGuard';
import { caseStudyApi } from '../services/caseStudyApi';
import { useDarkStatusBar } from '../useDarkStatusBar';
import { FONTS, inkOn, ORANGE, ST, T, TONE, type Tone } from '../theme';
import type {
  CaseItem,
  CaseMember,
  CaseReport,
  CasePhase,
  CaseRole,
  CaseStudyStackParamList,
  ChatMsg,
} from '../types';

// "2026-06-15 11:25:00" → epoch ms (parsed as local time). null when absent.
const parseDate = (s?: string): number | null => {
  if (!s) return null;
  const ms = new Date(s.replace(' ', 'T')).getTime();
  return Number.isFinite(ms) ? ms : null;
};
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-07-02 10:00:00" → "2 Jul · 10:00 AM" (date + 12-hour time). '' when absent.
const dateTimeLabel = (s?: string): string => {
  const ms = parseDate(s);
  if (ms === null) return '';
  const d = new Date(ms);
  const ap = d.getHours() >= 12 ? 'PM' : 'AM';
  const h = d.getHours() % 12 || 12;
  return `${d.getDate()} ${MON3[d.getMonth()]} · ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};
// epoch ms → "12 Aug · 16:50" (24-hour) — the pre-start "opens on …" label (matches web).
const openAtLabel = (ms: number): string => {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MON3[d.getMonth()]} · ${hh}:${mm}`;
};
// CS-STU-012: web enforces a 3-WORD minimum on chat input. "Words" are whitespace-separated
// tokens — anything counts (letters, numbers, symbols) — so it matches the web rule exactly
// without trying to detect "real" words.
const MIN_WORDS = 3;
const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;
// CSM-S-02: a paste is a newline or a long run of characters arriving in ONE change. Android
// gesture/swipe typing commits a whole WORD per change, so the threshold sits above the longest
// realistic single-word commit (the gocode editor uses 12, but it isn't swipe-typed).
const PASTE_RUN = 24;
// #8: how close (px) to the bottom still counts as "following the chat". A little slack so a
// half-visible last bubble or a bounce doesn't flip the student out of follow mode.
const CHAT_BOTTOM_SLOP = 48;
// NO POLLING (2026-10-07 handoff §13): every recurring viewGroupDetails / studentViewCaseStudies
// timer is gone — together they spiked production DB CPU to 90%. Live changes arrive on the group
// channel (useCaseStudySocket) and the personal notify channel (`schedule_updated`); the only timers
// left are ONE-SHOT, bounded re-checks:
//  • START_RECHECKS_MS — the case reaching its start time publishes nothing (no faculty action), so
//    the pre-start screens re-fetch at that instant and, while the server still says "not started",
//    a few more times at these offsets after it, then stop. The server can flip a little AFTER the
//    clock does (clock drift, its own start processing), and a single check landing before that
//    left the student stuck on "Selection closed" for good. Bounded (6 calls max per visit) — not
//    a poll.
const START_RECHECKS_MS = [1000, 4000, 10_000, 30_000, 60_000, 120_000];
//  • DROP_GRACE_MS — after the last dropped-send re-check, how long to wait for it to land before
//    telling the student to resend.
const DROP_GRACE_MS = 3000;
//  • DROP_RECHECK_MS — after an individual-chat send lost its connection the reply only exists
//    server-side; look for it once this long after the drop, and once more before giving up.
const DROP_RECHECK_MS = 20_000;
// CS-STU-060: punctuation and symbols ARE allowed in the chat. IOS_005 originally restricted the
// field to letters / digits / comma / space to keep out gibberish like "$#@!$@", but that also
// stripped every character a real answer needs — full stops, question marks, apostrophes, hyphens,
// %, brackets, quotes, currency — which QA reported as a defect.
//
// The one thing still filtered is EMOJI: this text is graded by the AI facilitator, so emoji are
// not valid answer content, and there is no RN prop to hide the keyboard's emoji key — the same
// rule (and the same expression) as the subjective answer field. Deliberately Hermes-safe:
// explicit UTF-16 code-unit ranges, NOT \p{Extended_Pictographic} (Hermes's Unicode-property-escape
// support is inconsistent and a bad regex would throw mid-chat). Arrows (U+2190–U+21FF) are left
// in — a student may legitimately write "→" in an answer.
const CS_EMOJI = new RegExp(
  // Joiners (variation selectors / ZWJ / keycap) are standalone alternations, NOT class members,
  // so eslint no-misleading-character-class stays quiet; new RegExp keeps the source free of
  // invisible characters.
  '[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]' +
    '|[\\u2300-\\u23FF\\u2600-\\u27BF\\u2B00-\\u2BFF\\u2122\\u2139\\u3030\\u303D\\u3297\\u3299]' +
    '|\\uFE0F|\\uFE0E|\\u200D|\\u20E3',
  'g',
);
// IOS_009: the static fallback for the contribution dimension names — used only when the API sends
// no names (see CONTRIBUTION_LABELS in data/adapters.ts for the rule) — + the group chart's stack
// colours (dark→light plum, matching the web "Key contributions" chart).
const CONTRIBUTION_LABELS = [
  'Task Coverage',
  'Case Analysis',
  'Critical Thinking',
  'Concept Application',
];
const CONTRIB_COLORS = ['#5A3066', '#7E4A8E', '#9A6AA8', '#C4A6CE'];
// IOS_009: the web "Your contribution" chart uses a TEAL ramp (dark → pale), distinct from the
// plum group palette above.
//
// Exactly web's ramp, sampled from web's own "Your contribution" chart (legend + value list agree):
// Participation Frequency / Content Quality / Role Effectiveness / Collaboration Skills. Chosen
// over the higher-contrast ramp QA #17 had prompted, on request, so the chart reads the same as web.
// Trade-off, accepted: the palest step (#C7E5E3) is faint on a white card, as it is on web.
const CONTRIB_TEAL = ['#285B57', '#428882', '#75BBB5', '#C7E5E3'];
// Each dimension's minimum stripe in the individual chart — web's measured ~2pt (four stacked
// stripes even at 0).
const CONTRIB_STRIPE = 2;
// CS-STU-010 / duplicate AI reply on re-entry: the server REPLAYS the last `response` to a
// socket the moment it (re)subscribes, and the REST transcript already contains that message —
// so a blind append renders it twice. Match on the server message id when both sides have one;
// fall back to exact text for AI messages only, which covers the sources that carry NO id
// (startGroup's `initial_message`, the welcome shown on entering the group chat). The text
// fallback is deliberately NOT applied to student/member messages — those are short and a
// teammate legitimately repeating "ok" must not be swallowed.
const appendUnique = (prev: ChatMsg[], next: ChatMsg): ChatMsg[] => {
  const duplicate = prev.some(
    (m) =>
      (next.id != null && m.id != null && m.id === next.id) ||
      (next.from === 'ai' && m.from === 'ai' && m.text === next.text),
  );
  return duplicate ? prev : [...prev, next];
};
// CS-STU-052 / 055 / 062: viewGroupDetails is the canonical transcript, but it is NOT the only
// source — the socket appends AI replies and teammate messages, and a send appends the student's
// own message optimistically. Every gd refetch (a `status` event, a socket gap, a reconnect)
// returns a NEW messages array, and REPLACING the local list with it dropped any message the
// server snapshot didn't carry yet. That's the reported "responses don't update live; they only
// appear after going back and re-entering".
//
// So merge instead of replace: the REST transcript is the base (it owns order + ids) and any
// local-only message is kept appended after it. Matched by server id when both sides have one,
// else by sender+text (covers optimistic sends and socket messages that carry no id).
const msgKey = (m: ChatMsg): string => `${m.from}|${m.who ?? ''}|${m.text}`;
const countAi = (msgs: ChatMsg[]): number => msgs.filter((m) => m.from === 'ai').length;
// #15: how long to keep waiting for a facilitator reply after the connection dropped mid-request
// before giving up — matches the AI call timeout in caseStudyApi (Bedrock replies run 10–30s).
const AI_REPLY_WAIT_MS = 90_000;
// #14: a student's OWN message echoed back from another device (web + mobile open at once).
// Previously every own-echo was dropped on the assumption it was already on screen as the
// optimistic copy — true on the device that sent it, false everywhere else, so a question typed
// on web only appeared on mobile after the next REST refetch. Now: if an unconfirmed optimistic
// copy is here, attach the server id to it (one bubble); otherwise render the echo.
const appendOwnEcho = (prev: ChatMsg[], text: string, id?: number | null): ChatMsg[] => {
  if (id != null && prev.some((m) => m.id === id)) return prev;
  const optimistic = prev.findIndex((m) => m.from === 'student' && m.id == null && m.text === text);
  if (optimistic >= 0) {
    const next = prev.slice();
    next[optimistic] = { ...(prev[optimistic] as ChatMsg), id: id ?? null };
    return next;
  }
  return [...prev, { from: 'student', text, id: id ?? null, at: Date.now() }];
};
const mergeTranscript = (rest: ChatMsg[], local: ChatMsg[]): ChatMsg[] => {
  const ids = new Set(rest.filter((m) => m.id != null).map((m) => m.id));
  const keys = new Set(rest.map(msgKey));
  const extra = local.filter((m) => !(m.id != null && ids.has(m.id)) && !keys.has(msgKey(m)));
  const merged = extra.length ? [...rest, ...extra] : rest;
  // #8: hand back the SAME array when nothing actually changed. Every refetch produces a fresh
  // array from an identical transcript, and a new identity re-ran the "pin to latest" effects —
  // which is part of why the chat kept jumping down while the student was reading.
  const unchanged =
    merged.length === local.length &&
    merged.every((m, i) => m.id === local[i]?.id && msgKey(m) === msgKey(local[i] as ChatMsg));
  return unchanged ? local : merged;
};
const initialsOf = (name: string): string =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);

// IOS_009: a single vertical STACKED bar for the report contribution charts (matches web). Segments
// stack bottom-up (index 0 at the bottom, the darkest) and each keeps a small minimum height so
// every dimension colour stays visible even at 0.
const ContribStackBar = ({
  values,
  colors,
  scale,
  height = 176,
  width = 46,
  stripe = 0,
}: {
  values: number[];
  colors: string[];
  /**
   * The total the bar's full height represents. Group "Key contributions" passes the LARGEST
   * member total, so bars compare across members as on web (3.7 is a sliver next to 48.1); the
   * individual "Your contribution" passes the student's own total, so the bar fills in proportion.
   * Zero-valued dimensions are never drawn, and a zero scale leaves an empty track.
   *
   * This replaced a mode that scaled each bar to itself and gave every dimension an 8px minimum band
   * — so a member with 4 looked the same as one with 48, and an all-zero result rendered as four
   * EQUAL slices (a zero total fell back to height / 4).
   */
  scale: number;
  height?: number;
  width?: number;
  /**
   * Individual "Your contribution": every dimension keeps a thin stripe of this height even at 0, so
   * an all-zero result reads as four stacked stripes at the bottom of the bar (as on web) rather
   * than an empty box. 0 (default, group chart) → zero-valued dimensions aren't drawn.
   * Both charts keep the rounded track behind the bar; segments sit flush, with no dividers.
   */
  stripe?: number;
}): JSX.Element => {
  const MIN_NONZERO = 3; // a tiny non-zero value stays visible
  const usable = Math.max(0, height - stripe * values.length);
  const segs = values
    .map((v, i) => ({ i, v: Math.max(0, v) }))
    .filter((sg) => stripe > 0 || sg.v > 0)
    .map((sg) => ({
      ...sg,
      h:
        stripe > 0
          ? stripe + (scale > 0 ? (sg.v / scale) * usable : 0)
          : scale > 0
            ? Math.max(MIN_NONZERO, (sg.v / scale) * height)
            : 0,
    }));
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: T.surfaceAlt,
        justifyContent: 'flex-end', // grow up from the bottom over the empty track
      }}
    >
      {segs
        .slice()
        .reverse() // render top→bottom so dimension 0 lands at the bottom
        .map((sg) => (
          <View
            key={sg.i}
            style={{
              height: sg.h,
              // Segments sit flush — no divider lines between them, matching web.
              backgroundColor: colors[sg.i] ?? TONE.solid,
            }}
          />
        ))}
    </View>
  );
};

// IOS_009: group "Key contributions" grid — one stacked bar per member with the ordered counts
// shown next to the avatar tile (the top legend maps colour → dimension). Wraps at MAX 3 per row;
// a group of 4 lays out as 2 + 2 (balanced) rather than 3 + 1. Column width is measured so the
// cells divide the card evenly on any screen.
const KeyContributions = ({
  members,
  labels,
  colors,
  myName,
  toneFor,
}: {
  members: [string, number[]][];
  labels: string[];
  colors: string[];
  myName: string;
  toneFor: (name: string, isMe: boolean) => Tone;
}): JSX.Element => {
  const [gridW, setGridW] = useState(0);
  const n = members.length;
  const perRow = n === 4 ? 2 : Math.min(3, Math.max(1, n));
  const GAP = 16;
  const colW = gridW > 0 ? Math.floor((gridW - GAP * (perRow - 1)) / perRow) : 0;
  // One scale for the whole group — the largest member total — so bar heights compare across
  // members exactly as on web (a member with 3.7 is a sliver next to one with 48.1).
  const scale = Math.max(
    0,
    ...members.map(([, vals]) => vals.reduce((t, v) => t + Math.max(0, v), 0)),
  );
  return (
    <View
      onLayout={(e) => setGridW(e.nativeEvent.layout.width)}
      style={[styles.contribGrid, { gap: GAP }]}
    >
      {colW > 0
        ? members.map(([name, vals]) => {
            const isMe = name === 'You' || (!!myName && name === myName);
            return (
              <View key={name} style={[styles.contribCol, { width: colW }]}>
                <ContribStackBar values={vals} colors={colors} scale={scale} />
                <View style={styles.contribColTile}>
                  <Avatar
                    // The student's own tile reads "You" (as on web); teammates show their initials.
                    // (#18 removed the hard-coded 'AM' from the prototype's sample student.)
                    initials={isMe ? 'You' : initialsOf(name)}
                    size={28}
                    tone={toneFor(name, isMe)}
                  />
                  <Text style={styles.contribColName} numberOfLines={1}>
                    {isMe ? 'You' : name}
                  </Text>
                </View>
                <View style={styles.contribCountList}>
                  {labels.map((l, i) => (
                    <View key={l} style={styles.contribCountRow}>
                      <View
                        style={[styles.contribSwatch, { backgroundColor: colors[i] ?? TONE.solid }]}
                      />
                      <Text style={styles.contribCountNum}>{vals[i] ?? 0}</Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          })
        : null}
    </View>
  );
};

// Pre-start "Selection closed / Hang tight" screen: a continuously rotating refresh glyph.
const SpinningRefresh = ({
  size = 28,
  color = TONE.solid,
}: {
  size?: number;
  color?: string;
}): JSX.Element => {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Icon.refresh size={size} color={color} />
    </Animated.View>
  );
};

// Three pagination dots that pulse in a staggered wave (opacity + scale). Pure-JS Animated.
const WaitingDots = (): JSX.Element => {
  const d0 = useRef(new Animated.Value(0)).current;
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const mk = (v: Animated.Value, delay: number): Animated.CompositeAnimation =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 400, useNativeDriver: true }),
          Animated.delay(540 - delay),
        ]),
      );
    const loops = [mk(d0, 0), mk(d1, 180), mk(d2, 360)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [d0, d1, d2]);
  const dotStyle = (v: Animated.Value): object => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.25] }) }],
  });
  return (
    <View style={styles.hangDots}>
      <Animated.View style={[styles.hangDot, dotStyle(d0)]} />
      <Animated.View style={[styles.hangDot, dotStyle(d1)]} />
      <Animated.View style={[styles.hangDot, dotStyle(d2)]} />
    </View>
  );
};

export const CaseStudyScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<CaseStudyStackParamList, 'CaseStudy'>>();
  const assignmentId = route.params.assignmentId;
  const onBack = (): void => navigation.goBack();

  useDarkStatusBar(); // dark status-bar content across the whole Case Study flow
  const studentId = useAppSelector(selectAuthProfile)?.user_id; // logged-in student

  // Per-student flag: set when "Keep with group" is tapped on the group no-credits card, so
  // the card stays dismissed across re-entry instead of re-appearing every time.
  const groupAckKey = `cs:groupNoCreditAck:${assignmentId}:${studentId ?? ''}`;

  // IOS_016: per-student flag set the moment this student taps "Enter group phase" (startGroup).
  // It's what lets resumeTarget() keep a student who hasn't entered on the Group-Phase-Start
  // screen even after a teammate has created the shared group conversation — the group room is
  // shared, so its existence alone must NOT auto-drop everyone into the chat. Persisted so a
  // revisit before tapping Enter still shows the start screen.
  const enteredGroupKey = `cs:enteredGroup:${assignmentId}:${studentId ?? ''}`;
  const [enteredGroup, setEnteredGroup] = useState(
    () => storage.getBoolean(enteredGroupKey) ?? false,
  );

  const [phase, setPhase] = useState<CasePhase>('select');
  const [caseId, setCaseId] = useState<string | null>(null);
  // Picker: the case whose full details are open in the bottom sheet (null → sheet closed).
  // Tapping a card only opens this sheet — the pick happens from the sheet's CTA.
  const [detailId, setDetailId] = useState<string | null>(null);
  const closeDetail = useCallback((): void => setDetailId(null), []);
  const [now, setNow] = useState(() => Date.now()); // ticks every second (countdowns + gating)

  // ── entry gating (Activity Wall params) ──
  // The selection window + start time decide WHICH API runs and WHEN:
  //  • non-null selection window ⇒ a 'student_choose' picker → call studentViewCaseStudies
  //    until selectionEnd; after that (and for faculty-allotted cases whose window is null)
  //    the flow uses viewGroupDetails.
  //  • viewGroupDetails may 202 before startTime → the Hang Tight / Group-forming pre-start
  //    screens, which auto-advance to the flow once startTime passes.
  // Legacy entry points (CaseStudyList — no params) keep the old always-both behavior.
  const { selectionStart, selectionEnd, startTime, endTime } = route.params;
  const newFlow =
    selectionStart !== undefined || selectionEnd !== undefined || startTime !== undefined;
  const paramSelStartMs = parseDate(selectionStart ?? undefined);
  const paramSelEndMs = parseDate(selectionEnd ?? undefined);
  const paramStartMs = parseDate(startTime ?? undefined);
  const paramEndMs = parseDate(endTime ?? undefined);
  // studentViewCaseStudies is the AUTHORITATIVE source of the selection window. The Activity-Wall
  // route params (selectionEnd) can be missing/stale — which used to make the app think the
  // window was already closed, enable viewGroupDetails during selection, and render a premature
  // "Groups are being formed" / stuck loader. So we ALWAYS fetch the picker query and read the
  // real window from it below; the route param is only a fallback used until it resolves.
  const detailEnabled = true;
  const detailEnabledRef = useRef(detailEnabled);
  detailEnabledRef.current = detailEnabled;

  // Pickable cases come entirely from the API. One for an assigned case, several for a
  // "student chooses" assignment.
  const detailQ = useAssignmentDetail(assignmentId, detailEnabled);
  const queryClient = useQueryClient();
  const cases: CaseItem[] = useMemo(() => detailQ.data ?? [], [detailQ.data]);
  const headCase = cases[0] ?? null; // assignment-level info (subject, dates) is shared
  // allocation_mode routes the entry:
  //  • 'students_choose'            → the picker (Initial 1)
  //  • 'faculty_allots' | 'random'  → skip the picker, open the assigned case's brief
  //  • (any other / missing value)  → treated as allotted (direct), unless multiple
  //    cases were returned with no mode, which we treat as a chooser.
  const studentsChoose =
    headCase?.allocationMode === 'students_choose' ||
    (!headCase?.allocationMode && cases.length > 1);

  // ── selection-window gate for viewGroupDetails ──
  // viewGroupDetails is the ONLY source of "Groups are being formed", and the backend forms the
  // group only AFTER the selection deadline — so it must NOT run while selection is still open.
  // The window END is the API value (headCase.selectionEndAt); the route param is a fallback used
  // only until the picker query resolves.
  const apiSelEndMs = parseDate(headCase?.selectionEndAt);
  const selEndForGate = apiSelEndMs ?? paramSelEndMs;
  const windowResolved = detailQ.isSuccess || detailQ.isError;
  // #39: faculty can EXTEND the selection window while a student sits on the picker. The API end we
  // hold is only as fresh as the last studentViewCaseStudies fetch, so the moment the clock passes
  // it we don't close straight away — we re-fetch first and keep the window open until that fresh
  // answer is in. `selCheckedEnd` records which end value has been re-validated: if the refetch
  // returns a later end the window simply stays open (the end moved); if it returns the SAME end,
  // it's genuinely over and the gate closes. A failed refetch also records it, so a network error
  // can never hold the window open forever (the server enforces the real deadline regardless).
  const [selCheckedEnd, setSelCheckedEnd] = useState<number | null>(null);
  // Only re-check a window we actually SAW open during this visit. Opening a case whose selection
  // closed long ago would otherwise also "re-check" on entry — holding the gate open for a round
  // trip, flashing the picker and delaying viewGroupDetails for a student who's already mid-case.
  const selSeenOpen = useRef(false);
  if (apiSelEndMs !== null && now < apiSelEndMs) selSeenOpen.current = true;
  const selAwaitingRecheck =
    newFlow &&
    selSeenOpen.current &&
    detailQ.isSuccess &&
    apiSelEndMs !== null &&
    now >= apiSelEndMs &&
    selCheckedEnd !== apiSelEndMs;
  // Selection is clearly still open by the end date we trust most (API preferred, else param).
  const clearlyOpen = selEndForGate !== null && (now < selEndForGate || selAwaitingRecheck);
  // Before the picker resolves the route param may be missing/stale, so ALSO hold viewGroupDetails
  // off while the window MIGHT still be open (no end known, or a future param) — this is what a
  // missing param needs. A param clearly in the PAST means selection already ended → don't hold,
  // so resuming a started case stays fast (gd enables immediately, no wait on the picker).
  const maybeOpenBeforeResolve = !windowResolved && (paramSelEndMs === null || now < paramSelEndMs);
  // Selection phase active → the picker drives and viewGroupDetails stays OFF (it's the only
  // source of "Groups are being formed"). Faculty-allotted (no window) → selEndForGate null and
  // no future param → gd enables once the picker resolves. When `now` crosses the end this flips
  // and gd turns on automatically.
  const pickerActive = newFlow && (clearlyOpen || maybeOpenBeforeResolve);
  const gdEnabled = newFlow ? !pickerActive : true;
  const gdEnabledRef = useRef(gdEnabled);
  gdEnabledRef.current = gdEnabled;

  // ── viewGroupDetails: the source of truth that drives the whole flow ──
  // Fetched once we leave the picker, then re-fetched on targeted events (focus, socket, actions).
  // `polling` is a legacy name — it no longer drives a timer; it means "an in-flow screen is
  // waiting for the group evaluation" so the flow advances to the report when it lands.
  const [polling, setPolling] = useState(false);
  // True after "Confirm this case" (selectCaseStudy) until viewGroupDetails reports a
  // formed group (legacy entry only).
  const [confirming, setConfirming] = useState(false);
  // The flow's source of truth. Gated OFF while the picker window is open (studentViewCase-
  // Studies drives the picker); enabled once the selection deadline passes / for allotted
  // cases. Refreshed on demand + on focus.
  const gdQ = useGroupDetails(assignmentId, gdEnabled);
  const gd = gdQ.data ?? null;
  // The picked/active case. Prefer the full case from studentViewCaseStudies (the picker
  // source); once a group exists, fall back to one built from viewGroupDetails so the flow
  // screens (chat/report/waiting) render on resume even if studentViewCaseStudies is empty/
  // stale/errored — otherwise the `!c` guard below would hang on a loader forever.
  const c: CaseItem | null = useMemo(
    () => cases.find((x) => x.id === caseId) ?? (gd ? adaptCaseFromGroupDetails(gd) : null),
    [cases, caseId, gd],
  );
  // Network state: gate sends + re-pull the transcript when the connection returns.
  const net = useNetwork();
  // Gate on isConnected only — isInternetReachable is a heuristic that false-blocks a
  // working connection (see @core/hooks/useNetwork).
  const online = net.isConnected;
  const members = gd?.members ?? [];
  const me = members.find((m) => m.is_current_user) ?? null;
  const myName = me?.name ?? '';
  // "Groups are being formed" — 202 marker, or any response without a group yet.
  const forming = phase !== 'select' && !!gd && (gd.forming === true || !gd.group_id);
  // Solo vs group is decided by viewGroupDetails; fall back to the picked case's mode
  // before viewGroupDetails resolves.
  const isSolo = gd?.is_solo_mode ?? c?.mode === 'solo';
  const groupEval = gd?.group_evaluation ?? null;
  // The current student's INDIVIDUAL report is renderable. Prefer the explicit flag, but also
  // treat the evaluation payload itself as proof: the backend sometimes returns
  // evaluations.individual (with individual_evaluated_at) WITHOUT flipping your_rubric_exists, and
  // relying on the flag alone strands a completed student on the waiting loader / the "Assessment
  // closed" screen instead of their report.
  const myIndividualEvaluated =
    me?.your_rubric_exists === true ||
    me?.evaluations?.individual != null ||
    me?.evaluations?.individual_evaluated_at != null;
  // The case already has a RESULT, straight from viewGroupDetails. Any of these means the work
  // is finished and a report is renderable, so the flow must resume to the report rather than
  // replay an end-of-attempt screen. Mirrors the "done" signals resumeTarget() reads.
  const alreadyEvaluated =
    gd?.report?.report_exists === true ||
    !!groupEval ||
    myIndividualEvaluated ||
    gd?.is_case_study_completed === true;
  // #23: whether the phase the student is CURRENTLY in already has its result. This — not
  // `alreadyEvaluated` — is what the end-time and faculty-close effects must check. In a group case
  // `alreadyEvaluated` is true for the whole group phase: the individual phase has to be evaluated
  // (and its report produced) before the student can even enter it. So both effects bailed out on
  // every refresh in the group chat and the group waiting screen, and the only thing that still
  // noticed a close was the group_dialogue response — "only when the student sends a message is it
  // shown closed". For the group phases, "done" means the GROUP result exists.
  //
  // #23 (second pass): the INDIVIDUAL chat never counts as done here. On a faculty close the backend
  // evaluates the student's individual phase ITSELF (close-assessment handoff: "triggers evaluation
  // automatically after closing"), so a refresh or two after the close `alreadyEvaluated` flipped to
  // true — and both effects bailed with the student still in the chat, timer at 00:00:00, until they
  // sent a message. A student actually sitting in the individual chat always runs the close
  // sequence; runTimeoutEval skips whatever the backend already did (evaluation, report), so nothing
  // is generated twice. Re-entry can't hijack a finished case through this: resumeTarget() routes an
  // evaluated individual phase to its report / waiting screen, never back into this chat.
  const currentPhaseDone =
    phase === 'individual'
      ? false
      : !isSolo && (phase === 'group' || phase === 'ireport')
        ? !!groupEval || gd?.is_case_study_completed === true
        : alreadyEvaluated;
  const iCredit = me?.credits?.individual;
  const gCredit = me?.credits?.group;

  // Your role: prefer the live viewGroupDetails member role; fall back to the picked case.
  const apiRole: CaseRole | null = me?.role
    ? {
        id: String(me.role.id),
        name: me.role.title,
        persona: me.role.description,
        tasks: me.role.tasks ?? [],
      }
    : (c?.roles.find((r) => r.id === c.myRole) ?? null);
  // Case-study issue #3: a SOLO case study comes back with no role at all (the chat header read
  // "Solo case"), but web still shows "YOUR ROLE · Student" in the Case brief, "you are Student" in
  // the header, and "Respond as the Student…" — with the role's tasks being, word for word, the
  // case's learning objectives. So web supplies a default role for solo mode; mirror it exactly.
  // Only when the API gave no usable role name — a real role always wins — and never for a group
  // case, where a missing role is a genuine gap rather than solo mode.
  const myRole: CaseRole | null = apiRole?.name
    ? apiRole
    : c || gd
      ? isSolo
        ? {
            id: apiRole?.id ?? '',
            name: 'Student',
            persona: apiRole?.persona ?? '',
            tasks: apiRole?.tasks.length ? apiRole.tasks : (c?.objectives ?? []),
          }
        : apiRole
      : null;
  // Case-study issue #3 (QA 2026-09-03) supersedes CSM-S10. CSM-S10 hid the "YOUR ROLE" section of
  // the Case brief until the group phase; web shows the student's role and tasks in the Case brief
  // from the INDIVIDUAL phase on (confirmed against web screenshots — e.g. "YOUR ROLE · Student"
  // with its tasks), and the mismatch was reported as missing on mobile. So the role now shows
  // whenever the student has one. `showRoom` keeps only the teammate roster ("In the room")
  // group-only — teammates, and whether they're present, only mean something in the group phase.
  const showRoom = phase === 'group';
  // Teammates: prefer live members, else the picked case's group members.
  const others: CaseMember[] = members.length
    ? members
        .filter((m) => !m.is_current_user)
        .map((m) => ({ name: m.name, roleId: String(m.role?.id ?? ''), av: initialsOf(m.name) }))
    : (c?.groupMembers ?? []).filter((g) => !g.me);
  // "In the room" roster — TEAMMATES only. The viewer is never listed among the presence
  // dots (they're obviously present), so this drops the current user. Kept as raw members
  // (not `others`) because presence is matched on `student_id`, which `others` doesn't carry.
  const roomMembers = members.filter((m) => !m.is_current_user);

  // The screen the server state implies once the flow is entered. null → the launch
  // (brief) screen. Used both to auto-resume and to hold a loader until it's known.
  const resumeTarget = (): CasePhase | null => {
    if (!gd?.group_id) return null;
    const status = me?.assignment_status;
    const reportExists = gd.report?.report_exists === true;
    const isGroupPhase = gd.is_group_phase === true;
    const groupConvId = gd.group_conversation?.conversation_id;
    // The individual conversation EXISTING is the reliable "individual phase is under way"
    // signal — assignment_status can still read 'pending' just after create_conversation, which
    // used to bounce a resuming student back to the Individual Phase Start screen.
    const indivStarted = me?.individual_conversation?.exists === true;

    // ── SOLO ──
    if (isSolo) {
      // Solo has NO group phase, so once the individual phase is DONE the whole case is
      // finished → the report. report_exists only gates the PDF download button; the report
      // screen itself renders from evaluations.individual, which is present the moment the
      // case completes. So route to the report on ANY "done" signal, not just report_exists:
      //   • status individual_completed / completed  • is_case_study_completed
      //   • your_rubric_exists (this student's individual rubric was generated)
      const soloDone =
        reportExists ||
        status === 'individual_completed' ||
        status === 'completed' ||
        gd.is_case_study_completed === true ||
        myIndividualEvaluated;
      if (soloDone) return 'soloreport';
      // Resume the chat whenever the individual phase is under way (conversation exists), not
      // only when assignment_status has flipped to 'ongoing'.
      if (status === 'ongoing' || indivStarted) return 'individual';
      return null; // truly not started → Individual Phase Start Screen (brief launch)
    }

    // ── GROUP ──
    // Faculty closed: resume straight to the Report once a report/eval has been produced. This
    // also covers an individual-only close (group phase never happened) — its Group tab shows
    // the "not completed" empty state. A student still ACTIVELY in a chat (no report/eval yet)
    // falls through below and resumes that chat so they can complete it.
    if (gd.is_faculty_closed === true) {
      if (reportExists || groupEval) return 'greport';
      // Individual done (rubric generated / case marked completed) but the GROUP report never
      // landed — e.g. faculty closed during or after the individual phase. Route to the report:
      // the Individual tab renders this student's rubric, the Group tab falls back to its "not
      // completed" empty state. This must NOT be gated on !isGroupPhase: a group-phase case whose
      // group report was never generated would otherwise fall through to the 'ireport' waiting
      // loader and hang forever, because the report-generation sequence is itself short-circuited
      // once `alreadyEvaluated` is set (your_rubric_exists / is_case_study_completed both do that).
      if (myIndividualEvaluated || gd.is_case_study_completed === true) return 'greport';
    }
    // Report — once EITHER signal has landed, matching the faculty-closed branch above.
    // Requiring BOTH used to route a student whose group_evaluation had arrived but whose
    // report_exists still lagged to the pre-final WAITING screen; the `polling && groupEval`
    // effect then immediately flipped them to the report, which read as a screen jump. The
    // report renders from group_evaluation — report_exists only gates the PDF download — so
    // the evaluation alone is enough to land here directly.
    //
    // #30: but `report_exists` ALONE must not mean "the group is finished". A report can exist
    // mid-group-phase (one is produced as soon as the INDIVIDUAL phase is evaluated), so a student
    // who had entered the group chat and came back via "Resume" was dropped onto the report with
    // an empty Group tab ("the group phase wasn't completed") instead of their chat. report_exists
    // only counts once the group work is actually done; group_evaluation stays sufficient on its
    // own, which keeps the fix described above.
    const groupWorkDone =
      status === 'group_submitted' ||
      status === 'group_completed' ||
      status === 'completed' ||
      gd.is_case_study_completed === true;
    if (isGroupPhase && (groupEval || (reportExists && groupWorkDone))) return 'greport';

    // IOS_016: a student who finished their individual phase but has NOT entered the group phase
    // stays on the Group-Phase-Start screen (with the "Enter group phase" button). Never auto-open
    // the group chat for them just because a teammate created the SHARED group conversation. Their
    // own status is still 'individual_completed' until they enter (which flips it to a 'group…'
    // status); `enteredGroup` records a tap this session/device so the transition is instant.
    const hasEnteredGroup = /group/i.test(status ?? '') || enteredGroup;
    if (status === 'individual_completed' && !hasEnteredGroup) return 'ireport';

    // Pre-group-phase (no shared group conversation created yet)
    if (!isGroupPhase) {
      if (status === 'ongoing' || indivStarted) return 'individual'; // in the individual chat
      return null; // truly not started → brief launch
    }

    // is_group_phase === true
    if (!groupConvId) return 'ireport'; // pre-group · Group Phase Start Waiting
    if ((status === 'group_submitted' || status === 'group_completed') && !reportExists) {
      return 'ireport'; // pre-final · Group Phase Submit Waiting
    }
    // #30: this used to require `!reportExists` too, so a mid-group student whose (individual)
    // report already existed fell all the way through to `null` — the brief launch screen. Any
    // report that means the group is FINISHED was already routed to 'greport' above, so reaching
    // here with a report just means the group chat is still in progress.
    if (status !== 'group_submitted' && status !== 'group_completed') {
      return 'group';
    }
    return null;
  };

  // ── live member statuses from the socket `status` events (student_id → status) ──
  // The socket is the real-time source of truth for completion; viewGroupDetails can lag
  // or briefly return a stale status right after a member changes. So we PREFER the socket
  // value and fall back to gd only for members we haven't yet heard about over the socket
  // (before the first event, or completed-before students if the backend doesn't replay on
  // connect). Resets on screen remount; gd seeds it until socket events arrive.
  const [socketStatus, setSocketStatus] = useState<Record<number, string>>({});
  // ── presence: which teammates have the case study open right now (green dots, CS-36) ──
  // Centrifugo-native presence on the group channel, via the realtime seam: a full list of online
  // student ids on every (re)subscribe and every join/leave — so the set is replaced wholesale.
  // Empty until the first snapshot lands (everyone renders grey), which is correct: unknown yet.
  // `_presentIds` is unused while the dots are forced green (see the IN THE ROOM block) — the
  // setter stays wired so presence keeps being recorded/logged for when live dots are restored.
  const [_presentIds, setPresentIds] = useState<Set<number>>(() => new Set());
  const statusOf = (m: { student_id?: number; assignment_status: string }): string =>
    (m.student_id != null ? socketStatus[m.student_id] : undefined) ?? m.assignment_status;

  // Per-member completion (keyed by name to match teamList in the gate UI).
  // Status comes from statusOf() (socket-first) — NOT your_rubric_exists, which is only
  // true for the current user / once an evaluation is generated, so it under-reports
  // teammates who have actually finished their individual phase.
  const indivDone = (m: { student_id?: number; assignment_status: string }): boolean => {
    const s = statusOf(m);
    return s === 'individual_completed' || /group/i.test(s);
  };
  const groupDone = (m: { student_id?: number; assignment_status: string }): boolean =>
    !!groupEval || /group/i.test(statusOf(m));
  const iDone: Record<string, boolean> = {};
  const gDone: Record<string, boolean> = {};
  members.forEach((m) => {
    iDone[m.name] = indivDone(m);
    gDone[m.name] = groupDone(m);
  });
  const indivDoneCount = members.filter(indivDone).length;
  const groupDoneCount = groupEval ? members.length : members.filter((m) => gDone[m.name]).length;
  // "Enter group phase" unlocks only once EVERY member has finished their individual phase.
  const othersIndivDone = members.length > 0 && members.every(indivDone);
  const othersGroupDone = !!groupEval;

  // Team roster for the "Your team" tile — prefer live viewGroupDetails members.
  const teamList = members.length
    ? members.map((m) => ({
        key: String(m.student_id),
        me: m.is_current_user,
        name: m.name,
        role: m.role?.title ?? '',
      }))
    : (c?.groupMembers ?? []).map((g, i) => ({
        key: String(i),
        me: !!g.me,
        name: g.name,
        role: c?.roles.find((r) => r.id === g.roleId)?.name ?? '',
      }));
  // CS-24: how many students are in the group — the live roster first; if it hasn't loaded, the
  // size viewGroupDetails reports (the actual group, else the configured size). Never the picker
  // list's (always empty) team.
  const groupSize = teamList.length || gd?.group_size || gd?.assignment_group_size || 0;

  const [iConvId, setIConvId] = useState<string | null>(null);
  const [groupSubmitted, setGroupSubmitted] = useState(false);
  const evalTriggered = useRef(false);
  const preselected = useRef(false);
  const wasOnline = useRef(online);
  // Guards create_group_conversation against a double call — a fast double-tap of "Enter group
  // phase" and the force-close handoff both route through startGroup().
  const groupStarting = useRef(false);
  // CS-STU-050: when the student entered the current chat phase. A faculty close is only acted on
  // from a viewGroupDetails result fetched AFTER this, so a stale entry snapshot can't kick them.
  const chatEnteredAt = useRef(0);
  // #10: which `phase:end` deadline has already been re-validated against a fresh fetch, so the
  // expiry check runs once per deadline instead of every tick.
  const expiryCheckKey = useRef<string | null>(null);
  // Current phase, readable from async callbacks that must not act on a phase the student has
  // already left (e.g. a refetch that resolves after they submitted).
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  // #29: whether the app is in the foreground. The one-shot start re-check waits while it isn't —
  // firing requests from a backgrounded app is wasted work, and on iOS they're cut off mid-flight,
  // surfacing as a spurious "Something went wrong" when the student minimizes the app. Returning to
  // the foreground triggers one catch-up refetch.
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  // Re-run the dispatcher on every screen focus (incl. re-entry). React Navigation may
  // keep this screen mounted between visits — in that case mount-scoped refs survive and
  // the auto-advance / resume effects don't re-fire on the next visit. This resets those
  // gates and re-pulls viewGroupDetails so the landed screen is always a pure function of
  // the latest server state, per the dispatcher spec.
  // Reports: individual ← this member's evaluations; group ← group_evaluation.
  // Null until the evaluation APIs produce data (report views render nothing meanwhile).
  const rep: CaseReport | null = (() => {
    const indiv = me?.evaluations?.individual
      ? adaptIndividualReport(me.evaluations.individual)
      : null;
    const grp = groupEval ? adaptGroupReport(groupEval) : null;
    if (indiv || grp) {
      return { ...(indiv ?? c?.report ?? ({} as CaseReport)), group: grp ?? undefined };
    }
    return c?.report ?? null;
  })();

  const [iMsgs, setIMsgs] = useState<ChatMsg[]>([]);
  const [iInput, setIInput] = useState('');
  const [gMsgs, setGMsgs] = useState<ChatMsg[]>([]);
  const [gInput, setGInput] = useState('');
  // CSM-S-02: bumping this forces the controlled chat TextInput to re-render so its `value`
  // reverts the native text when a paste is rejected (the value itself is unchanged, so without
  // a forced render RN would never reconcile the pasted text back out).
  const [, setPasteTick] = useState(0);
  const [gRecipient, setGRecipient] = useState<'group' | 'ai'>('group');
  // Group no-credits card acknowledged via "Keep with group" → hide the card and let the
  // student message the team. Persisted (groupAckKey) so it stays dismissed on re-entry.
  const [groupNoCreditAck, setGroupNoCreditAck] = useState(
    () => storage.getBoolean(groupAckKey) ?? false,
  );
  // The AI individual_dialogue reply signalled is_conclusion → swap the composer for the
  // "wrap up" view (Submit Individual / Continue Chat) and hide the input/send/submit.
  const [iConcluded, setIConcluded] = useState(false);
  // Group chat: show the same wrap-up view (Submit Group / Continue Chat) when the AI reply
  // signals is_conclusion (over the socket) — mirrors the individual phase. "Continue Chat"
  // dismisses it and it can re-show if the AI concludes again.
  const [gConcluded, setGConcluded] = useState(false);
  // True while a sent message is awaiting the AI reply (individual: the dialogue response
  // body; group: the websocket `response` event).
  const [aiTyping, setAiTyping] = useState(false);
  // Live credit overrides — individual from the dialogue response body, group from the
  // socket `response` payload — so the credit pill updates without a poll. Falls back to
  // viewGroupDetails (me.credits) when null.
  const [liveCredits, setLiveCredits] = useState<{
    individual: number | null;
    group: number | null;
  }>({ individual: null, group: null });
  // The keyboard covers the home-indicator area, so drop the bottom inset when open.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // CS-STU-048: cached clipboard text backing the composer's paste guard. Only maintained while a
  // chat composer is on screen (see pasteGuard.ts for the iOS "Allow Paste" prompt caveat).
  const clipboardRef = useClipboardCache(phase === 'individual' || phase === 'group');
  // Blocking loader while a submit→evaluate(→report) sequence runs; also hides the
  // composer. The current screen stays dimmed behind the loader until it resolves.
  const [processing, setProcessing] = useState(false);
  // Case timer ran out while in an active phase → show the time-out screen and run the
  // evaluation/report sequence. timeoutEvaluating gates the "View my report" button until
  // the report is generated; the ref keeps the one-shot trigger idempotent.
  const [timedOut, setTimedOut] = useState(false);
  // CSM-S06: true when the timeout screen was triggered by a faculty force-close (before the
  // case's end_time), false for a genuine timer expiry. Drives which end screen renders.
  const [closedByFaculty, setClosedByFaculty] = useState(false);
  const [timeoutEvaluating, setTimeoutEvaluating] = useState(false);
  const timedOutRef = useRef(false);
  // Faculty-close · Rule 1: the student never started (pending, no conversation) AND faculty
  // closed the assessment → a static "Assessment closed" screen (lock, no report, no APIs).
  // Set from the create_conversation faculty_closed response and from is_faculty_closed on load.
  const [facultyClosedBlocked, setFacultyClosedBlocked] = useState(false);
  // Individual AI credits exhausted → show the no-credits view with a manual Submit button
  // (IOS_007 — no auto-submit). This one-shot ref only guards the "already evaluated → route"
  // effect below so it doesn't loop.
  const noCreditRef = useRef(false);
  // Individual credits remaining (live override → gd → null when unknown). Only treat as
  // "no credits" once we actually know the count and the phase even has AI credits.
  const iRemaining = liveCredits.individual ?? iCredit?.remaining ?? null;
  const iNoCredits = (iCredit?.limit ?? 0) > 0 && iRemaining != null && iRemaining <= 0;
  // #34: group AI credits remaining, as far as we actually KNOW it. The live realtime value wins;
  // without one, fall back to viewGroupDetails — but only a copy fetched during THIS visit
  // (isFetchedAfterMount), never the cached snapshot React Query serves instantly on entry.
  //
  // This used to be live-only, on the premise that the server replays the last `response` (with
  // its credit count) to every socket on subscribe. That was true of the old Socket.IO stack and
  // is NOT true of Centrifugo (a fresh subscription gets no history), so since the migration a
  // student who entered a group whose credits were already spent never had a live value at all:
  // no lock, "Ask AI" still selectable, and the facilitator shown "replying" to asks that could
  // never be answered — while web correctly disabled the chat.
  const gLeftKnown =
    liveCredits.group ?? (gdQ.isFetchedAfterMount ? (gCredit?.remaining ?? null) : null);

  const [gate, setGate] = useState<null | 'pre-group' | 'pre-final'>(null);

  const [briefOpen, setBriefOpen] = useState(false);
  const [transcript, setTranscript] = useState<null | 'individual' | 'group'>(null);
  const [confirmSubmit, setConfirmSubmit] = useState<null | 'individual' | 'group'>(null);
  const [repTab, setRepTab] = useState<'group' | 'individual'>('group');
  const [downloadingReport, setDownloadingReport] = useState(false);
  const iScrollRef = useRef<ScrollView>(null);
  // #8: true while the student is at the bottom of the chat (following along). Content changes
  // only auto-scroll while this is set; scrolling up to read clears it.
  const chatAtBottom = useRef(true);
  // Called on the student's OWN send — the one case that always jumps to the latest message.
  const followChat = (): void => {
    chatAtBottom.current = true;
    iScrollRef.current?.scrollToEnd({ animated: true });
    gScrollRef.current?.scrollToEnd({ animated: true });
  };
  const gScrollRef = useRef<ScrollView>(null);
  // Safety timer that releases the composer if the group AI reply never arrives over
  // the socket (so the input can't lock forever).
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  // #32 / #15: how many facilitator messages the chat held when the student asked. The typing
  // state ends as soon as the count grows — from ANY source (HTTP body, realtime, or a REST refetch).
  const aiCountAtSend = useRef(0);

  const selStartMs = parseDate(headCase?.selectionStartAt);
  const selEndMs = parseDate(headCase?.selectionEndAt);

  // Timer source depends on the screen:
  //  • picker (select): the SELECTION window — selection_deadline_start ("starts in")
  //    then selection_deadline_end ("closes in").
  //  • in-flow (Individual Chat / Group Phase Start Waiting / Group Chat / Group Phase
  //    Completed Waiting): start_time ("starts in") then end_time ("closes in").
  //
  // #9 / #10 / #39: the LIVE API value wins; the route param is only a fallback for before the
  // API has answered. The params are a snapshot the Activity Wall took at the moment the student
  // tapped, so they never learn about a faculty EXTENSION — and they used to take priority, which
  // is exactly why an extended end time wasn't reflected in the timer and the case still closed at
  // the old time. viewGroupDetails (time_info) and studentViewCaseStudies are re-fetched when the
  // notify channel's `schedule_updated` arrives, so preferring them makes an extension show up on
  // its own.
  const liveStartMs = parseDate(gd?.time_info?.start_time ?? (c ?? headCase)?.startAt);
  const liveEndMs = parseDate(gd?.time_info?.end_time ?? (c ?? headCase)?.endAt);
  const tStart =
    phase === 'select' ? (selStartMs ?? paramSelStartMs) : (liveStartMs ?? paramStartMs);
  const tEnd = phase === 'select' ? (selEndMs ?? paramSelEndMs) : (liveEndMs ?? paramEndMs);
  let timerLabel = 'closes in';
  let timerSecs = 0;
  if (tStart !== null && now < tStart) {
    timerLabel = 'starts in';
    timerSecs = Math.floor((tStart - now) / 1000);
  } else if (tEnd !== null) {
    timerSecs = Math.max(0, Math.floor((tEnd - now) / 1000));
  }

  // Picker info banner, driven by the same selection window (selection_deadline_*).
  const selectionBanner: { pre: string; bold: string; post: string } =
    selStartMs !== null && now < selStartMs
      ? {
          pre: 'Selection is not opened yet — you can pick the case study from ',
          bold: dateTimeLabel(headCase?.selectionStartAt),
          post: '. Your role is revealed when the case begins.',
        }
      : selEndMs !== null && now < selEndMs
        ? {
            pre: 'Selection is open — you can change your pick until ',
            bold: dateTimeLabel(headCase?.selectionEndAt),
            post: '. Your role is revealed when the case begins.',
          }
        : { pre: 'Your role is revealed when the case begins.', bold: '', post: '' };

  // Phase transition: fade + slide-in whenever the phase changes (a soft "swipe"
  // instead of an abrupt swap). RN Animated translateX is Fabric-safe here (same as
  // the SlideDrawer); the swap is hidden because opacity resets to 0 on change.
  const phaseAnim = useRef(new Animated.Value(1)).current;
  // Suppress the entrance animation for the initial select → brief → (resume target) load
  // sequence. Those are automatic loader→loader / loader→screen transitions; fading each
  // one in reads as "2–3 screens navigating" before the value loads. Keep the loader steady
  // until we settle on the first real screen, then animate user-driven phase changes.
  const settledRef = useRef(false);
  useEffect(() => {
    if (!settledRef.current) {
      phaseAnim.setValue(1); // no flash while loading/resuming
      if (phase !== 'select' && phase !== 'brief') settledRef.current = true;
      return;
    }
    phaseAnim.setValue(0);
    Animated.timing(phaseAnim, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [phase, phaseAnim]);

  // ── re-resolve the landing screen on EVERY focus (entry AND re-entry) ──
  // First-entry and re-entry must behave IDENTICALLY — the screen is a pure function of the
  // latest viewGroupDetails (spec). React Navigation can keep this screen mounted between
  // visits, so without this the phase from the previous visit would stick (or a stale
  // overlay would mask the re-resolved screen). We reset only NAVIGATION + transient OVERLAY
  // state — NOT the one-shot ACTION refs (timedOutRef / noCreditRef / evalTriggered /
  // groupStarting), so a submit/evaluation that already ran can never re-fire. The
  // dispatcher effects (skip-picker + resume) below then route from the freshly-refetched
  // data. goBack is the only navigation in this screen, so this fires exactly on
  // entry/re-entry — never mid-flow.
  useFocusEffect(
    useCallback(() => {
      setPhase('select');
      setTimedOut(false);
      setClosedByFaculty(false);
      setTimeoutEvaluating(false);
      setFacultyClosedBlocked(false);
      setIConcluded(false);
      setGConcluded(false);
      setGate(null);
      setConfirming(false);
      setProcessing(false);
      setPolling(false);
      setBriefOpen(false);
      setTranscript(null);
      setConfirmSubmit(null);
      preselected.current = false;
      settledRef.current = false;
      // #10: re-validate the deadline afresh on every visit. The once-per-deadline key would
      // otherwise survive a screen kept mounted between visits and skip the expiry check forever
      // if the first check was abandoned because the student had left.
      expiryCheckKey.current = null;
      // Only refetch the enabled query (picker window → studentViewCaseStudies; after the
      // deadline / allotted → viewGroupDetails), so gating is honored on re-entry too.
      if (detailEnabledRef.current) void detailQ.refetch();
      if (gdEnabledRef.current) void gdQ.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  // Faculty-close · Rule 1: block a NOT-STARTED student the moment we learn the assessment was
  // faculty-closed — on the picker (studentViewCaseStudies assignment.is_faculty_closed) or on
  // reopen/resume (viewGroupDetails is_faculty_closed + pending, no individual conversation).
  // Students who already started keep going; their close is handled in-flow (the dialogue close
  // flags / the socket `assessment_closed` event). Only sets true here — the focus effect resets it.
  useEffect(() => {
    // Decide the lock ONLY from a loaded viewGroupDetails. headCase.facultyClosed (from the
    // picker query) resolves BEFORE gd.members, so `me` / `alreadyEvaluated` are still empty in
    // that window — locking then strands a student who has, in fact, already completed and has a
    // renderable report. Wait for members before judging.
    // EXCEPT on the picker: inside the selection window the case hasn't started, so nobody can
    // have started or completed it, and viewGroupDetails is never loaded there — waiting for its
    // members meant a faculty close never locked the picker (the student could still pick a case).
    if (!gd?.members?.length) {
      if (pickerActive && headCase?.facultyClosed === true) setFacultyClosedBlocked(true);
      return;
    }
    const hasStarted =
      me?.individual_conversation?.exists === true ||
      (!!me?.assignment_status && me.assignment_status !== 'pending') ||
      ['individual', 'ireport', 'group', 'greport', 'soloreport'].includes(phase);
    const closed = gd?.is_faculty_closed === true || headCase?.facultyClosed === true;
    // A completed/graded case is closed BECAUSE faculty released results — never lock it.
    // `alreadyEvaluated` (report/eval/rubric/completed) means a report is renderable, so the flow
    // must resume to the report instead of the "Assessment closed" screen. Two-way: a late report/
    // rubric signal clears a lock that an earlier stale snapshot set. (Bug #3)
    if (closed && !hasStarted && !alreadyEvaluated) setFacultyClosedBlocked(true);
    else if (alreadyEvaluated || hasStarted) setFacultyClosedBlocked(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gd, me, headCase, phase, pickerActive]);

  // On reconnect, re-pull viewGroupDetails so the latest messages/state load (a send
  // that happened — or was attempted — while offline is reconciled here).
  useEffect(() => {
    if (online && !wasOnline.current && phase !== 'select') void gdQ.refetch();
    wasOnline.current = online;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Track keyboard visibility to collapse the composer's bottom inset.
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));
    // Pin the chat to the bottom AFTER the keyboard has fully shown. Use the keyboard-controller
    // event (NOT RN's Keyboard) — it's synced with the KeyboardAvoidingView's reflow, so the
    // list has already shrunk to its shorter height when we scroll. RN's keyboardDidShow fires a
    // beat earlier (against the pre-reflow layout), leaving the newest messages hidden behind the
    // keyboard. One ref is null (inactive phase) → a harmless no-op.
    // #8: only when the student is already at the bottom. Tapping the input to type while
    // scrolled up to re-read an earlier message must NOT yank them back down.
    const didShow = KeyboardEvents.addListener('keyboardDidShow', () => {
      if (!chatAtBottom.current) return;
      iScrollRef.current?.scrollToEnd({ animated: true });
      gScrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => {
      show.remove();
      hide.remove();
      didShow.remove();
    };
  }, []);

  // CS-25: no screenshots / screen recording while a chat (individual or group) is on screen.
  // Uses the exam-guard library's capture-block ON ITS OWN — <ExamSessionGuard> would also lock the
  // Android back button and run exam monitoring, which a chat must not do. Focus-scoped: released
  // when the chat phase ends or the screen loses focus/unmounts, so nothing else is affected.
  // ⚠️ PLATFORM: captures come out black on both — Android via FLAG_SECURE (official API); iOS via
  // the library's undocumented secure-container technique (native; verify on a real device, not
  // the Simulator's own screenshot).
  useFocusEffect(
    useCallback(() => {
      if (phase !== 'individual' && phase !== 'group') return undefined;
      setScreenCaptureBlocked(true);
      return () => setScreenCaptureBlocked(false);
    }, [phase]),
  );

  // ── 1s countdown tick (timer derives from start_date / expiry_date) ──
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // Keep the chat pinned to the latest message on new content. Keyboard-open scrolling is
  // handled by the keyboardDidShow listener above (it must wait for the post-animation
  // reflow, which these content-driven effects can't observe).
  //
  // #8: "pinned" now means FOLLOW, not force. New content only scrolls the list when the student
  // is already at the bottom (following along); if they've scrolled up to read an earlier message
  // it stays put. Sending a message is the one exception — it always jumps to the latest
  // (`followChat(true)` in sendI/sendG), exactly as QA asked.
  useEffect(() => {
    if (phase === 'individual' || phase === 'group') chatAtBottom.current = true; // fresh chat
  }, [phase]);
  useEffect(() => {
    if (chatAtBottom.current) iScrollRef.current?.scrollToEnd({ animated: true });
  }, [iMsgs, phase, aiTyping, iConcluded]);
  useEffect(() => {
    if (chatAtBottom.current) gScrollRef.current?.scrollToEnd({ animated: true });
  }, [gMsgs, phase, aiTyping, gConcluded]);

  // ── chat transcripts mirror viewGroupDetails (the canonical message source) ──
  const iConvMsgs = me?.individual_conversation?.messages;
  const gConvMsgs = gd?.group_conversation?.messages;
  // CS-STU-052 / 055 / 062: MERGE the refetched transcript over the local one (see
  // mergeTranscript) — replacing it wiped socket-appended and optimistic messages whenever a
  // refetch landed before the server had stored them.
  useEffect(() => {
    if (iConvMsgs?.length) {
      setIMsgs((prev) => mergeTranscript(adaptMessages(iConvMsgs, myName), prev));
    }
  }, [iConvMsgs, myName]);
  useEffect(() => {
    if (gConvMsgs?.length) {
      setGMsgs((prev) => mergeTranscript(adaptMessages(gConvMsgs, myName), prev));
    }
  }, [gConvMsgs, myName]);

  // ── group-phase realtime — socket replaces the recurring poll ──
  const clearTypingTimeout = (): void => {
    if (typingTimeout.current) {
      clearTimeout(typingTimeout.current);
      typingTimeout.current = null;
    }
  };

  // #32 / #15: end "Facilitator is typing…" the moment a new facilitator message is on screen,
  // wherever it came from. The group chat used to clear it ONLY on the realtime `response` event,
  // so when the reply was delivered by a REST refetch instead, the reply was visible yet Send stayed
  // locked until the 30s safety timer — the reported 30–40s dead composer. The same effect is what
  // releases the individual chat after a dropped connection once the reply is recovered.
  useEffect(() => {
    if (!aiTyping) return;
    const msgs = phase === 'group' ? gMsgs : iMsgs;
    if (countAi(msgs) > aiCountAtSend.current) {
      setAiTyping(false);
      clearTypingTimeout();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iMsgs, gMsgs, aiTyping, phase]);
  // Release any pending composer-lock timer on unmount.
  useEffect(
    () => () => {
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
    },
    [],
  );

  // Subscribe on every screen where the student can still ACT once their group exists: the phase-
  // start brief, Hang Tight, the individual chat, the group-phase waiting screen and the group chat
  // — solo included. With polling gone this channel is how those screens learn of a faculty close
  // (`assessment_closed`) the moment it happens, so nothing stays tappable after it. group_id is
  // shared by every member, so all members join the same channel and see each other's events; a
  // solo attempt still has its own group_id. (The picker has no group yet — no channel exists.)
  const socketGroupId =
    phase === 'brief' ||
    phase === 'hangtight' ||
    phase === 'individual' ||
    phase === 'ireport' ||
    phase === 'group'
      ? (gd?.group_id ?? null)
      : null;

  // Diagnostic: shows exactly which input decides the socket gate, so "no connection"
  // can be traced to a phase / isSolo / missing group_id rather than a socket fault.
  useEffect(() => {
    logger.debug('[cs-socket] gate', {
      phase,
      isSolo,
      'gd.group_id': gd?.group_id ?? null,
      socketGroupId,
      willConnect: socketGroupId != null,
    });
  }, [phase, isSolo, gd?.group_id, socketGroupId]);

  useCaseStudySocket(socketGroupId, {
    onGroupResponse: (data: GroupResponsePayload) => {
      // Group-chat traffic from teammates already in the group phase. Until THIS student reaches
      // the group phase (brief / Hang Tight / individual chat) it must not touch their screen —
      // e.g. the individual composer's typing release below — the group transcript is loaded
      // from viewGroupDetails when they enter the group.
      if (phase !== 'ireport' && phase !== 'group') return;
      // Content can arrive in `response` (AI replies) or `text` (member messages) — read both.
      logger.debug('debug log - data', { data });
      const text =
        (typeof data.response === 'string' && data.response.trim()) ||
        (typeof data.text === 'string' && data.text.trim()) ||
        '';
      // ai_involved === false ⇒ a member (teammate OR our own) message. Identify the sender
      // by student_id (reliable) and fall back to display name. The room broadcast includes
      // the sender: our OWN message goes through appendOwnEcho (#14 — confirms the optimistic
      // copy on this device, renders it when sent from another device); teammates' render.
      // A member message never touches the AI typing indicator or credits → return early.
      if (data.ai_involved === false) {
        const fromName = typeof data.name === 'string' ? data.name : '';
        const isOwn =
          typeof data.student_id === 'number'
            ? data.student_id === me?.student_id
            : fromName === myName;
        const who =
          fromName || members.find((m) => m.student_id === data.student_id)?.name || 'Teammate';
        if (text && isOwn) {
          setGMsgs((prev) => appendOwnEcho(prev, text, data.id));
        } else if (text) {
          setGMsgs((prev) =>
            appendUnique(prev, { from: 'member', who, text, id: data.id, at: Date.now() }),
          );
        }
        return;
      }
      // Otherwise it's the AI reply — append it and release the composer. Deduped: this same
      // payload is replayed whenever the socket re-subscribes (e.g. re-entering the chat),
      // and the REST transcript already carries it.
      if (text) {
        setGMsgs((prev) => appendUnique(prev, { from: 'ai', text, id: data.id, at: Date.now() }));
      }
      // Credits arrive as the `credits` object (string values) — remaining = limit − used.
      const limit = Number(data.credits?.group_credits_limit);
      const used = Number(data.credits?.group_credits_used);
      // Diagnostic: prints the id of the AI reply alongside the credit numbers we computed,
      // so a "count not reducing" report can be pinned to either a MISSING/repeated event
      // (same msgId, or no line at all for the 2nd send) or a bad computation.
      logger.debug('[cs-credits] group', {
        msgId: data.id,
        limit: data.credits?.group_credits_limit,
        used: data.credits?.group_credits_used,
        remaining: Number.isFinite(limit) && Number.isFinite(used) ? limit - used : 'NOT-APPLIED',
      });
      if (Number.isFinite(limit) && Number.isFinite(used)) {
        setLiveCredits((c) => ({ ...c, group: Math.max(0, limit - used) }));
      } else if (typeof data.remaining_credits === 'number') {
        // The migration handoff documents a flat `remaining_credits` on this payload instead
        // of the string-valued `credits` object. Which shape the migrated backend actually
        // sends is unconfirmed, so accept either — whichever arrives wins.
        setLiveCredits((c) => ({ ...c, group: Math.max(0, data.remaining_credits as number) }));
      }
      // CS-STU-004: the SAME payload also carries the individual counters (the socket sends
      // `used`, e.g. 4 of 10 — the chip must show the REMAINDER, 6/10). We were ignoring these,
      // so the individual chip stayed pinned at its limit during a group case study.
      const iLimit = Number(data.credits?.individual_credits_limit);
      const iUsed = Number(data.credits?.individual_credits_used);
      if (Number.isFinite(iLimit) && Number.isFinite(iUsed)) {
        setLiveCredits((c) => ({ ...c, individual: Math.max(0, iLimit - iUsed) }));
      }
      setAiTyping(false);
      clearTypingTimeout();
      // AI signalled the group dialogue is wrapping up → show the "Submit / Continue chat"
      // view (same as the individual is_conclusion path). This is in ADDITION to the
      // 1-credit trigger below; "Continue Chat" dismisses it and lets the student keep going.
      if (data.is_conclusion === true) {
        Keyboard.dismiss();
        setGConcluded(true);
      }
    },
    onGroupMessage: (raw: GroupMessagePayload) => {
      // A teammate's normal (non-AI) message: { student_id, text, group_id }. The room
      // broadcast includes the sender, so skip our OWN echo (already shown optimistically)
      // and render everyone else's. Identify the sender by student_id; resolve the display
      // name from the roster (the payload's `name` if present, else the member list).
      // Defensive: if the server ever wraps the payload in an array, unwrap the first item.
      if (phase !== 'ireport' && phase !== 'group') return; // group-chat traffic — see onGroupResponse
      const data = (Array.isArray(raw) ? raw[0] : raw) as GroupMessagePayload;
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text) return;
      const sid = data.student_id;
      if (typeof sid === 'number' && sid === me?.student_id) {
        // #14: our own message — confirm the optimistic copy, or render it if it was sent from
        // another device (web + mobile open at once).
        setGMsgs((prev) => appendOwnEcho(prev, text, data.id));
        return;
      }
      const who =
        (typeof data.name === 'string' && data.name) ||
        members.find((m) => m.student_id === sid)?.name ||
        'Teammate';
      setGMsgs((prev) =>
        appendUnique(prev, { from: 'member', who, text, id: data.id, at: Date.now() }),
      );
    },
    // CS-36: the seam hands us the full online list each time — just replace the set.
    onPresence: (ids: number[]) => setPresentIds(new Set(ids)),
    onMemberStatus: (data: MemberStatusPayload) => {
      // A faculty close has its own event (onAssessmentClosed below); this just tracks member
      // status. A close learned incidentally from the gd refetch below (is_faculty_closed) is
      // still picked up by the viewGroupDetails effect.
      // Patch the live status map straight from the event — the roster/gate read statusOf()
      // which keeps THIS value as the source of truth, even if the refetch below lags.
      if (typeof data.student_id === 'number' && typeof data.assignment_status === 'string') {
        const sid = data.student_id;
        const st = data.assignment_status;
        setSocketStatus((prev) => (prev[sid] === st ? prev : { ...prev, [sid]: st }));
      }
      // Still refetch for data the status event does NOT carry: individual/group
      // evaluations, the report URL, and group_conversation existence (drives the flow
      // advance to the report). Status itself stays socket-driven via statusOf().
      void gdQ.refetch();
    },
    // Dedicated `credits` event (Centrifugo) — plain numbers, unlike the string-valued block
    // that rides the `response` payload. `student_id` scopes the INDIVIDUAL counters to one
    // member, so another student's event must never overwrite our individual chip; the GROUP
    // counters are shared and always apply.
    onCredits: (data) => {
      const mine = typeof data.student_id === 'number' ? data.student_id === me?.student_id : true;
      const iLeft = Number(data.individual_remaining);
      const gLeft = Number(data.group_remaining);
      logger.debug('[cs-credits] credits event', {
        student_id: data.student_id,
        mine,
        individual_remaining: data.individual_remaining,
        group_remaining: data.group_remaining,
      });
      setLiveCredits((c) => ({
        individual: mine && Number.isFinite(iLeft) ? Math.max(0, iLeft) : c.individual,
        group: Number.isFinite(gLeft) ? Math.max(0, gLeft) : c.group,
      }));
    },
    // Faculty closed the case study. Web parity: force-submit whatever phase the student is in,
    // running the same submit → evaluate → report sequence as the dialogue-reply close flags.
    // triggerTimeout is one-shot (timedOutRef), so this never double-runs with those paths.
    onAssessmentClosed: (data: AssessmentClosedPayload) => {
      logger.debug('[cs-socket] assessment_closed', { phase, data });
      // Already finished this phase (or a close sequence is running) — just pick up the state.
      if (timedOutRef.current || currentPhaseDone) {
        void gdQ.refetch();
        return;
      }
      // Not started yet (phase-start brief / Hang Tight): lock the screen NOW (Rule 1 — "Assessment
      // closed", nothing to tap) rather than waiting for them to tap Start and be refused. The
      // not-started effect keeps the lock once the refetch confirms is_faculty_closed.
      if (
        (phase === 'brief' || phase === 'hangtight') &&
        me?.individual_conversation?.exists !== true &&
        !alreadyEvaluated
      ) {
        Keyboard.dismiss();
        setBriefOpen(false);
        setFacultyClosedBlocked(true);
        void gdQ.refetch();
        return;
      }
      if (phase === 'individual' || phase === 'group') {
        setAiTyping(false);
        clearTypingTimeout();
        triggerTimeout(phase, true);
        return;
      }
      // The waiting screen: nothing left to type, run the report sequence for its gate (group
      // mode — solo has no waiting screen). Same rule as the is_faculty_closed effect.
      if (phase === 'ireport' && !isSolo) {
        triggerTimeout('ireport', true);
        return;
      }
      void gdQ.refetch();
    },
    // Report ready (individual_report_generated / group_report_generated). Replaces the waiting
    // screen's poll: the refetch lands report_exists / the evaluations, and the resume + flow-
    // advance effects route to the report from there.
    onReportGenerated: (kind: string) => {
      logger.debug('[cs-socket] report generated — refetching', { kind });
      void gdQ.refetch();
    },
    // The stream missed publications (gap / unrecoverable reconnect) — viewGroupDetails is the
    // source of truth, so reconcile from it silently. Replaces the old per-connect refetch:
    // Centrifugo replays channel history automatically, so we only refetch when it tells us
    // recovery actually failed.
    onGap: () => void gdQ.refetch(),
  });

  // The student's personal `notify:` channel carries two case-study `live` events (outer
  // `type: 'live'`, the real discriminator in `payload.type`). The seam's onNotify only sees the
  // server-side (auto_channels) subscriptions the backend handed us, so no channel string is built
  // here. Both are filtered on `assignment_id` (a stale listener must never misfire). Listens while
  // this screen is focused.
  //  • `schedule_updated` (handoff §13.1) — a faculty edit to the SCHEDULE (start/end, selection
  //    window). A "go refetch" signal with no diff. Covers the screens the group channel can't: the
  //    picker and pre-start screens (no group yet) and a countdown that must re-sync mid-chat.
  //  • `case_slots_updated` (CS-21 live seat counts) — another student picked / changed a case. Its
  //    `slots` map ({ "<case_study_id>": remaining }) ALWAYS covers every case (one pick can shift
  //    other cases' caps), so it's applied straight into the cached studentViewCaseStudies list —
  //    no REST refetch. `case_study_id` (which pick triggered it) is informational and ignored. The
  //    picker's existing rule then decides full vs available: remaining <= 0 is full EXCEPT the
  //    student's own confirmed pick (they may hold its last slot) — same as the REST response.
  useFocusEffect(
    useCallback(
      () =>
        realtime.onNotify((e) => {
          if (e.type !== 'live') return;
          const p = (e.payload ?? {}) as {
            type?: unknown;
            assignment_id?: unknown;
            slots?: unknown;
          };
          if (p.type !== 'schedule_updated' && p.type !== 'case_slots_updated') return;
          // Both sides through Number(): the route param can arrive as a string at runtime.
          if (Number(p.assignment_id) !== Number(assignmentId)) {
            logger.debug(`[cs-socket] ${String(p.type)} for another assignment — ignored`, {
              got: p.assignment_id,
              open: assignmentId,
            });
            return;
          }
          if (p.type === 'case_slots_updated') {
            const slots = p.slots && typeof p.slots === 'object' ? p.slots : {};
            logger.debug('[cs-socket] case_slots_updated — applying', { assignmentId, slots });
            queryClient.setQueryData<CaseItem[]>(caseStudyKeys.detail(assignmentId), (prev) =>
              prev?.map((x) => {
                // Only the full/available state is live; a completed case is never touched.
                if (x.status === 'completed') return x;
                const left = Number((slots as Record<string, unknown>)[x.id]);
                return Number.isFinite(left) && left !== x.availableSlots
                  ? { ...x, availableSlots: left }
                  : x;
              }),
            );
            return;
          }
          logger.debug('[cs-socket] schedule_updated — refetching', { assignmentId });
          void detailQ.refetch();
          if (gdEnabledRef.current) void gdQ.refetch();
        }),
      // detailQ/gdQ.refetch and queryClient are stable; assignmentId is the only real input.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [assignmentId],
    ),
  );

  // When group AI credits run out, force the composer back to "Group" — the AI is no longer
  // available once credits hit zero. Driven by `gLeftKnown` (live count, else a THIS-visit
  // viewGroupDetails count — #34) so the cached entry snapshot can't knock the student off
  // "Ask AI" early, yet an already-exhausted group is still caught without a realtime event.
  useEffect(() => {
    if (phase === 'group' && gLeftKnown != null && gLeftKnown <= 0 && gRecipient === 'ai') {
      setGRecipient('group');
    }
  }, [phase, gLeftKnown, gRecipient]);

  // "Keep with group" on the group no-credits card: select Message team, hide the card, and
  // persist the choice so re-entry doesn't show it again.
  const keepWithGroup = (): void => {
    setGRecipient('group');
    setGroupNoCreditAck(true);
    storage.setBoolean(groupAckKey, true);
  };

  // Leaving the picker (window closed, focus reset, advance) closes any open details sheet so a
  // stale one never reappears on the next visit to 'select'.
  useEffect(() => {
    if (phase !== 'select') setDetailId(null);
  }, [phase]);

  // ── pre-select the case the server already marked as selected (is_selected === 1) ──
  useEffect(() => {
    if (preselected.current || phase !== 'select') return;
    const sel = cases.find((x) => x.selected);
    if (sel) {
      preselected.current = true;
      setCaseId(sel.id); // the confirmed case (the card highlight itself reads is_selected)
    }
  }, [cases, phase]);

  // ── skip the picker: faculty-allotted, or a students_choose case already selected ──
  // Once a case is selected (server is_selected === 1), don't show the picker again —
  // open its brief directly.
  useEffect(() => {
    // Legacy-only picker-skip. In newFlow, ALL select→next routing is handled by the
    // pre-start + resume effects (the picker is gated by the selection window, never by this
    // auto-advance), so it must not fire here.
    if (newFlow) return;
    // Self-limiting via `phase !== 'select'` — once we set phase to 'brief', the next run
    // of this effect bails. No ref guard needed (refs survive re-entry if the screen stays
    // mounted, which would short-circuit the dispatcher on the second visit).
    if (phase !== 'select' || cases.length === 0) return;
    const selected = cases.find((x) => x.selected);
    // Skip the picker if a case is selected OR the student already started (a group exists
    // in viewGroupDetails) — even when studentViewCaseStudies doesn't carry the is_selected
    // flag. Otherwise a chooser who's already finished the individual phase keeps seeing it.
    if (studentsChoose && !selected && !gd?.group_id) return; // genuine chooser → show picker
    // Already started WITH a resume target (ongoing chat / report / waiting) → let the resume
    // effect route straight to that screen. Skipping here avoids a select→brief→target race
    // (both effects setting phase) and the intermediate brief flash.
    if (gd?.group_id && resumeTarget()) return;
    // Prefer the case the group actually formed on (gd.case_study) so the brief/role match.
    const gdCaseId = gd?.case_study?.id != null ? String(gd.case_study.id) : null;
    setCaseId(gdCaseId ?? (selected ?? cases[0])?.id ?? null);
    setPhase('brief');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, cases, studentsChoose, gd]);

  // ── after selectCaseStudy: leave the picker once the group has formed ──
  useEffect(() => {
    if (confirming && gd?.group_id) {
      setConfirming(false);
      setPhase('brief'); // brief's resume/forming handling takes over
    }
  }, [confirming, gd]);

  // ── pre-start gate: Hang Tight / Group-forming until the case starts (newFlow only) ──
  // On the viewGroupDetails path (not the picker window), hold a pre-start screen while the
  // backend 202s (group forming / not yet started) OR the clock hasn't reached startTime.
  // The 1s tick + the one-shot start re-check below re-evaluate this, so it auto-advances to the
  // flow the moment the case starts — and re-resolves on every re-entry (focus resets phase→select).
  useEffect(() => {
    if (!newFlow) return;
    if (phase !== 'select' && phase !== 'hangtight' && phase !== 'groupforming') return;
    if (pickerActive) return; // chooser still inside the selection window → picker handles it
    if (!gd) return; // wait for the first viewGroupDetails result
    // Only route from data fetched THIS mount. On re-open, React Query serves the previously
    // cached (stale) gd instantly; routing on it would flash an intermediate screen (e.g. Hang
    // Tight) before the fresh fetch corrects it. Hold on `select` (loader) until fresh data.
    if (!gdQ.isFetchedAfterMount) return;
    // Live start first (a faculty reschedule lands in time_info), the tap-time param as fallback —
    // a 202 marker carries no time_info, so it falls back to the param there.
    const startMs = parseDate(gd.time_info?.start_time ?? undefined) ?? paramStartMs;
    const beforeStart = startMs !== null && now < startMs;
    const gd202 = gd.forming === true || gd.notStarted === true;
    if (beforeStart || gd202) {
      // "Groups are being formed" → group-forming screen; anything else (solo not-started,
      // or a group already formed but not yet started) → Hang Tight.
      const t: CasePhase = gd.forming === true ? 'groupforming' : 'hangtight';
      if (phase !== t) setPhase(t);
      return;
    }
    // Started AND real data is available → hand off to the flow. If the server implies a
    // resume target (ongoing chat / report / waiting), nudge to 'select' and let the resume
    // effect route there. Otherwise (nothing started yet) go straight to the Individual Phase
    // Start (brief) — the legacy picker-skip that used to do this is disabled in newFlow.
    if (resumeTarget()) {
      if (phase !== 'select') setPhase('select');
      return;
    }
    if (!caseId) {
      const gdCaseId = gd.case_study?.id != null ? String(gd.case_study.id) : null;
      setCaseId(gdCaseId ?? cases[0]?.id ?? null);
    }
    setPhase('brief');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newFlow, phase, pickerActive, gd, gdQ.isFetchedAfterMount, now, paramStartMs, caseId, cases]);

  // Pre-start screens (handoff §13.3): the case simply REACHING its start time publishes nothing
  // (no faculty action, no server cron), so re-fetch AT the start and then — only while the server
  // still answers "not started" — at the START_RECHECKS_MS offsets, then stop. Not a poll: it is
  // bounded and only ever runs around the start time. The offsets count from the start, or from
  // NOW when the student opens this screen after the start already passed (the server was still
  // saying "not started" on entry — previously nothing re-checked at all then). A faculty
  // reschedule arrives as `schedule_updated` (refetch → a new start → this re-arms).
  // ⚠️ "Groups are being formed" has NO socket signal on any platform (handoff §13.4): groups that
  // form after this window are picked up only on re-open or on returning to the foreground.
  const preStartMs = liveStartMs ?? paramStartMs;
  useEffect(() => {
    if (!appActive || (phase !== 'hangtight' && phase !== 'groupforming')) return undefined;
    if (preStartMs === null) return undefined;
    // setTimeout overflows past 2^31-1 ms (~24.8 days) and would fire at once; a start that far
    // out is re-armed on any later visit instead.
    if (preStartMs - Date.now() > 2_147_000_000) return undefined;
    const base = Math.max(preStartMs, Date.now());
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const check = (i: number): void => {
      const offset = START_RECHECKS_MS[i];
      if (offset === undefined) {
        logger.debug('[cs-start] still not started after the last re-check — stopping', {
          start: new Date(preStartMs).toISOString(),
        });
        return;
      }
      const delay = Math.max(0, base + offset - Date.now());
      timer = setTimeout(() => {
        void gdQ.refetch().then((res) => {
          if (cancelled) return;
          const d = res.data;
          const waiting = d?.notStarted === true || d?.forming === true;
          logger.debug('[cs-start] re-check', {
            attempt: i + 1,
            notStarted: d?.notStarted === true,
            forming: d?.forming === true,
            group_id: d?.group_id ?? null,
          });
          if (waiting) check(i + 1);
        });
      }, delay);
    };
    logger.debug('[cs-start] armed', {
      phase,
      start: new Date(preStartMs).toISOString(),
      firstCheckInMs: Math.max(0, base + (START_RECHECKS_MS[0] ?? 0) - Date.now()),
    });
    check(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, appActive, preStartMs]);

  // #39: the selection end has passed on our clock — re-fetch before letting the gate close (see
  // `selAwaitingRecheck`). Runs once per end value; the result records that value as checked.
  useEffect(() => {
    if (!selAwaitingRecheck || apiSelEndMs === null) return;
    const end = apiSelEndMs;
    void detailQ.refetch().finally(() => setSelCheckedEnd(end));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selAwaitingRecheck, apiSelEndMs]);

  // #29: catch up once when the app returns to the foreground — the realtime connection is closed
  // while backgrounded, so the notify channel (schedule_updated) and anything the group channel
  // couldn't recover were missed.
  const wasAppActive = useRef(appActive);
  useEffect(() => {
    if (appActive && !wasAppActive.current && phase !== 'select' && gdEnabledRef.current) {
      void gdQ.refetch();
    }
    wasAppActive.current = appActive;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appActive]);

  // The waiting and chat screens no longer poll viewGroupDetails (they used to every 15s / 8s).
  // An idle student — who produces no socraticDialogue reply to carry the close flag — now learns
  // of a faculty close from the socket `assessment_closed` event (CS-STU-050), of teammates
  // finishing from `status`, and of a report from `live` `*_report_generated`.
  //
  // `chatEnteredAt` records when the student entered the chat, so a close read from
  // viewGroupDetails (is_faculty_closed) is only ever acted on from data fetched AFTER that moment.
  // React Query serves a CACHED snapshot instantly on entry, and that snapshot carries its ORIGINAL
  // dataUpdatedAt — so it fails the gate and can never kick a student on open.
  useEffect(() => {
    if (phase === 'individual' || phase === 'group') chatEnteredAt.current = Date.now();
  }, [phase]);

  // ── resume: on entering a case, jump to the screen the server state implies ──
  // (runs once per case entry; manual back-navigation afterwards is respected).
  // Wait for a fetch THIS mount (isFetchedAfterMount) before deciding: on re-entry RQ
  // serves the previously-cached gd instantly, which can still say the conversation
  // doesn't exist — resuming on that stale snapshot would latch us on the launch screen
  // even though assignment_status is now "ongoing".
  useEffect(() => {
    // Resume effect — drives `phase` from select/brief to the right target based on the
    // latest viewGroupDetails. Runs from EITHER select OR brief (not just brief) so that
    // on re-entry, an already-started student jumps straight to their target screen
    // without a 'brief' loader in between. Self-limiting: once phase becomes the target,
    // the condition fails on the next run.
    // Normally only run from select/brief. One correction: a faculty close (or a completed case)
    // can leave us parked on the ireport waiting loader after the report became renderable — allow
    // a single re-route to it so the student isn't stuck on a spinner with nothing left to await.
    // (A normal group-wait keeps its screen: it is neither closed nor completed.)
    const ireportResolvedToReport =
      phase === 'ireport' &&
      alreadyEvaluated &&
      (gd?.is_faculty_closed === true || gd?.is_case_study_completed === true);
    if (phase !== 'select' && phase !== 'brief' && !ireportResolvedToReport) return;
    if (!gd?.group_id) return;
    // Decide only from data fetched THIS mount — never a stale cached snapshot served instantly
    // on re-open (which would latch us on the wrong screen for a frame before the fresh fetch).
    if (!gdQ.isFetchedAfterMount) return;
    const target = resumeTarget();
    if (!target) return; // nothing started → let auto-advance show the brief launch
    // Open the Individual tab when there's no GROUP report (individual-only faculty close) so the
    // student lands on their own rubric rather than the empty "group not completed" Group tab.
    if (target === 'greport') setRepTab(groupEval ? 'group' : 'individual');
    if (target === 'ireport') {
      // group_submitted / group_completed → Group Phase Submit Waiting (pre-final);
      // anything else (e.g. individual_completed before entering group) → Group Phase
      // Start Waiting (pre-group).
      const groupDone =
        me?.assignment_status === 'group_submitted' || me?.assignment_status === 'group_completed';
      setGate(groupDone ? 'pre-final' : 'pre-group');
    }
    // Make sure caseId is set so c/myRole resolve on the target screen.
    if (!caseId) {
      const gdCaseId = gd?.case_study?.id != null ? String(gd.case_study.id) : null;
      const selected = cases.find((x) => x.selected);
      setCaseId(gdCaseId ?? (selected ?? cases[0])?.id ?? null);
    }
    setPolling(true);
    setPhase(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gd, gdQ.isFetchedAfterMount, me, groupEval, caseId, cases]);

  // ── flow advance: the group report opens once group_evaluation lands ──
  useEffect(() => {
    if (polling && groupEval) {
      setGate(null);
      setRepTab('group');
      setPhase('greport');
      setPolling(false);
    }
  }, [polling, groupEval]);

  // Single chokepoint for generateReport — always pairs the call with a viewGroupDetails
  // refetch so the screen sees report.report_exists / report_url immediately afterwards
  // (and the rubric/download view can render). All paths (submit/no-credits/timeout/auto-
  // eval) must use this instead of calling caseStudyApi.generateReport directly.
  const generateReportAndSyncGd = async (body: {
    group_id?: number;
    student_id?: number;
    assignment_id?: number;
  }): Promise<void> => {
    try {
      await caseStudyApi.generateReport(body);
    } finally {
      await gdQ.refetch();
    }
  };

  // Once every member has submitted the group phase, evaluate + generate the report.
  useEffect(() => {
    if (!polling || !gd?.group_id || !groupSubmitted || groupEval || evalTriggered.current) return;
    const allGroupDone = members.length > 0 && members.every((m) => groupDone(m));
    if (!allGroupDone) return;
    evalTriggered.current = true;
    const gid = gd.group_id;
    void (async () => {
      await caseStudyApi.generateGroupEvaluation({ group_id: gid });
      await generateReportAndSyncGd({ group_id: gid });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polling, groupSubmitted, groupEval, members]);

  // ── case timed out / force-closed: run the full submit→evaluate→report sequence for the
  // mode + the phase the student was in, then viewGroupDetails (gdQ.refetch) before the
  // rubric. The exact ordered sequences:
  //   Solo (individual):    submit_individual → indEval → report
  //   Group · individual:   submit_individual → indEval → create_group → submit_group → grpEval → report
  //   Group · waiting (ireport): create_group → submit_group → grpEval → report
  //   Group · group chat:                                      grpEval → report
  const runTimeoutEval = async (timedOutPhase: CasePhase, byFaculty: boolean): Promise<void> => {
    const groupId = gd?.group_id;
    const sid = me?.student_id;
    const csId = gd?.case_study?.id;
    const convId = iConvId ?? me?.individual_conversation?.conversation_id ?? null;
    const individualAlreadyEvaluated = myIndividualEvaluated;
    const reportAlreadyExists = gd?.report?.report_exists === true;
    // Individual-only report (faculty close in the individual phase, or solo): generate it only if
    // the backend hasn't already. Group branches always regenerate — the report must include the
    // group evaluation produced just before it.
    const individualReport = async (): Promise<void> => {
      if (reportAlreadyExists) {
        await gdQ.refetch();
        return;
      }
      await generateReportAndSyncGd({ group_id: groupId as number });
    };
    if (!groupId) {
      setTimeoutEvaluating(false);
      return;
    }
    setTimeoutEvaluating(true);
    evalTriggered.current = true; // stop the other auto-eval effects from double-firing
    // Each step is guarded independently: on close the server may have already auto-concluded,
    // so submit can 400 ("already submitted") — swallow it and STILL run eval + report (the whole
    // point of this flow; a coarse try/catch would skip them). Order is preserved: eval before
    // report (generateReport reads the evaluation rubric).
    const submitIndividualThenEval = async (): Promise<void> => {
      if (convId) {
        try {
          await caseStudyApi.submitIndividual({ conversation_id: convId });
        } catch {
          /* already submitted/concluded — proceed to eval */
        }
      }
      // #23: skip if the individual phase is already evaluated — the backend does that itself on a
      // faculty close, and regenerating would be a redundant (slow, AI-backed) call.
      if (sid && !individualAlreadyEvaluated) {
        try {
          await caseStudyApi.generateIndividualEvaluation({ student_id: sid, group_id: groupId });
        } catch {
          /* proceed to report — the gd refetch reconciles */
        }
      }
    };
    const createSubmitGroup = async (): Promise<void> => {
      if (csId) {
        try {
          await caseStudyApi.createGroupConversation({ group_id: groupId, case_study_id: csId });
        } catch {
          /* group conversation may already exist — proceed to submit */
        }
      }
      try {
        await caseStudyApi.submitGroup({ group_id: groupId });
      } catch {
        /* already submitted — proceed to eval */
      }
    };
    const groupEvalThenReport = async (): Promise<void> => {
      try {
        await caseStudyApi.generateGroupEvaluation({ group_id: groupId });
      } catch {
        /* proceed to report — the gd refetch / report_generated event reconciles */
      }
      await generateReportAndSyncGd({ group_id: groupId });
    };
    try {
      if (byFaculty && !isSolo) {
        // ── FACULTY CLOSE (group mode) — complete ONLY the current phase, then the report.
        // No phase advancement: an individual-phase close never enters the group phase (its
        // Group report tab then shows the "not completed" empty state). Every branch ends with
        // generateReport; the Assessment Closed screen stays up until it responds, then the
        // report opens (auto-navigate).
        if (timedOutPhase === 'individual') {
          await submitIndividualThenEval(); // submit_individual → generateIndividualEvaluation
          await individualReport(); // generateReport (unless it already exists)
        } else if (timedOutPhase === 'group') {
          await caseStudyApi.submitGroup({ group_id: groupId }); // submit_group
          await groupEvalThenReport(); // generateGroupEvaluation → generateReport
        } else if (gate === 'pre-final') {
          // Group Phase Completed Waiting: group already submitted → evaluate + report.
          await groupEvalThenReport();
        } else {
          // Group Phase Start Waiting: individual done, group never happened → report only.
          await generateReportAndSyncGd({ group_id: groupId });
        }
      } else if (isSolo) {
        await submitIndividualThenEval();
        await individualReport();
      } else if (timedOutPhase === 'individual') {
        await submitIndividualThenEval();
        await createSubmitGroup();
        await groupEvalThenReport();
      } else if (timedOutPhase === 'group') {
        await groupEvalThenReport();
      } else {
        // group-phase waiting screen (ireport): the student never entered the group chat
        await createSubmitGroup();
        await groupEvalThenReport();
      }
    } catch {
      // ignore — re-entering the case re-runs from the resume target / re-fires here
    }
    await gdQ.refetch(); // viewGroupDetails — final refresh before the rubric
    setTimeoutEvaluating(false);
  };

  // One-shot entry into the time-out flow. Three things route here:
  //   • the local timer hitting zero (effect below),
  //   • the `assessment_closed` socket status in the group phase (faculty closed it), and
  //   • `force_submit: true` on a socraticDialogue reply in the individual phase.
  // All three show the Time Out UI and run the same mode/phase evaluation sequence.
  const triggerTimeout = (timedOutPhase: CasePhase, forceByFaculty = false): void => {
    if (timedOutRef.current) return;
    timedOutRef.current = true;
    groupStarting.current = true; // our sequence owns create_group_conversation now
    // CSM-S06: "Time's up" is ONLY for a genuine end_time expiry. Any trigger that fires
    // before end_time (the assessment_closed socket status or a force_submit reply) is a
    // faculty force-close → render the web-parity "Assessment closed" screen instead.
    // forceByFaculty=true when the trigger is an explicit faculty-close signal (the socket
    // assessment_closed status, or the is_assessment_closed_by_faculty dialogue flag) — treat
    // it as a faculty close even if end_time has coincidentally passed.
    const byFaculty = forceByFaculty || !(tEnd !== null && Date.now() >= tEnd);
    setClosedByFaculty(byFaculty);
    setTimedOut(true);
    // Mark the eval as running up-front so the faculty-close auto-navigate effect (which fires
    // when timeoutEvaluating flips back to false) can't run in the gap before runTimeoutEval's
    // own setState lands.
    setTimeoutEvaluating(true);
    // Pass byFaculty explicitly — runTimeoutEval runs async and can't read the just-set state.
    void runTimeoutEval(timedOutPhase, byFaculty);
  };

  // Detect time-out while actively working. Fires once; shows the time-out screen and runs
  // the evaluation/report sequence in the background. Covers the individual chat, the group
  // chat, AND the group-phase waiting screen (ireport) — each gets its own API sequence in
  // runTimeoutEval. The screen navigates to the report only when the student taps "View my
  // report"; if they leave instead, resumeTarget() lands them on the report on re-entry.
  useEffect(() => {
    if (tEnd === null || timerSecs > 0) return;
    if (phase !== 'individual' && phase !== 'group' && phase !== 'ireport') return;
    // "Time's up" is for a LIVE expiry only — the timer running out WHILE the student is
    // attempting. On re-entry to a case that already carries an evaluation/report, the timer is
    // (of course) still expired, so this used to re-fire on EVERY open and hijack the screen.
    // viewGroupDetails is the source of truth: when it already has the result, resumeTarget()
    // routes straight to the report and this must stand down. An expired case with NO evaluation
    // yet still triggers here — that's the recovery path this effect exists for.
    if (currentPhaseDone || timedOutRef.current) return; // #23: phase-aware, see currentPhaseDone
    // #10: never end the case on the LOCAL clock alone. The end time we hold is only as fresh as
    // the last viewGroupDetails fetch, and faculty can extend it at any moment — so re-fetch first
    // and only time out if the fresh end_time really has passed. An extension moves tEnd forward,
    // the countdown resumes, and this effect re-arms for the NEW end. Keyed on phase + end so it
    // runs once per deadline (a failed refetch keeps the old end → times out, and the server
    // enforces the real deadline anyway).
    const key = `${phase}:${tEnd}`;
    if (expiryCheckKey.current === key) return;
    expiryCheckKey.current = key;
    const checkedEnd = tEnd;
    const checkedPhase = phase;
    void gdQ.refetch().then((res) => {
      if (timedOutRef.current || phaseRef.current !== checkedPhase) return;
      const freshEnd = parseDate(res.data?.time_info?.end_time ?? undefined);
      if (freshEnd !== null && freshEnd > checkedEnd && Date.now() < freshEnd) {
        logger.debug('[cs-timer] end time was extended — not timing out', {
          was: checkedEnd,
          now: freshEnd,
        });
        return;
      }
      // #23 / #24: a faculty close also pulls the end time forward to "now", so this expiry
      // path is often how a close is detected — pass the fresh flag so it shows "Assessment
      // closed" (and auto-opens the report) rather than "Time's up".
      triggerTimeout(checkedPhase, res.data?.is_faculty_closed === true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerSecs, phase, tEnd, currentPhaseDone]);

  const viewTimeoutReport = (): void => {
    setTimedOut(false);
    setPolling(false);
    if (isSolo) {
      setPhase('soloreport');
    } else {
      // When there's no group report (individual-only faculty close), open the Individual tab so
      // the student sees their report rather than the empty "group not completed" Group tab.
      setRepTab(groupEval ? 'group' : 'individual');
      setPhase('greport');
    }
  };

  // Faculty force-close: no "View my report" button — navigate to the report automatically the
  // moment the evaluation/report sequence finishes (a genuine "Time's up" keeps the button).
  useEffect(() => {
    if (timedOut && closedByFaculty && !timeoutEvaluating) viewTimeoutReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timedOut, closedByFaculty, timeoutEvaluating]);

  // Faculty close learned from viewGroupDetails (revisit / reconnect / foreground / any event-driven
  // refetch) rather than the live `assessment_closed` event — e.g. a close that fired while the
  // app was backgrounded, past what the channel could recover.
  // Every screen the student can sit on ends the same way here: the waiting screen and an active
  // chat both run the close sequence (CS-STU-050). The timedOutRef guard makes this idempotent
  // with the live socket / dialogue-response paths, so they never double-run.
  useEffect(() => {
    if (gd?.is_faculty_closed !== true || timedOutRef.current) return;
    // Same rule as the expiry effect: once the CURRENT phase's result exists, resumeTarget() owns
    // the routing (→ report); re-running the close sequence would show "Assessment closed" on
    // re-entry. #23: phase-aware — `alreadyEvaluated` is always true in the group phase (the
    // individual result exists), which silently disabled this whole effect there.
    if (currentPhaseDone) return;
    // WAITING screen: nothing is left for the student to do, so run the report sequence for its
    // gate straight away (group mode only — solo has no waiting screen).
    if (phase === 'ireport') {
      if (!isSolo) triggerTimeout('ireport', true);
      return;
    }
    // CS-STU-050: an ACTIVE chat (individual, group, solo or not) auto-submits too, whenever a
    // fresh viewGroupDetails carries the close. The old comment's objection — "doing that on entry would kick them
    // the instant they open the chat, and would misfire if is_faculty_closed is stale" — is
    // answered by the freshness gate: we only act on a result that was fetched AFTER the student
    // entered this chat, so the close is real and current, never a leftover entry snapshot.
    // triggerTimeout runs the correct submit → evaluate → report sequence for the phase and shows
    // the "Assessment closed" screen until the report lands.
    if (phase === 'individual' || phase === 'group') {
      if (gdQ.dataUpdatedAt > chatEnteredAt.current) triggerTimeout(phase, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gd?.is_faculty_closed, phase, isSolo, gdQ.dataUpdatedAt, currentPhaseDone]);

  // ── individual AI credits ran out ──
  // IOS_007: DO NOT auto-submit. Matching web, the student must tap "Submit individual phase"
  // (rendered in the no-credits view) which runs doSubmitI() → submit_individual →
  // generateIndividualEvaluation → (solo: generateReport → report; group: ireport waiting).
  // On re-entry before they submit, resumeTarget() lands them back on the individual chat, which
  // re-shows this no-credits view + Submit button. This effect ONLY handles the case where the
  // phase was already evaluated server-side (rubric exists) — route to the result, no re-submit.
  useEffect(() => {
    if (noCreditRef.current || timedOutRef.current) return;
    if (phase !== 'individual' || !iNoCredits) return;
    noCreditRef.current = true;
    if (me?.your_rubric_exists) {
      if (isSolo) setPhase('soloreport');
      else {
        setGate('pre-group');
        setPhase('ireport');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, iNoCredits, me?.your_rubric_exists]);

  const roleColorFor = (name: string): Tone =>
    name === 'Priya R.' ? ORANGE : name === 'Arjun K.' ? TONE : TONE;

  // ── individual phase: create_conversation → conversation screen ──
  // Confirm a chosen case study (students_choose): POST selectCaseStudy, then stay on
  // the picker — the advance effect moves on once a group forms.
  // Surface a backend error (e.g. "Assignment has not started yet…") as an alert so the
  // student knows why an action didn't proceed. The message is in ApiError.details — a
  // string for in-body errors, or details.message for HTTP errors.
  const alertError = (e: unknown): void => {
    const d = normalizeError(e).details;
    const msg =
      typeof d === 'string' && d
        ? d
        : d && typeof d === 'object' && typeof (d as { message?: unknown }).message === 'string'
          ? (d as { message: string }).message
          : 'Something went wrong. Please try again.';
    showAlert(msg);
  };

  // Pick a case from the details sheet (students_choose): POST selectCaseStudy behind the global
  // blocking loader, then close the sheet.
  const doConfirm = async (id: string): Promise<void> => {
    setCaseId(id);
    setConfirming(true);
    showLoader('Selecting case…');
    try {
      await caseStudyApi.selectCaseStudy({
        assignment_id: assignmentId,
        case_study_id: Number(id),
        student_id: studentId,
      });
      setDetailId(null);
      if (newFlow) {
        // Selection-window flow: the case is only SELECTED now — the actual case study
        // starts after the selection deadline. Re-pull studentViewCaseStudies so is_selected
        // reflects the server, then STAY on the picker (the student can still change their
        // pick until the deadline). No group-formation poll here.
        await detailQ.refetch();
        setConfirming(false);
        const until = dateTimeLabel(headCase?.selectionEndAt);
        showToast(until ? `Case selected — you can change it until ${until}` : 'Case selected');
      } else {
        // Legacy entry: the group forms right after confirm. Look ONCE (the 3s × 20 poll that
        // used to wait here is gone — no polling); if it isn't formed yet, release the spinner
        // instead of hanging on it — reopening the case study picks the group up.
        setPolling(true);
        const res = await gdQ.refetch();
        if (!res.data?.group_id) {
          setConfirming(false);
          showAlert('Your group is still being formed. Please reopen the case study in a moment.');
        }
      }
    } catch (e) {
      setConfirming(false); // allow retry
      alertError(e);
    } finally {
      hideLoader();
    }
  };

  const startIndividual = async (): Promise<void> => {
    const groupId = gd?.group_id;
    const csId = gd?.case_study?.id;
    const roleId = me?.role?.id;
    if (!groupId || !csId) return;
    if (!isSolo && !roleId) return; // group requires a role
    setProcessing(true); // blocking loader while create_conversation is in flight
    try {
      const res = await caseStudyApi.createConversation({
        group_id: groupId,
        case_study_id: csId,
        role_id: isSolo ? -1 : (roleId as number), // solo has no role → sentinel -1
      });
      // Faculty-close · Rule 1: this student never started and faculty closed the assessment.
      // The API returns status 200 with no conversation (and the new is_assessment_closed_by_
      // faculty:1 flag) → show the Assessment Closed screen and stop. No conversation, no report
      // generation, no follow-up API calls. The not-started effect re-blocks this on revisit.
      if (
        res.is_assessment_closed_by_faculty === 1 ||
        res.assessment_closed === true ||
        res.conclusion_reason === 'faculty_closed' ||
        res.can_access === false
      ) {
        setFacultyClosedBlocked(true);
        return;
      }
      setIConvId(res.conversation_id ?? null);
      if (res.response) setIMsgs([{ from: 'ai', text: res.response }]);
      setPolling(true); // arm the flow-advance effects (report-open / group-eval gates)
      setPhase('individual');
      // No refetch: creating the conversation doesn't change group details, and gd is
      // already loaded. The individual chat is pure HTTP (reply in the response body).
    } catch (e) {
      // Stay on the launch screen and tell the student why (e.g. not started yet).
      alertError(e);
    } finally {
      setProcessing(false);
    }
  };

  const sendI = async (): Promise<void> => {
    const txt = iInput.trim();
    const convId = iConvId ?? me?.individual_conversation?.conversation_id ?? null;
    // One message per turn — block while the facilitator (AI) is still responding.
    if (!txt || !convId || aiTyping) return;
    // CS-STU-012: 3-word minimum (matches web). Toast instead of disabling send, so the
    // student sees WHY the message didn't go — and the draft is left intact to edit.
    if (wordCount(txt) < MIN_WORDS) {
      // IOS_003: anchor at the top so it clears the on-screen keyboard while typing.
      showToast(`Please enter at least ${MIN_WORDS} words`, { position: 'top' });
      return;
    }
    setIInput('');
    setIMsgs((m) => [...m, { from: 'student', text: txt, at: Date.now() }]); // optimistic
    followChat(); // #8: the student's own send always jumps to the latest message
    aiCountAtSend.current = countAi(iMsgs);
    setAiTyping(true); // show "Typing…" until the AI reply returns in the response body
    // #15: set when the connection dropped mid-request — the reply may still be generated
    // server-side, so the typing state is kept alive until it turns up (see the catch below).
    let awaitingAfterDrop = false;
    try {
      // Individual phase is pure HTTP — the AI reply (and updated credits) come back in
      // the response body, so no poll/refetch is needed.
      const res = await caseStudyApi.individualDialogue({ conversation_id: convId, message: txt });
      // Faculty closed the assessment mid-chat (new close-assessment flow): the reply carries
      // is_assessment_closed_by_faculty:1. Do NOT append the AI reply — force-submit now
      // (submit_individual → generateIndividualEvaluation → generateReport) and show the
      // Assessment Closed screen until the report lands, then auto-navigate to the report.
      // forceByFaculty=true makes it the faculty-close ("Assessment closed", auto-nav) screen.
      if (res.is_assessment_closed_by_faculty === 1) {
        setAiTyping(false);
        triggerTimeout('individual', true);
        return;
      }
      const reply = typeof res.response === 'string' ? res.response.trim() : '';
      if (reply) setIMsgs((m) => [...m, { from: 'ai', text: reply }]);
      // Credits: prefer a flat number, else compute from the `credits` object (limit − used).
      if (typeof res.remaining_credits === 'number') {
        setLiveCredits((c) => ({ ...c, individual: res.remaining_credits as number }));
      } else {
        const limit = Number(res.credits?.individual_credits_limit);
        const used = Number(res.credits?.individual_credits_used);
        if (Number.isFinite(limit) && Number.isFinite(used)) {
          setLiveCredits((c) => ({ ...c, individual: Math.max(0, limit - used) }));
        }
      }
      // Faculty closed the case study (or the timer ended) → the backend force-submits and
      // flags it here. Show the Time Out UI and run the right evaluation/report sequence:
      // solo → individual + report; group → individual + group + report. The report opens
      // when the student taps "View my report" (solo lands on their rubric).
      if (res.force_submit === true || res.assessment_closed === true) {
        setAiTyping(false);
        triggerTimeout('individual');
      } else if (res.is_conclusion === true) {
        // AI signalled the dialogue is wrapping up → show the "Submit / Continue chat" view.
        setAiTyping(false);
        Keyboard.dismiss();
        setIConcluded(true);
      }
    } catch (e) {
      const { kind } = normalizeError(e);
      if (kind === 'offline' || kind === 'network' || kind === 'timeout') {
        // #15: the connection dropped while the facilitator was replying. The message usually DID
        // reach the server, which goes on to generate and store the reply — but the reply only ever
        // came back in THIS response body, so it was lost and never shown after reconnecting.
        // Instead of dropping it: keep the typing state, and let viewGroupDetails deliver it — the
        // individual reply is never published on the socket, so it's recovered by a refetch: now,
        // on reconnect, DROP_RECHECK_MS after the drop and once more at the end of the AI timeout
        // window (bounded re-checks — the chat no longer polls). The AI-arrival effect clears the
        // typing state (and these timers) the moment it lands. If nothing has arrived by the end,
        // release the composer and tell the student to resend.
        awaitingAfterDrop = true;
        clearTypingTimeout();
        typingTimeout.current = setTimeout(() => {
          void gdQ.refetch();
          typingTimeout.current = setTimeout(() => {
            void gdQ.refetch();
            typingTimeout.current = setTimeout(() => {
              setAiTyping(false);
              showToast("The facilitator's reply didn't arrive — please send your message again.", {
                position: 'top',
              });
            }, DROP_GRACE_MS);
          }, AI_REPLY_WAIT_MS - DROP_RECHECK_MS);
        }, DROP_RECHECK_MS);
        if (online) void gdQ.refetch();
      } else {
        alertError(e);
      }
    } finally {
      if (!awaitingAfterDrop) setAiTyping(false);
    }
  };

  // "Continue Chat" on the conclusion view. Purely local — no API call (matches iOS
  // CSMainVC.continueChat): dismiss the wrap-up prompt so the normal composer (input/send/
  // submit) re-appears and the student keeps chatting with the AI. The case timer is
  // server-driven (derives from viewGroupDetails end_time) and was never stopped, so it
  // simply keeps running — there's no local timer to restart.
  const continueChat = (): void => {
    setIConcluded(false);
  };

  // ── group phase: create_group_conversation → group chat screen ──
  const startGroup = async (): Promise<void> => {
    const groupId = gd?.group_id;
    const csId = gd?.case_study?.id;
    if (!groupId || !csId) return;
    if (groupStarting.current) return; // already creating/created — avoid a double call
    groupStarting.current = true;
    setProcessing(true); // blocking loader while create_group_conversation is in flight
    try {
      const res = await caseStudyApi.createGroupConversation({
        group_id: groupId,
        case_study_id: csId,
      });
      // Close-assessment flow: the create_group_conversation RESPONSE carries the close flag
      // (faculty close or expiry) at group entry — force-submit the group (submit_group → group
      // eval → report) instead of entering the chat, and show the Assessment Closed screen until
      // the report lands. groupStarting.current stays true (triggerTimeout owns it now).
      if (
        res.is_assessment_closed_by_faculty === 1 ||
        res.force_submit === true ||
        res.assessment_closed === true
      ) {
        setProcessing(false);
        triggerTimeout('group', true);
        return;
      }
      // CS-STU-054: APPEND the welcome, never replace the list. create_group_conversation returns
      // `initial_message` for an already-existing conversation too (is_new false), so overwriting
      // wiped a transcript the student had built on ANOTHER device — the reported "chatted on
      // Android, opened iOS, previous chats missing until I went back and re-entered".
      // CS-STU-053: appendUnique also drops the welcome when the transcript already carries it,
      // so re-entering the group phase can't stack a second copy.
      if (res.initial_message) {
        setGMsgs((m) => appendUnique(m, { from: 'ai', text: res.initial_message }));
      }
    } catch (e) {
      groupStarting.current = false; // failed — let the student retry via the button
      setProcessing(false);
      alertError(e);
      return;
    }
    // IOS_016: record that THIS student entered the group phase (via the "Enter group phase" tap),
    // so a revisit resumes straight to the group chat instead of the start screen.
    storage.setBoolean(enteredGroupKey, true);
    setEnteredGroup(true);
    setProcessing(false);
    setGate(null);
    setPhase('group');
    // No refetch: gd already has members/credits, and the group chat is now socket-driven
    // (AI replies + member status arrive over the socket).
  };

  // IOS_016: NO auto-advance into the group phase. Even once every member has finished their
  // individual phase, the student must explicitly tap "Enter group phase" on the Group-Phase-Start
  // screen (below). On revisit before that tap, resumeTarget() keeps them on that screen (it gates
  // 'group' behind the per-student `enteredGroup` flag / a 'group…' server status).

  const sendG = async (): Promise<void> => {
    const txt = gInput.trim();
    const groupId = gd?.group_id;
    // Block another send while an AI ask is still in flight (team messages set no
    // aiTyping, so they remain free to send).
    if (!txt || !groupId || aiTyping) return;
    // CS-STU-012: 3-word minimum (matches web) — same rule as the individual chat.
    if (wordCount(txt) < MIN_WORDS) {
      // IOS_003: anchor at the top so it clears the on-screen keyboard while typing.
      showToast(`Please enter at least ${MIN_WORDS} words`, { position: 'top' });
      return;
    }
    const aiOn = gRecipient === 'ai';
    setGInput('');
    setGMsgs((m) => [...m, { from: 'student', text: txt, at: Date.now() }]); // optimistic
    followChat(); // #8: the student's own send always jumps to the latest message
    if (aiOn) {
      aiCountAtSend.current = countAi(gMsgs);
      setAiTyping(true); // only the AI replies — teammate messages don't
      // The AI reply arrives over the socket `response` event (which clears aiTyping).
      // This timer is a safety net so the composer never locks if the socket misses it.
      clearTypingTimeout();
      typingTimeout.current = setTimeout(() => setAiTyping(false), 30000);
    }
    try {
      // Fire-and-confirm: the AI reply does NOT come back here — it's pushed to every
      // member over the socket. No refetch needed for the chat.
      const res = await caseStudyApi.groupDialogue({
        group_id: groupId,
        message: txt,
        ai_enabled: aiOn,
      });
      // Close-assessment flow: the group_dialogue RESPONSE carries the close flag (faculty close
      // or expiry) — this is the group-phase close channel, NOT the socket. Do NOT wait for the AI
      // reply; force-submit the group (submit_group → generateGroupEvaluation → generateReport) and
      // route to the report. byFaculty=true → the Assessment Closed screen + auto-navigate.
      if (
        res.is_assessment_closed_by_faculty === 1 ||
        res.force_submit === true ||
        res.assessment_closed === true
      ) {
        setAiTyping(false);
        clearTypingTimeout();
        triggerTimeout('group', true);
        return;
      }
    } catch (e) {
      const { kind } = normalizeError(e);
      // #15: a dropped connection usually still delivered the message, and the group AI reply is
      // pushed over the channel (replayed by recovery after a reconnect) regardless of this HTTP ack. So on a
      // connection error leave the typing state and its safety timer running — the AI-arrival
      // effect clears it when the reply lands. Any other failure is real: release and say so.
      const dropped = kind === 'offline' || kind === 'network' || kind === 'timeout';
      if (aiOn && !dropped) {
        setAiTyping(false);
        clearTypingTimeout();
      }
      if (!dropped) alertError(e);
    }
  };

  const doSubmitI = async (): Promise<void> => {
    setConfirmSubmit(null);
    setProcessing(true); // blocking loader until the eval (solo: report) responds
    const convId = iConvId ?? me?.individual_conversation?.conversation_id ?? null;
    const groupId = gd?.group_id;
    try {
      if (convId) await caseStudyApi.submitIndividual({ conversation_id: convId });
      if (me?.student_id && groupId) {
        await caseStudyApi.generateIndividualEvaluation({
          student_id: me.student_id,
          group_id: groupId,
        });
      }
      // Solo mode: there's no group phase — generate the report straight away.
      if (isSolo && groupId) {
        await generateReportAndSyncGd({ group_id: groupId });
      }
    } catch {
      // ignore; the refetch below reflects the authoritative submission state
    }
    await gdQ.refetch();
    if (isSolo) {
      setPhase('soloreport');
      setPolling(false); // solo flow ends at the report
    } else {
      setGate('pre-group');
      setPhase('ireport');
    }
    setProcessing(false);
  };

  const doSubmitG = async (): Promise<void> => {
    setConfirmSubmit(null);
    const groupId = gd?.group_id;
    if (!groupId) return;
    // Fallback for a race where the student taps "Submit group phase" in the same frame the
    // faculty-close socket event arrives (the socket handler normally auto-triggers first). Submit
    // → evaluate → report NOW (don't wait for teammates — that "pre-final" wait would never resolve
    // once faculty closed); the Assessment Closed screen holds until generateReport responds, then
    // navigates to the report. Idempotent with the socket path via the timedOutRef guard.
    if (gd?.is_faculty_closed === true) {
      triggerTimeout('group', true);
      return;
    }
    setProcessing(true); // blocking loader through submit → evaluate → report
    setGroupSubmitted(true);
    let evaluated = false;
    try {
      const res = await caseStudyApi.submitGroup({ group_id: groupId });
      // If everyone has already submitted, evaluate + generate the report now.
      const allIn = res.can_evaluate || res.group_status?.pending_members?.length === 0;
      if (allIn && !evalTriggered.current) {
        evalTriggered.current = true;
        evaluated = true;
        await caseStudyApi.generateGroupEvaluation({ group_id: groupId });
        await generateReportAndSyncGd({ group_id: groupId });
      }
    } catch {
      // ignore; the socket-driven effect retries the evaluation once all members submit
    }
    await gdQ.refetch();
    if (evaluated) {
      setRepTab('group');
      setPhase('greport'); // report ready → go straight to the group report
      setPolling(false);
    } else {
      setGate('pre-final'); // others still pending → waiting screen
      setPhase('ireport');
    }
    setProcessing(false);
  };

  // ── download the generated report PDF (viewGroupDetails → report.report_url) ──
  const downloadReport = async (): Promise<void> => {
    const url = gd?.report?.report_url;
    if (!url || downloadingReport) return;
    setDownloadingReport(true);
    try {
      const name = gd?.report?.report_name || gd?.report?.report_title || 'Case_Study_Report.pdf';
      const saved = await downloadReportFile(url, name);
      if (saved) showToast('Report Downloaded'); // skip the toast if the user cancelled
    } catch {
      showAlert('Could not download the report. Please try again.');
    } finally {
      setDownloadingReport(false);
    }
  };

  // The "Download report" button — shown on the report screens once report_exists is true.
  const renderDownloadReport = (): JSX.Element | null => {
    if (!gd?.report?.report_exists || !gd.report.report_url) return null;
    return (
      <View style={styles.dlRow}>
        <Touchable
          accessibilityLabel="Download report"
          // Guard a double-tap while a download is in flight, but keep the label/look static —
          // the download runs silently and the "Report Downloaded" toast confirms completion.
          disabled={downloadingReport}
          onPress={() => void downloadReport()}
          style={styles.dlBtn}
        >
          <Icon.arrowDown size={15} color={TONE.solid} />
          <Text style={styles.dlBtnText}>Download report</Text>
          {/* #38: the format now lives INSIDE the one real button as a plain label. It used to be
              a separate bordered "PDF" tile beside it — styled exactly like a button but with no
              action, so students tapped it and nothing happened. */}
          <Text style={styles.dlFormat}>PDF</Text>
        </Touchable>
      </View>
    );
  };

  // ════════════ REPORT SUB-VIEWS ════════════
  // "Facilitator summary" — how many AI credits the student used in the individual phase.
  // #11: it only ever appeared on the group-phase WAITING screen, so the final Student Report (solo
  // report, and the Individual tab of the group report) had no credits summary while web does.
  // One renderer now serves all three; `tail` is the screen-specific closing line, if any. Only
  // rendered when there IS an individual evaluation, so it never sits under the empty state.
  const renderFacilitatorSummary = (tail?: string): JSX.Element | null => {
    if (!rep?.dimensions) return null;
    return (
      <View style={styles.facNote}>
        <Icon.sparkles size={16} color={TONE.solid} style={{ marginTop: 1 }} />
        <Text style={styles.bodyInk}>
          <Text style={{ fontFamily: FONTS.sansBold }}>Facilitator summary. </Text>
          You justified your decisions well, using {iCredit?.used ?? 0} of {iCredit?.limit ?? 0} AI
          credits.{tail ? ` ${tail}` : ''}
        </Text>
      </View>
    );
  };

  const renderIndividualReport = (): JSX.Element | null => {
    // No individual evaluation for this student (e.g. a group case faculty-closed after the
    // group phase, where only the group report was generated) → `rep` carries just the group
    // data, so dimensions/rubric/strengths are absent. Show an empty state instead of crashing
    // on the missing fields (indexing `rep.dimensions[i]` on undefined throws).
    if (!rep || !rep.dimensions) {
      return (
        <View style={styles.groupEmptyWrap}>
          <View style={styles.groupEmptyIcon}>
            <Icon.docs size={24} color={T.mutedSoft} />
          </View>
          <Text style={styles.groupEmptyTitle}>You have not attempted this case study yet.</Text>
          <Text style={styles.groupEmptyBody}>
            Your individual report isn&apos;t available for this case study.
          </Text>
        </View>
      );
    }
    // IOS_009: contribution dimensions (labelled) — the web "Your contribution". Falls back to
    // the raw dimension_scores with the standard labels if the payload lacks key_contributions.
    const contribution =
      rep.contribution && rep.contribution.length
        ? rep.contribution
        : CONTRIBUTION_LABELS.map((label, i) => ({ label, value: rep.dimensions?.[i] ?? 0 }));
    return (
      <>
        {/* Hero: overall score + the Content Quality dimension's badge (IOS_004 / IOS_009), named
            exactly as the chart below names it — API name first, else the static list. */}
        <PerfHero
          score={rep.individualScore}
          label="Overall score"
          badge={
            rep.contentQuality != null
              ? `${rep.contentQualityLabel ?? CONTRIBUTION_LABELS[1]}: ${rep.contentQuality}`
              : undefined
          }
        />
        {/* IOS_008: Strengths — rendered whenever the evaluation carries them (same path both
            platforms). Missed points live in the findings blocks below. */}
        {rep.strengths.length ? (
          <CardList label="Strengths" items={rep.strengths} color={ST.success} icon="check" />
        ) : null}
        {rep.improve.length ? (
          <CardList
            label="Areas to improve"
            items={rep.improve}
            color={ORANGE.solid}
            icon="arrowUp"
          />
        ) : null}
        {/* Your contribution — legend + a vertical stacked bar + value list (web layout). */}
        <Card>
          <SecHead label="Your contribution" />
          <Text style={styles.contribSub}>
            How your participation broke down across the assessed dimensions.
          </Text>
          {/* Laid out like web's "Your contribution": a legend row, then the bar (a thin stripe per
              dimension even at 0) beside the values. */}
          <View style={styles.contribLegend}>
            {contribution.map((d, i) => (
              <View key={d.label} style={styles.contribLegendItem}>
                <View
                  style={[styles.contribSwatch, { backgroundColor: CONTRIB_TEAL[i] ?? TONE.solid }]}
                />
                <Text style={styles.contribLegendText}>{d.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.contribChartRow}>
            <View style={styles.contribBarCol}>
              <ContribStackBar
                values={contribution.map((d) => d.value)}
                colors={CONTRIB_TEAL}
                scale={contribution.reduce((t, d) => t + Math.max(0, d.value), 0)}
                stripe={CONTRIB_STRIPE}
              />
              <Text style={styles.contribBarCaption} numberOfLines={1}>
                You
              </Text>
            </View>
            <View style={styles.contribValueCol}>
              {contribution.map((d, i) => (
                <View key={d.label} style={styles.contribValueRow}>
                  <View style={styles.contribValueLeft}>
                    <View
                      style={[
                        styles.contribSwatch,
                        { backgroundColor: CONTRIB_TEAL[i] ?? TONE.solid },
                      ]}
                    />
                    <Text style={styles.contribValueLabel} numberOfLines={1}>
                      {d.label}
                    </Text>
                  </View>
                  <Text style={styles.contribValueNum}>{d.value}</Text>
                </View>
              ))}
            </View>
          </View>
        </Card>
        {/* Individual breakdown table — CRITERION | LEVEL | RATING (IOS_023). */}
        {rep.rubric.length ? (
          <Card>
            <SecHead label="Individual breakdown" />
            <RubricTable rows={rep.rubric} />
          </Card>
        ) : null}
        {/* Findings (completion analysis: Addressed / Missed Points) — IOS_008. */}
        {rep.findings?.map((f, i) => (
          <Card key={i}>
            <SecHead label={f.head} />
            {f.items.map((it, k) => (
              <View key={k} style={styles.listItem}>
                <Text style={{ color: TONE.solid }}>•</Text>
                <Text style={styles.listText}>{it}</Text>
              </View>
            ))}
          </Card>
        ))}
        {transcriptBtn('individual')}
      </>
    );
  };
  const renderGroupReport = (): JSX.Element | null => {
    // No group_evaluation → the group phase wasn't completed in the given time (timer expired /
    // faculty closed before the group finished), so no group report was generated. Show a
    // friendly empty state instead of a blank tab. (The Individual tab still shows their report.)
    if (!rep?.group) {
      return (
        <View style={styles.groupEmptyWrap}>
          <View style={styles.groupEmptyIcon}>
            <Icon.docs size={24} color={T.mutedSoft} />
          </View>
          <Text style={styles.groupEmptyTitle}>You have not attempted this case study yet.</Text>
          <Text style={styles.groupEmptyBody}>
            The group phase wasn&apos;t completed within the given time, so a group report
            couldn&apos;t be generated.
          </Text>
        </View>
      );
    }
    const g = rep.group;
    const labels = g.contributionLabels.length ? g.contributionLabels : CONTRIBUTION_LABELS;
    // The student first ("You"), then teammates in server order — web lists them the same way.
    const isMine = (name: string): boolean => name === 'You' || (!!myName && name === myName);
    const members = Object.entries(g.contributions).sort(
      ([a], [b]) => Number(isMine(b)) - Number(isMine(a)),
    );
    return (
      <>
        <PerfHero score={g.overall} label="Overall score" />
        {g.strengths.length ? (
          <CardList label="Strengths" items={g.strengths} color={ST.success} icon="check" />
        ) : null}
        {g.improve.length ? (
          <CardList
            label="Areas to improve"
            items={g.improve}
            color={ORANGE.solid}
            icon="arrowUp"
          />
        ) : null}
        {/* Key contributions — one vertical stacked bar per member (web layout) with the ordered
            counts beside each avatar tile. Max 3 members per row (4 → 2 + 2). */}
        {members.length ? (
          <Card>
            <SecHead label="Key contributions" />
            {/* Legend — one swatch per dimension (maps colour → label for the counts below). */}
            <View style={styles.contribLegend}>
              {labels.map((l, i) => (
                <View key={l} style={styles.contribLegendItem}>
                  <View
                    style={[
                      styles.contribSwatch,
                      { backgroundColor: CONTRIB_COLORS[i] ?? TONE.solid },
                    ]}
                  />
                  <Text style={styles.contribLegendText}>{l}</Text>
                </View>
              ))}
            </View>
            <KeyContributions
              members={members}
              labels={labels}
              colors={CONTRIB_COLORS}
              myName={myName}
              toneFor={(name, isMe) => (isMe ? TONE : roleColorFor(name))}
            />
          </Card>
        ) : null}
        {/* Critical breakdown table — CRITERION | LEVEL | RATING (IOS_023). */}
        {g.rubric.length ? (
          <Card>
            <SecHead label="Critical breakdown" />
            <RubricTable rows={g.rubric} />
          </Card>
        ) : null}
        {/* Key findings — Solution Highlights / Discussion Quality / Case Completion. */}
        {g.findings?.length ? (
          <Card>
            <SecHead label="Key findings" />
            <View style={{ gap: 12 }}>
              {g.findings.map((f, i) => (
                <View key={i}>
                  <Text style={styles.findingHead}>{f.head}</Text>
                  {f.items.map((it, k) => (
                    <View key={k} style={styles.listItem}>
                      <Text style={{ color: TONE.solid }}>•</Text>
                      <Text style={styles.listText}>{it}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </Card>
        ) : null}
        {transcriptBtn('group')}
      </>
    );
  };
  const transcriptBtn = (kind: 'individual' | 'group'): JSX.Element => (
    <Touchable
      accessibilityLabel={`View ${kind} conversation`}
      onPress={() => setTranscript(kind)}
      style={styles.transcriptBtn}
    >
      {kind === 'group' ? (
        <Icon.users size={15} color={T.muted} />
      ) : (
        <Icon.sparkles size={15} color={T.muted} />
      )}
      <Text style={styles.transcriptText}>View {kind}-phase conversation</Text>
    </Touchable>
  );

  // ════════════ SCENARIO ════════════
  // Case-study issues #4 / #5 — ONE renderer for the scenario, used by both the Case brief drawer
  // and the Individual-Phase-Start "Scenario" card, so the two can never disagree again (#5).
  //
  // Matches web: the Problem Statement as the scenario paragraph, then a "Background —" box holding
  // the case's KEY FACTS (#4). (Confirmed against a live studentViewCaseStudies payload — sections
  // "Context", "Problem Statement", "Key Facts", "Discussion Questions" — and web's scenario view,
  // which shows the paragraph AND the box.) A case with no Key Facts section falls back to the
  // narrative Context in the box, so it's never left empty. Either part is skipped when blank.
  const renderScenario = (): JSX.Element | null => {
    if (!c) return null;
    const background = c.background || c.context;
    return (
      <>
        {c.scenario ? <Text style={styles.bodyInk}>{c.scenario}</Text> : null}
        {background ? (
          <View style={styles.bgBox}>
            <Text style={styles.bodyMuted}>
              <Text style={{ color: T.ink, fontFamily: FONTS.sansSemibold }}>Background — </Text>
              {background}
            </Text>
          </View>
        ) : null}
      </>
    );
  };

  // The case's content sections, each under its own heading, in the API's order — CONTEXT,
  // PROBLEM STATEMENT, KEY FACTS … exactly like web's Case brief. A one-item section reads as a
  // paragraph, a multi-item one as a bullet list (web's KEY FACTS). Discussion Questions aren't
  // here — they're OBJECTIVES. Shared by the Case brief drawer AND the phase-start "Scenario"
  // card, so both show the same thing. null when the case has no sections (the caller falls back
  // to renderScenario's combined scenario + Background block).
  const renderBriefSections = (): JSX.Element[] | null =>
    c?.briefSections?.length
      ? c.briefSections.map((sec) => (
          <View key={sec.title}>
            <Text style={styles.eyebrow}>{sec.title.toUpperCase()}</Text>
            {sec.items.length === 1 ? (
              <Text style={styles.bodyInk}>{sec.items[0]}</Text>
            ) : (
              sec.items.map((it, i) => (
                <View key={i} style={styles.listItem}>
                  <Text style={{ color: TONE.solid }}>•</Text>
                  <Text style={styles.bodyInk}>{it}</Text>
                </View>
              ))
            )}
          </View>
        ))
      : null;

  // ════════════ OVERLAYS ════════════
  const briefDrawer = (
    <SlideDrawer open={!!(briefOpen && c && myRole)} onClose={() => setBriefOpen(false)}>
      {c && myRole ? (
        <>
          <View style={[styles.drawerHead, { paddingTop: insets.top + 14 }]}>
            <View style={styles.drawerIcon}>
              <Icon.docs size={15} color={TONE.solid} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.drawerTitle}>Case brief</Text>
              {/* The case title, single line, exactly like web's Case brief header. This used to be
                  "subject · bloom · diff N/5", but the case APIs don't send those, so it rendered as
                  an EMPTY line that still took its height — pushing "Case brief" up out of line with
                  the icon and leaving a visible gap under it. */}
              <Text style={styles.drawerSub} numberOfLines={1}>
                {c.title}
              </Text>
            </View>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setBriefOpen(false)}
              style={styles.closeBtn}
            >
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 15, paddingBottom: insets.bottom + 24 }}
          >
            <Text style={styles.briefTitle}>{c.title}</Text>
            {/* Section by section, like web's Case brief (see renderBriefSections). */}
            {renderBriefSections() ?? (
              <View>
                <Text style={styles.eyebrow}>THE SCENARIO</Text>
                {renderScenario()}
              </View>
            )}
            {showRoom && roomMembers.length > 0 ? (
              <View>
                <Text style={styles.eyebrow}>IN THE ROOM</Text>
                {roomMembers.map((m) => {
                  // ⚠️ TEMPORARY (per product request, CS-36): every teammate's dot is green. Live
                  // presence is fully wired — the seam's onPresence fills `_presentIds` and logs
                  // `SOCKET: 👥 PRESENCE snapshot` / `[cs-presence] online` — but on-device it left
                  // online teammates grey, and the cause (presence not enabled on the channel vs.
                  // user ids not matching student ids) isn't confirmed yet. To restore live dots:
                  // `const online = _presentIds.has(m.student_id);`
                  const online = true;
                  return (
                    <View key={m.student_id} style={styles.roomRow}>
                      <View>
                        <Avatar
                          initials={initialsOf(m.name)}
                          size={34}
                          tone={roleColorFor(m.name)}
                        />
                        <View
                          style={[
                            styles.presenceDot,
                            { backgroundColor: online ? ST.success : T.mutedSoft },
                          ]}
                        />
                      </View>
                      <View style={styles.flex1}>
                        <Text style={styles.roomName}>{m.name}</Text>
                        {m.role?.title ? (
                          <Text style={styles.roomRole} numberOfLines={2}>
                            {m.role.title}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {myRole.name ? (
              <View style={styles.roleBox}>
                <Text style={[styles.eyebrow, { color: TONE.ink }]}>YOUR ROLE</Text>
                <Text style={styles.roleName}>{myRole.name}</Text>
                {/* A role can carry tasks but no description (e.g. "Student") — skip the empty
                    line, and the tasks heading when there are no tasks. */}
                {myRole.persona ? <Text style={styles.bodyMuted}>{myRole.persona}</Text> : null}
                {myRole.tasks.length ? (
                  <Text style={[styles.eyebrow, { color: TONE.ink, marginTop: 9 }]}>
                    YOUR TASKS
                  </Text>
                ) : null}
                {myRole.tasks.map((t, i) => (
                  <View key={i} style={styles.listItem}>
                    <Text style={{ color: TONE.solid }}>•</Text>
                    <Text style={styles.bodyInk}>{t}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View>
              <Text style={styles.eyebrow}>OBJECTIVES</Text>
              {c.objectives.map((o, i) => (
                <View key={i} style={styles.listItem}>
                  <Icon.target size={14} color={TONE.solid} style={{ marginTop: 1 }} />
                  <Text style={styles.bodyMuted}>{o}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </>
      ) : null}
    </SlideDrawer>
  );

  const tMsgs = transcript === 'individual' ? iMsgs : transcript === 'group' ? gMsgs : [];
  const transcriptDrawer = (
    <SlideDrawer open={!!(transcript && c)} onClose={() => setTranscript(null)}>
      {transcript && c ? (
        <>
          <View style={[styles.drawerHead, { paddingTop: insets.top + 14 }]}>
            <View style={styles.drawerIcon}>
              {transcript === 'group' ? (
                <Icon.users size={15} color={TONE.solid} />
              ) : (
                <Icon.sparkles size={15} color={TONE.solid} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.drawerTitle}>
                {transcript === 'group' ? 'Group conversation' : 'Individual conversation'}
              </Text>
              <Text style={styles.drawerSub}>read-only · completed</Text>
            </View>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setTranscript(null)}
              style={styles.closeBtn}
            >
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 11, paddingBottom: insets.bottom + 24 }}
          >
            {tMsgs.length === 0 ? (
              <Text style={styles.emptyMsg}>No messages were exchanged.</Text>
            ) : (
              tMsgs.map((m, i) => (
                <MsgBubble
                  key={i}
                  m={m}
                  roleColorFor={roleColorFor}
                  showTime={transcript === 'group'}
                />
              ))
            )}
          </ScrollView>
        </>
      ) : null}
    </SlideDrawer>
  );

  const confirmModal = confirmSubmit ? (
    <View style={styles.modalOverlay}>
      {/* #16: tapping the dimmed area outside the card dismisses it (same as "Keep working"). A
          sibling BEHIND the card — not a wrapper — so taps on the card itself never close it. Same
          backdrop pattern as SlideDrawer. */}
      <Touchable
        accessibilityLabel="Dismiss"
        onPress={() => setConfirmSubmit(null)}
        style={StyleSheet.absoluteFill}
      >
        <View style={StyleSheet.absoluteFill} />
      </Touchable>
      <View style={styles.modalCard}>
        <View style={styles.modalIcon}>
          <Icon.check size={22} color={TONE.solid} />
        </View>
        <Text style={styles.modalTitle}>
          Submit {confirmSubmit === 'group' ? 'group' : 'individual'} phase?
        </Text>
        <Text style={styles.modalBody}>
          {confirmSubmit === 'group'
            ? 'This locks in the team’s discussion. Your reports open once everyone submits.'
            : isSolo
              ? 'This locks in your responses and generates your report.'
              : 'You’ll move to the group phase once your teammates finish. You can’t return to the individual chat.'}
        </Text>
        <PrimaryButton
          label={
            confirmSubmit === 'group'
              ? 'Submit group phase'
              : isSolo
                ? 'Submit & see report'
                : 'Submit individual phase'
          }
          height={46}
          onPress={() => void (confirmSubmit === 'group' ? doSubmitG() : doSubmitI())}
        />
        <Touchable
          accessibilityLabel="Keep working"
          onPress={() => setConfirmSubmit(null)}
          style={styles.keepBtn}
        >
          <Text style={styles.keepText}>Keep working</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  // Each phase returns its own screen; renderBody() picks one and the wrapper below
  // animates the transition between them.
  const renderBody = (): JSX.Element => {
    // ════════════ FACULTY CLOSED · NOT STARTED (Rule 1) ════════════
    // Static, read-only block for a student who never started once faculty closed the
    // assessment (create_conversation faculty_closed, or is_faculty_closed on load). No report,
    // no follow-up API calls — they simply cannot begin. Guarded by `!alreadyEvaluated` so a
    // completed student with a renderable report always falls through to their report phase, even
    // if the lock was momentarily set on a stale/empty snapshot.
    if (facultyClosedBlocked && !alreadyEvaluated) {
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader title="Assessment closed" onBack={onBack} />
          <View style={styles.timeoutWrap}>
            <View style={[styles.timeoutIcon, { backgroundColor: T.surfaceAlt }]}>
              <Icon.lock size={30} color={T.muted} />
            </View>
            <Text style={styles.timeoutTitle}>Assessment closed</Text>
            <Text style={styles.timeoutBody}>
              Your faculty has closed this assessment. You are no longer able to begin this case
              study.
            </Text>
          </View>
        </View>
      );
    }

    // ════════════ TIME'S UP ════════════
    // Shown over both modes the moment the case timer hits zero in an active phase. The
    // evaluation/report APIs are already running (runTimeoutEval); a genuine timeout waits for
    // the button tap, while a faculty force-close auto-navigates to the report (no button).
    if (timedOut) {
      const grp = phase === 'group';
      // CSM-S06: a faculty force-close (fired before end_time) shows the web-parity
      // "Assessment closed" screen; a genuine end_time expiry keeps the "Time's up" screen.
      const heading = closedByFaculty ? 'Assessment closed' : "Time's up";
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title={heading}
            subtitle={c ? `${c.title} · ${grp ? 'group' : 'individual'} phase` : undefined}
            onBack={onBack}
          />
          <View style={styles.timeoutWrap}>
            <View
              style={[
                styles.timeoutIcon,
                closedByFaculty ? { backgroundColor: T.surfaceAlt } : null,
              ]}
            >
              {closedByFaculty ? (
                <Icon.lock size={30} color={T.muted} />
              ) : (
                <Icon.clock size={30} color={ST.warning} />
              )}
            </View>
            <Text style={styles.timeoutTitle}>{heading}</Text>
            <Text style={styles.timeoutBody}>
              {closedByFaculty
                ? 'Faculty has ended this assessment. Your responses have been saved.'
                : `The case timer ran out, so your ${grp ? 'group' : 'individual'} phase was submitted automatically. Everything you contributed has been saved.`}
            </Text>
            <View style={styles.timeoutInfo}>
              <Text style={styles.timeoutInfoText}>
                {timeoutEvaluating
                  ? 'Generating your report — this takes a few seconds.'
                  : 'Your report is ready.'}
              </Text>
            </View>
            {/* Faculty force-close auto-navigates to the report when the sequence finishes, so
                no button is shown; a genuine "Time's up" keeps the manual "View my report". */}
            {closedByFaculty ? null : (
              <PrimaryButton
                label={timeoutEvaluating ? 'Preparing your report…' : 'View my report'}
                icon={timeoutEvaluating ? null : 'arrowRight'}
                disabled={timeoutEvaluating}
                loading={timeoutEvaluating}
                height={46}
                onPress={viewTimeoutReport}
              />
            )}
          </View>
        </View>
      );
    }

    // ════════════ PRE-START: GROUP FORMING ════════════
    // viewGroupDetails 202 "Groups are being formed" (before the case starts).
    if (phase === 'groupforming') {
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader title="Case study" onBack={onBack} />
          <View style={styles.formingFull}>
            <View style={styles.formingIcon}>
              <Icon.refresh size={26} color={TONE.solid} />
            </View>
            <Text style={styles.formingTitle}>Groups are being formed</Text>
          </View>
        </View>
      );
    }

    // ════════════ PRE-START: HANG TIGHT / SELECTION CLOSED ════════════
    // Case study selected/formed but not yet started → auto-advances to the Individual Phase
    // Start when the clock reaches start_time (see the pre-start gate). Matches the web
    // "Selection closed / opens automatically" screen (no manual refresh, no live countdown).
    if (phase === 'hangtight') {
      const openMs = liveStartMs ?? paramStartMs;
      const opensAt = openMs != null ? openAtLabel(openMs) : '';
      const hadSelection =
        paramSelEndMs !== null || parseDate((c ?? headCase)?.selectionEndAt) !== null;
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title="Case study"
            subtitle={headCase?.subject || undefined}
            onBack={onBack}
          />
          <View style={styles.hangWrap}>
            <View style={styles.hangIcon}>
              <SpinningRefresh size={28} color={TONE.solid} />
            </View>
            <Text style={styles.hangTitle}>
              {hadSelection ? 'Selection closed' : 'Hang tight!'}
            </Text>
            <Text style={styles.hangBody}>
              {hadSelection
                ? 'Case selection has closed. '
                : "Your case study hasn't started yet. "}
              {opensAt
                ? `The case study opens on ${opensAt}. `
                : 'The case study will open at its start time. '}
              This page will open it automatically — no need to refresh.
            </Text>
            <WaitingDots />
            <Text style={styles.hangAuto}>This page will update automatically</Text>
          </View>
        </View>
      );
    }

    // ════════════ SELECT ════════════
    if (phase === 'select') {
      // Whether to hold a loader instead of the picker chrome.
      const holdLoader = newFlow
        ? // newFlow: 'select' is EITHER the picker (window open) or a transient routing state
          // on the viewGroupDetails path. Show the picker as soon as the case list has
          // loaded — do NOT apply the legacy auto-advance holds (chooser-with-selection /
          // allotted), which never resolve here because the picker-skip effect is disabled in
          // newFlow, and would otherwise pin the loader forever (esp. on revisit once a case
          // is already selected).
          !pickerActive || detailQ.isLoading
        : // Legacy: hold while loading, or while about to auto-advance off 'select' (an
          // allotted case, or a chooser whose selection/group means we jump to the brief).
          // We deliberately do NOT block on `gdQ.isLoading` (viewGroupDetails errors+retries
          // on a fresh Start, which would leave Start on a blank loader for many seconds).
          detailQ.isLoading ||
          (!!gd?.group_id && resumeTarget() !== null) ||
          (!studentsChoose && cases.length > 0) ||
          (studentsChoose && (!!cases.find((x) => x.selected) || !!gd?.group_id));
      if (holdLoader) {
        // viewGroupDetails is silent (no global popup), so a FIRST load that failed with nothing to
        // fall back on must say so here — otherwise the student would sit on this loader forever.
        const gdFailedEmpty = gdEnabled && gdQ.isError && !gd;
        return (
          <View style={[styles.screen, { paddingTop: insets.top }]}>
            <PageHeader title="Case study" onBack={onBack} />
            {gdFailedEmpty ? (
              <ErrorState onRetry={() => void gdQ.refetch()} />
            ) : (
              <Loader label="Loading your case study…" />
            )}
          </View>
        );
      }

      const available = cases
        .filter((x) => x.status !== 'completed')
        // Pin the confirmed selection (student_selection.is_selected === 1) to the top.
        .sort((a, b) => Number(!!b.selected) - Number(!!a.selected));
      const completed = cases.filter((x) => x.status === 'completed');
      // CSM-S07: the case the server already has on record (student_selection). Its details sheet
      // shows a disabled "Your current pick" — the student changes it by picking a DIFFERENT case.
      const confirmedId = cases.find((x) => x.selected)?.id ?? null;
      // Selection can't begin until the selection window opens.
      const selectionNotOpen = selStartMs !== null && now < selStartMs;
      // Details sheet: the tapped case + its CTA. Completed cases are read-only (no button);
      // otherwise the button is disabled with the reason when the case can't be picked.
      const detailCase = cases.find((x) => x.id === detailId) ?? null;
      const detailAction = ((): {
        label: string;
        disabled: boolean;
        onPress: () => void;
      } | null => {
        if (!detailCase || detailCase.status === 'completed') return null;
        const pick = (): void => void doConfirm(detailCase.id);
        if (detailCase.id === confirmedId)
          return { label: 'Your current pick', disabled: true, onPress: pick };
        if (detailCase.availableSlots !== undefined && detailCase.availableSlots <= 0)
          return { label: 'No slots available', disabled: true, onPress: pick };
        if (selectionNotOpen) {
          const at = dateTimeLabel(headCase?.selectionStartAt);
          return {
            label: at ? `Selection opens ${at}` : 'Selection not open yet',
            disabled: true,
            onPress: pick,
          };
        }
        return { label: 'Pick this case', disabled: confirming, onPress: pick };
      })();
      const renderCard = (x: CaseItem, done: boolean): JSX.Element => {
        // SELECTED / "Your pick" marks only the case the SERVER has on record (is_selected) — a
        // tap merely opens the details sheet, it never selects. Legacy flow (no is_selected in
        // the window sense) highlights the case being confirmed while the group forms.
        const picked = newFlow ? !!x.selected : x.id === caseId;
        // No slots left (selection_info.available_slots === 0) → the case is full and can't be
        // picked. Guard on !x.selected so a case the student already confirmed never locks even
        // if its slots hit 0. (Assigned-case shape leaves availableSlots undefined → never full.)
        // `<= 0`, not `=== 0`: a live `case_slots_updated` count can arrive below zero.
        const soldOut =
          !done && x.availableSlots !== undefined && x.availableSlots <= 0 && !x.selected;
        // Every card opens its details sheet (even completed / full / not-yet-open ones — the
        // sheet explains why it can't be picked); only a pick in flight locks the list.
        const locked = confirming;
        // Fade genuinely unavailable cards (completed / window-closed / mid-confirm / full) — but
        // NOT the confirmed selection: it's the highlighted pick, so it stays full-opacity.
        const faded = done || selectionNotOpen || confirming || soldOut;
        return (
          <Touchable
            key={x.id}
            accessibilityLabel={x.title}
            disabled={locked}
            onPress={() => !locked && setDetailId(x.id)}
            style={[
              styles.caseCard,
              {
                borderColor: picked ? TONE.solid : T.line,
                opacity: faded ? (done ? 0.85 : 0.55) : 1,
              },
            ]}
          >
            <View style={styles.caseTags}>
              <Chip
                mono
                color={x.mode === 'solo' ? ORANGE.ink : TONE.ink}
                bg={x.mode === 'solo' ? ORANGE.soft : TONE.soft}
              >
                {x.mode === 'solo' ? 'Solo' : 'Group'}
              </Chip>
              {x.bloom ? <Chip mono>{x.bloom}</Chip> : null}
              {done ? (
                <View style={[styles.statusPill, { backgroundColor: ST.successSoft }]}>
                  <Icon.check size={10} color={ST.success} />
                  <Text style={[styles.statusText, { color: ST.success }]}>COMPLETED</Text>
                </View>
              ) : picked ? (
                <View style={[styles.statusPill, { backgroundColor: TONE.solid }]}>
                  <Icon.check size={10} color={inkOn(TONE.solid)} />
                  <Text style={[styles.statusText, { color: inkOn(TONE.solid) }]}>SELECTED</Text>
                </View>
              ) : soldOut ? (
                <Text style={styles.availText}>FULL</Text>
              ) : (
                <Text style={styles.availText}>AVAILABLE</Text>
              )}
            </View>
            <Text style={styles.caseTitle}>{x.title}</Text>
            <Text style={styles.caseSubject}>{x.subject}</Text>
            <Text style={styles.caseScenario} numberOfLines={2}>
              {x.scenario}
            </Text>
            <View style={styles.caseMeta}>
              {x.durationMins > 0 ? (
                <View style={styles.row2}>
                  <Icon.clock size={12} color={T.mutedSoft} />
                  <Text style={styles.metaMuted}>{x.durationMins}m</Text>
                </View>
              ) : null}
              {done ? (
                x.result ? (
                  <Text style={styles.pickRight}>
                    Indiv {x.result.individualScore} · Grp {x.result.groupScore}
                  </Text>
                ) : null
              ) : picked ? (
                <Text style={[styles.pickRight, { color: TONE.ink }]}>Your pick</Text>
              ) : soldOut ? (
                <Text style={styles.pickRight}>No slots available</Text>
              ) : (
                <View style={[styles.row2, styles.pickRightWrap]}>
                  <Text style={[styles.pickRight, { color: TONE.ink }]}>View details</Text>
                  <Icon.arrowRight size={12} color={TONE.solid} />
                </View>
              )}
            </View>
          </Touchable>
        );
      };
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title="Choose your case"
            subtitle={headCase?.subject || undefined}
            onBack={onBack}
            right={<TimerPill secs={timerSecs} label={timerLabel} />}
          />
          {detailQ.isError ? (
            <ErrorState onRetry={() => void detailQ.refetch()} />
          ) : (
            <ScrollView
              style={styles.flex1}
              contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
            >
              <View style={styles.infoBanner}>
                <Icon.clock size={15} color={TONE.solid} />
                <Text style={styles.infoText}>
                  {selectionBanner.pre}
                  {selectionBanner.bold ? (
                    <Text style={{ fontFamily: FONTS.sansBold }}>{selectionBanner.bold}</Text>
                  ) : null}
                  {selectionBanner.post}
                </Text>
              </View>
              <Text style={styles.groupLabel}>AVAILABLE · {available.length}</Text>
              <View style={{ gap: 12 }}>{available.map((x) => renderCard(x, false))}</View>
              {completed.length > 0 ? (
                <>
                  <Text style={[styles.groupLabel, { marginTop: 20 }]}>
                    COMPLETED · {completed.length}
                  </Text>
                  <View style={{ gap: 12 }}>{completed.map((x) => renderCard(x, true))}</View>
                </>
              ) : null}
            </ScrollView>
          )}
          {/* Legacy flow only: after a pick we wait here for the group to form — keep a visible
              "in progress" footer, since the sheet (and its button) has closed. */}
          {!newFlow && confirming ? (
            <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
              <PrimaryButton label="Confirming…" loading onPress={() => undefined} />
            </View>
          ) : null}
          <CaseDetailSheet item={detailCase} onClose={closeDetail} action={detailAction} />
        </View>
      );
    }

    // ════════════ BRIEF — pre-content states ════════════
    // These don't need the picked role/team, so they MUST come before the
    // (!c || !myRole) guard — the role isn't assigned while the group is forming.
    if (phase === 'brief') {
      if (gdQ.isError) {
        return (
          <View style={[styles.screen, { paddingTop: insets.top }]}>
            <PageHeader title="Case study" onBack={onBack} />
            <ErrorState onRetry={() => void gdQ.refetch()} />
          </View>
        );
      }
      // Groups still being formed → back arrow + centered "Groups are being formed".
      if (forming) {
        return (
          <View style={[styles.screen, { paddingTop: insets.top }]}>
            <PageHeader title="Case study" onBack={onBack} />
            <View style={styles.formingFull}>
              <View style={styles.formingIcon}>
                <Icon.refresh size={26} color={TONE.solid} />
              </View>
              <Text style={styles.formingTitle}>Groups are being formed</Text>
            </View>
          </View>
        );
      }
      // Hold a loader until viewGroupDetails has at least once produced data this mount
      // (cached counts — we don't block on the live refetch, otherwise a slow refetch leaves
      // the screen stuck on a loader even though gd is already available to resume from).
      // The resume effect runs the moment gd updates, so the loader only flashes briefly
      // before flipping to the actual resume target.
      // Hold a loader while gd is missing, or while we're about to jump to a resume target
      // (the resume effect fires immediately next; this just prevents a 1-frame flash of
      // the brief launch screen before the jump).
      if (!gd || !gdQ.isFetchedAfterMount || resumeTarget() !== null) {
        return (
          <View style={[styles.screen, { paddingTop: insets.top }]}>
            <PageHeader title="Case study" onBack={onBack} />
            <Loader />
          </View>
        );
      }
    }

    // Unexpected/transient state — never blank: header (back) + loader.
    if (!c || !myRole) {
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader title="Case study" onBack={onBack} />
          <Loader />
        </View>
      );
    }

    // ════════════ BRIEF ════════════
    if (phase === 'brief') {
      // IOS_002: the case-study open/close window shown next to the Group tile.
      const briefStartTime = dateTimeLabel(gd?.time_info?.start_time ?? c.startAt);
      const briefEndTime = dateTimeLabel(gd?.time_info?.end_time ?? c.endAt);
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader title={c.title} subtitle={c.subject || undefined} onBack={onBack} />
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}
          >
            <View style={styles.chipRow}>
              <Chip mono color={TONE.ink} bg={TONE.soft}>
                {/* CS-24: count the LIVE group (viewGroupDetails members, via teamList) — the
                    picker-list case a student-choose flow resolves to never carries a team, so
                    this read "Group of 0" until the screen was reopened. */}
                {c.mode === 'group' ? `Group of ${groupSize}` : 'Solo case'}
              </Chip>
              {c.bloom ? <Chip mono>{c.bloom}</Chip> : null}
              {c.durationMins > 0 ? <Chip mono>{c.durationMins} min</Chip> : null}
            </View>
            {/* IOS_002: show the case-study Start/End time next to the Group tile, matching web
                (which shows "Starts … · Ends …" above the brief). Prefer the live time_info from
                viewGroupDetails, falling back to the assignment window on the picked case. */}
            {briefStartTime || briefEndTime ? (
              <View style={styles.briefTimeRow}>
                {briefStartTime ? (
                  <View style={styles.briefTimePill}>
                    <Text style={styles.briefTimeLabel}>Starts</Text>
                    <Text style={styles.briefTimeValue}>{briefStartTime}</Text>
                  </View>
                ) : null}
                {briefEndTime ? (
                  <View style={[styles.briefTimePill, styles.briefTimePillEnd]}>
                    <Text style={styles.briefTimeLabel}>Ends</Text>
                    <Text style={styles.briefTimeValue}>{briefEndTime}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            <Card>
              {/* Same sections as the Case brief — CONTEXT, PROBLEM STATEMENT, KEY FACTS … — each
                  under its own heading, so the card carries no "Scenario" title of its own. */}
              <View style={styles.scenarioSections}>
                {renderBriefSections() ?? renderScenario()}
              </View>
            </Card>
            <Card>
              <SecHead label="Objectives" />
              <View style={{ gap: 7 }}>
                {c.objectives.map((o, i) => (
                  <View key={i} style={styles.listItem}>
                    <Icon.target size={14} color={TONE.solid} style={{ marginTop: 1 }} />
                    <Text style={styles.bodyMuted}>{o}</Text>
                  </View>
                ))}
              </View>
            </Card>
            {myRole.name ? (
              <View style={styles.roleBox}>
                <View style={styles.row2}>
                  <Icon.user size={15} color={TONE.solid} />
                  <Text style={[styles.eyebrow, { color: TONE.ink, marginBottom: 0 }]}>
                    YOUR ROLE
                  </Text>
                </View>
                <Text style={[styles.roleName, { marginTop: 8 }]}>{myRole.name}</Text>
                {myRole.persona ? <Text style={styles.bodyMuted}>{myRole.persona}</Text> : null}
                {myRole.tasks.length ? (
                  <Text style={[styles.eyebrow, { color: TONE.ink, marginTop: 10 }]}>
                    YOUR TASKS
                  </Text>
                ) : null}
                {myRole.tasks.map((t, i) => (
                  <View key={i} style={styles.listItem}>
                    <Text style={{ color: TONE.solid }}>•</Text>
                    <Text style={styles.bodyInk}>{t}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {c.mode === 'group' ? (
              <Card>
                <SecHead
                  label="Your team"
                  eyebrow={forming ? 'forming' : `${teamList.length} roles`}
                />
                {forming ? (
                  <View style={styles.teamForming}>
                    <Loader />
                    <Text style={styles.bodyMuted}>Groups are being formed…</Text>
                  </View>
                ) : (
                  teamList.map((g, i) => {
                    const col = g.me ? TONE : roleColorFor(g.name);
                    return (
                      <View
                        key={g.key}
                        style={[
                          styles.teamRow,
                          i < teamList.length - 1 ? styles.teamRowBorder : null,
                        ]}
                      >
                        <Avatar initials={initialsOf(g.name)} size={32} tone={col} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.teamName}>{g.me ? 'You' : g.name}</Text>
                          <Text style={styles.teamRole}>{g.role}</Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </Card>
            ) : null}
            {iCredit ? (
              <View style={styles.aiNote}>
                <Icon.sparkles size={15} color={TONE.solid} style={{ marginTop: 1 }} />
                <Text style={styles.bodyMuted}>
                  An AI facilitator plays the scenario in role. You have{' '}
                  <Text style={{ color: T.ink, fontFamily: FONTS.sansSemibold }}>
                    {iCredit.limit} AI replies
                  </Text>{' '}
                  in the individual phase
                  {c.mode === 'group' && gCredit ? ` and ${gCredit.limit} in the group phase` : ''}.
                </Text>
              </View>
            ) : null}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <PrimaryButton
              label={forming ? 'Groups are being formed…' : 'Start individual phase'}
              icon={forming ? null : 'play'}
              disabled={forming || !gd?.group_id}
              onPress={() => void startIndividual()}
            />
          </View>
        </View>
      );
    }

    // ════════════ INDIVIDUAL / GROUP CHAT ════════════
    if (phase === 'individual' || phase === 'group') {
      const isI = phase === 'individual';
      // AI-reply credits come from the current member's credits block (API).
      const credit = isI ? iCredit : gCredit;
      const cap = credit?.limit ?? 0;
      // Prefer the live override (dialogue body / socket) so credits update without a poll.
      const liveLeft = isI ? liveCredits.individual : liveCredits.group;
      const left = liveLeft ?? credit?.remaining ?? cap;
      // Group no-credits card + composer lock. #34: gated on `gLeftKnown` — the live count, else a
      // viewGroupDetails count fetched during THIS visit. The cached entry snapshot is still never
      // trusted (it was observed reading 0 while the student had 1, flashing "No AI credits
      // left"), but we can no longer require a live value: Centrifugo doesn't replay the last
      // credit count on subscribe, so an already-exhausted group would never have locked.
      const gNoCreditBlock = !isI && gLeftKnown != null && gLeftKnown <= 0 && !groupNoCreditAck;
      const msgs = isI ? iMsgs : gMsgs;
      // CS-STU-007: no empty submissions in the INDIVIDUAL phase — Submit stays disabled until
      // the student has actually chatted with the AI at least once. Keyed off a student message
      // in the transcript (not a credit counter), so a RESUMED attempt still counts: iMsgs is
      // rehydrated from individual_conversation.messages. The group phase is unchanged.
      const submitBlocked = isI && !msgs.some((m) => m.from === 'student');
      const input = isI ? iInput : gInput;
      const setInput = isI ? setIInput : setGInput;
      const send = isI ? sendI : sendG;
      // CSM-S-02: block paste in BOTH phases (this one input serves individual + group).
      // `contextMenuHidden` is unreliable on Android multiline (the long-press "paste" bubble
      // and the keyboard's own clipboard still fire), so also reject the paste here. Real typing
      // arrives a few chars at a time; the IME composing region legitimately reports multi-char
      // deltas per keystroke, so gate on "added a newline" OR "added a long run" rather than a
      // plain "grew by >1", which would wrongly block normal typing.
      const onChangeInput = (v: string): void => {
        const added = v.length - input.length;
        const addsLine = (v.match(/\n/g)?.length ?? 0) > (input.match(/\n/g)?.length ?? 0);
        // CS-STU-048: the length rules below only catch a LONG paste, so short clipboard text
        // slipped through. The primary detector is now a content match — a paste inserts a
        // contiguous run equal to the clipboard in one change, which typing / gesture-typing /
        // autocorrect never do — so a paste of any length is rejected. The length rules stay as
        // the fallback for when the cached clipboard is unavailable or stale.
        const clip = clipboardRef.current;
        const pastedClip = clip.length >= 2 && insertedRun(input, v).trim() === clip;
        if (pastedClip || (added > 1 && (addsLine || added >= PASTE_RUN))) {
          // IOS_003: top-anchored — fired while the keyboard is open.
          showToast('Pasting is disabled — type your answer', { position: 'top' });
          setPasteTick((n) => n + 1);
          return;
        }
        // CS-STU-060: punctuation and symbols pass through untouched; only emoji are stripped.
        const cleaned = v.replace(CS_EMOJI, '');
        setInput(cleaned.slice(0, CS_MAX));
      };
      return (
        <KeyboardAvoidingView
          style={[styles.screen, { paddingTop: insets.top }]}
          behavior="padding"
          keyboardVerticalOffset={0}
        >
          <View style={styles.chatHead}>
            <View style={styles.row2}>
              <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.chatBack}>
                <Icon.chevronLeft size={16} color={T.muted} />
              </Touchable>
              <View style={{ flex: 1, minWidth: 0 }}>
                {/* Group phase header: "Group phase · <group name>" over "collaborate to one
                    recommendation" (web's framing). The title must stay on ONE line — it shares the
                    row with the credit + timer pills, and a group name pushed it onto two — so it
                    shrinks to fit (down to 75%) instead of wrapping. adjustsFontSizeToFit works on
                    both iOS and Android. The role lives in "View case brief & your role" below. */}
                <Text
                  style={styles.chatTitle}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {isI
                    ? 'Individual phase'
                    : `Group phase${gd?.group_name ? ` · ${gd.group_name}` : ''}`}
                </Text>
                <Text style={styles.chatSub} numberOfLines={1}>
                  {isI
                    ? myRole.name
                      ? `you are ${myRole.name}`
                      : 'Solo case'
                    : 'collaborate to one recommendation'}
                </Text>
              </View>
              <CreditChip left={left} total={cap} />
              <TimerPill secs={timerSecs} />
            </View>
            <Touchable
              accessibilityLabel="View case brief"
              onPress={() => setBriefOpen(true)}
              style={styles.briefBtn}
            >
              <Icon.docs size={13} color={TONE.solid} />
              <Text style={styles.briefBtnText}>
                {myRole.name ? 'View case brief & your role' : 'View case brief'}
              </Text>
            </Touchable>
          </View>
          <ScrollView
            ref={isI ? iScrollRef : gScrollRef}
            contentContainerStyle={{ padding: 16, gap: 12 }}
            // #8: track whether the student is at (or within a message of) the bottom, so new
            // content only auto-scrolls while they're following the conversation.
            scrollEventThrottle={32}
            onScroll={(e) => {
              const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
              chatAtBottom.current =
                contentOffset.y + layoutMeasurement.height >= contentSize.height - CHAT_BOTTOM_SLOP;
            }}
            onContentSizeChange={() => {
              if (chatAtBottom.current) {
                (isI ? iScrollRef : gScrollRef).current?.scrollToEnd({ animated: true });
              }
            }}
          >
            {msgs.map((m, i) => (
              // #22 / #31: group chat shows send times, matching web.
              <MsgBubble key={i} m={m} roleColorFor={roleColorFor} showTime={!isI} />
            ))}
            {aiTyping ? <TypingBubble /> : null}
            {!isI && msgs.length > 0 ? (
              <Text style={styles.teammatesNote}>
                Your teammates are in the room ·{' '}
                {others.map((o) => o.name.split(' ')[0]).join(', ')}
              </Text>
            ) : null}
          </ScrollView>
          {processing ? null : isI && iNoCredits ? (
            // Individual phase · no credits → hide the input/send/submit. The phase is
            // auto-submitting: solo navigates to the report on its own; group shows
            // "Move to group phase" once the submit/eval finishes.
            <View
              style={[
                styles.inputArea,
                // Blend seamlessly with the chat view — the no-credits tile lives in the chat
                // window, so it shares the chat background AND drops the composer's top divider.
                {
                  backgroundColor: T.bg,
                  borderTopWidth: 0,
                  paddingBottom: keyboardOpen ? 10 : insets.bottom + 10,
                },
              ]}
            >
              <View style={styles.noCreditCard}>
                <View style={styles.noCreditRow}>
                  <Icon.sparkles size={15} color={ST.warning} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.noCreditTitle}>No credits left</Text>
                    <Text style={styles.noCreditSub}>
                      You&apos;ve used all {cap} AI replies. Submit your{' '}
                      {isSolo ? 'case study to see your report' : 'individual phase to continue'}.
                    </Text>
                  </View>
                </View>
              </View>
              {/* IOS_007 / IOS_015: no auto-submit — the student taps Submit, which runs the submit
                  API (doSubmitI: solo → report, group → the group-phase-start screen). */}
              <PrimaryButton
                label={isSolo ? 'Submit case study' : 'Submit individual phase'}
                icon="check"
                disabled={processing}
                loading={processing}
                height={46}
                onPress={() => void doSubmitI()}
              />
            </View>
          ) : (isI && iConcluded) || (!isI && gConcluded) ? (
            // Wrap-up view — swap the composer (input/send/submit hidden) for two buttons.
            // Individual: triggered by is_conclusion. Group chat: triggered by is_conclusion
            // (socket) or at 1 AI credit.
            // Same background as the Facilitator bubble (TONE.soft).
            <View
              style={[
                styles.concludeArea,
                { paddingBottom: keyboardOpen ? 10 : insets.bottom + 10 },
              ]}
            >
              <View style={styles.concludeBtnRow}>
                <Touchable
                  accessibilityLabel={isI ? 'Submit individual' : 'Submit group'}
                  onPress={() => void (isI ? doSubmitI() : doSubmitG())}
                  style={styles.concludePrimary}
                >
                  <Icon.check size={14} color={inkOn(TONE.solid)} />
                  <Text style={styles.concludePrimaryText}>
                    {isI ? 'Submit Individual' : 'Submit Group'}
                  </Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Continue chat"
                  onPress={isI ? continueChat : () => setGConcluded(false)}
                  style={styles.concludeSecondary}
                >
                  <Icon.sparkles size={14} color={TONE.solid} />
                  <Text style={styles.concludeSecondaryText}>Continue Chat</Text>
                </Touchable>
              </View>
            </View>
          ) : (
            <View
              style={[styles.inputArea, { paddingBottom: keyboardOpen ? 10 : insets.bottom + 10 }]}
            >
              {gNoCreditBlock ? (
                <View style={styles.noCreditCard}>
                  <View style={styles.noCreditRow}>
                    <Icon.sparkles size={15} color={ST.warning} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.noCreditTitle}>No AI credits left</Text>
                      <Text style={styles.noCreditSub}>
                        You&apos;ve used all {cap} group AI replies. Keep collaborating with your
                        team.
                      </Text>
                    </View>
                  </View>
                  <View style={styles.noCreditBtnRow}>
                    <Touchable
                      accessibilityLabel="Keep with group"
                      onPress={keepWithGroup}
                      style={styles.noCreditSecondary}
                    >
                      <Icon.users size={12} color={T.muted} />
                      <Text style={styles.noCreditSecondaryText}>Keep with group</Text>
                    </Touchable>
                  </View>
                </View>
              ) : null}
              {!isI ? (
                <View style={styles.recipientRow}>
                  {(
                    [
                      ['group', 'Group'],
                      ['ai', `Ask AI · ${left}`],
                    ] as const
                  ).map(([k, l]) => {
                    const on = gRecipient === k;
                    // AI credits exhausted → Ask AI facilitator is disabled.
                    const aiDisabled = k === 'ai' && left <= 0;
                    return (
                      <Touchable
                        key={k}
                        accessibilityLabel={l}
                        disabled={aiDisabled}
                        onPress={() => setGRecipient(k)}
                        style={[
                          styles.recipientBtn,
                          {
                            borderColor: on ? TONE.solid : T.line,
                            backgroundColor: on ? TONE.soft : T.surface,
                            opacity: aiDisabled ? 0.5 : 1,
                          },
                        ]}
                      >
                        {k === 'ai' ? (
                          <Icon.sparkles size={12} color={on ? TONE.solid : T.muted} />
                        ) : (
                          <Icon.users size={12} color={on ? TONE.solid : T.muted} />
                        )}
                        <Text style={[styles.recipientText, { color: on ? TONE.ink : T.muted }]}>
                          {l}
                        </Text>
                      </Touchable>
                    );
                  })}
                </View>
              ) : null}
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  // CSM-S-02: paste-guard (see onChangeInput) — the reliable cross-platform block.
                  onChangeText={onChangeInput}
                  maxLength={CS_MAX}
                  multiline
                  // CSM-S-02/S03: suppress keyboard suggestions/autofill on both platforms. iOS
                  // QuickType is removed by autoCorrect+spellCheck=false; the rest strip Android
                  // autofill and iOS content-type suggestions.
                  autoCorrect={false}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="none"
                  importantForAutofill="no"
                  textContentType="none"
                  // ⚠️ PLATFORM: Android Gboard may still show a prediction strip on a MULTILINE
                  // field regardless of these props; fully removing it needs the native
                  // TYPE_TEXT_FLAG_NO_SUGGESTIONS inputType (keeps multiline) —
                  // keyboardType="visible-password" also works but can render monospace / change
                  // Enter behaviour on some devices, so it's left out pending an on-device call.
                  // CSM-S-02: hide the cut/copy/paste context menu (works on iOS; Android is
                  // covered by the onChangeInput paste-guard above).
                  contextMenuHidden
                  // IOS_011: offline → disable the field too (the send button is already gated on
                  // `online`), so the student can't keep typing an answer that can't be sent.
                  editable={!aiTyping && !gNoCreditBlock && online}
                  placeholder={
                    !online
                      ? 'No internet connection…'
                      : aiTyping
                        ? 'Facilitator is responding…'
                        : isI
                          ? // #6: name the role, matching web ("Respond as the Student…"), so the
                            // prompt always refers to something the header actually shows.
                            myRole.name
                            ? `Respond as the ${myRole.name}…`
                            : 'Type your response…'
                          : gRecipient === 'ai'
                            ? 'Ask the facilitator…'
                            : 'Message your team…'
                  }
                  placeholderTextColor={T.mutedSoft}
                  style={[styles.textInput, gNoCreditBlock || !online ? { opacity: 0.5 } : null]}
                />
                <Touchable
                  accessibilityLabel="Send"
                  disabled={!input.trim() || !online || aiTyping || gNoCreditBlock}
                  onPress={() => void send()}
                  style={[
                    styles.sendBtn,
                    { opacity: input.trim() && online && !aiTyping && !gNoCreditBlock ? 1 : 0.5 },
                  ]}
                >
                  <Icon.arrowUp size={17} color={inkOn(TONE.solid)} />
                </Touchable>
              </View>
              <View style={styles.rowBetween}>
                <Touchable
                  accessibilityLabel={`Submit ${isI ? 'individual' : 'group'}`}
                  // Disable Submit while the AI reply is being fetched, mirroring the send button,
                  // and (CS-STU-007) until the individual phase has at least one student message.
                  disabled={aiTyping || submitBlocked}
                  onPress={() => setConfirmSubmit(isI ? 'individual' : 'group')}
                  style={[styles.submitChip, aiTyping || submitBlocked ? { opacity: 0.5 } : null]}
                >
                  <Icon.check size={13} color={TONE.solid} />
                  <Text style={styles.submitChipText}>Submit {isI ? 'individual' : 'group'}</Text>
                </Touchable>
                <Text
                  style={[
                    styles.charCount,
                    { color: input.length >= CS_MAX ? ST.danger : T.mutedSoft },
                  ]}
                >
                  {input.length}/{CS_MAX}
                </Text>
              </View>
            </View>
          )}
          {briefDrawer}
          {transcriptDrawer}
          {confirmModal}
        </KeyboardAvoidingView>
      );
    }

    // ════════════ SOLO REPORT ════════════
    if (phase === 'soloreport') {
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title="Your report"
            subtitle={myRole.name ? `${c.title} · ${myRole.name}` : c.title}
            onBack={onBack}
          />
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}>
            {renderIndividualReport()}
            {renderFacilitatorSummary()}
            {renderDownloadReport()}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <PrimaryButton label="Done" height={46} onPress={onBack} />
          </View>
          {transcriptDrawer}
        </View>
      );
    }

    // ════════════ INDIVIDUAL REPORT + GATE ════════════
    if (phase === 'ireport') {
      // Faculty closed: the status-driven effect is about to run the report sequence and flip to
      // the Assessment Closed screen. Hold the loader instead of painting the waiting screen for
      // a frame first (that one-frame flash is the "blink" on iOS). Once a report exists, resume
      // lands on greport instead, so we only reach here in the brief pre-report window.
      if (!isSolo && gd?.is_faculty_closed === true) {
        return (
          <View style={[styles.screen, { paddingTop: insets.top }]}>
            <PageHeader title="Case study" onBack={onBack} />
            {/* Faculty ended the case study while the student was in the group-phase wait: tell
                them what happened instead of showing a bare spinner (the report is being prepared
                and the screen flips to it automatically once ready). */}
            <Loader
              label={'The faculty ended this case study.\nPreparing your report…'}
              labelStyle={{ textAlign: 'center', paddingHorizontal: 24 }}
            />
          </View>
        );
      }
      const preGroup = gate === 'pre-group';
      // CS-24: the live group (teamList), not c.groupMembers — for a student-choose case that list
      // is always empty, which showed "x/0", a NaN progress bar and no teammate avatars.
      const total = teamList.length;
      const doneN = preGroup ? indivDoneCount : groupDoneCount;
      const ready = preGroup ? othersIndivDone : othersGroupDone;
      const pct = total > 0 ? Math.round((doneN / total) * 100) : 0;
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title="Your individual report"
            subtitle={myRole.name ? `${c.title} · ${myRole.name}` : c.title}
            onBack={onBack}
            // No countdown on the waiting/report gate: the prototype omits it here, and once the
            // individual report is on screen a live (or expired 00:00:00) end_time pill is stale.
          />
          {/* CS-STU-051: this screen has NO footer, so the scroll content runs to the very bottom
              of the window — without the safe-area inset the last card ("Facilitator summary")
              ended up under the home indicator / gesture bar and read as cut off. Every other
              report screen gets its clearance from its footer, which already adds insets.bottom. */}
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 13 }}
          >
            <View style={styles.gateCard}>
              <View style={styles.gateTop}>
                <View style={styles.gateIcon}>
                  {ready && preGroup ? (
                    <Icon.users size={18} color={TONE.solid} />
                  ) : (
                    // Continuously rotating refresh glyph — same spinner used on the "Hang tight"
                    // waiting screen, signalling the group report is still being finalized.
                    <SpinningRefresh size={17} color={TONE.solid} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gateTitle}>
                    {preGroup
                      ? ready
                        ? 'Your group is ready'
                        : 'Group phase opens when everyone finishes'
                      : ready
                        ? 'Everyone is in — opening group report'
                        : 'Finalizing your group report'}
                  </Text>
                  <Text style={styles.gateSub}>
                    {preGroup
                      ? 'Meanwhile, here is your individual report below.'
                      : 'Your group report opens automatically once every member submits.'}
                  </Text>
                </View>
                <Text style={styles.gateCount}>
                  {doneN}/{total}
                </Text>
              </View>
              <View style={{ marginVertical: 12 }}>
                <Bar value={pct} color={TONE.solid} height={7} />
              </View>
              <View style={styles.gateMembers}>
                {teamList.map((g) => {
                  const me = g.me;
                  const col = me ? TONE : roleColorFor(g.name);
                  const isDone = me || (preGroup ? iDone[g.name] : gDone[g.name]);
                  return (
                    <View key={g.key} style={styles.row2}>
                      <View>
                        <Avatar initials={initialsOf(g.name)} size={24} tone={col} />
                        <View
                          style={[
                            styles.memberDot,
                            { backgroundColor: isDone ? ST.success : ST.warning },
                          ]}
                        >
                          {isDone ? <Icon.check size={7} color="#fff" /> : null}
                        </View>
                      </View>
                      <Text style={styles.memberName}>{me ? 'You' : g.name.split(' ')[0]}</Text>
                    </View>
                  );
                })}
              </View>
              {preGroup ? (
                <View style={{ marginTop: 13 }}>
                  <PrimaryButton
                    label={ready ? 'Enter group phase' : 'Waiting for teammates…'}
                    icon={ready ? 'arrowRight' : null}
                    disabled={!ready}
                    height={42}
                    onPress={() => void startGroup()}
                  />
                </View>
              ) : null}
            </View>
            {renderIndividualReport()}
            {renderFacilitatorSummary(
              preGroup
                ? 'The group phase will test whether you can defend this and converge on one recommendation.'
                : 'Faculty will release final marks shortly.',
            )}
          </ScrollView>
          {transcriptDrawer}
        </View>
      );
    }

    // ════════════ GROUP REPORT (tabs) ════════════
    if (phase === 'greport') {
      return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
          <PageHeader
            title="Case report"
            subtitle={myRole.name ? `${c.title} · ${myRole.name}` : c.title}
            onBack={onBack}
          />
          <View style={styles.tabRow}>
            {(
              [
                ['group', 'Group'],
                ['individual', 'Individual'],
              ] as const
            ).map(([k, l]) => {
              const on = repTab === k;
              return (
                <Touchable
                  key={k}
                  accessibilityLabel={l}
                  onPress={() => setRepTab(k)}
                  style={[
                    styles.tab,
                    {
                      borderColor: on ? TONE.solid : T.line,
                      backgroundColor: on ? TONE.solid : T.surface,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: on ? inkOn(TONE.solid) : T.ink,
                      fontFamily: FONTS.sansSemibold,
                      fontSize: 13,
                    }}
                  >
                    {l}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}>
            {repTab === 'group' ? renderGroupReport() : renderIndividualReport()}
            {repTab === 'individual' ? renderFacilitatorSummary() : null}
            {/* The report PDF is the group report → only offer it on the Group tab, and only when
                a group report actually exists (hide it under the "nothing to show" empty state). */}
            {repTab === 'group' && rep?.group ? renderDownloadReport() : null}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <PrimaryButton label="Done" height={46} onPress={onBack} />
          </View>
          {transcriptDrawer}
        </View>
      );
    }

    return <View style={styles.screen} />;
  };

  return (
    <Animated.View
      style={[
        styles.flex1,
        {
          opacity: phaseAnim,
          transform: [
            { translateX: phaseAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
          ],
        },
      ]}
    >
      {renderBody()}
      {processing ? (
        <View style={styles.processingOverlay}>
          <Loader />
        </View>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250,248,244,0.6)', // dim scrim — content stays visible behind
  },
  teamForming: { alignItems: 'center', justifyContent: 'center', paddingVertical: 18, gap: 8 },
  formingFull: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  formingIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formingTitle: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: T.muted },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  listItem: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 4 },
  listText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  bodyInk: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 21 },
  bodyMuted: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 20 },
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  // select
  infoBanner: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 11,
    padding: 12,
    marginBottom: 16,
  },
  infoText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 18 },
  groupLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  caseCard: { backgroundColor: T.surface, borderWidth: 1.5, borderRadius: 15, padding: 15 },
  caseTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  statusPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  statusText: { fontFamily: FONTS.monoBold, fontSize: 9 },
  availText: { marginLeft: 'auto', fontFamily: FONTS.monoBold, fontSize: 9, color: T.mutedSoft },
  caseTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, lineHeight: 19 },
  caseSubject: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted, marginTop: 3 },
  caseScenario: { fontSize: 12.5, color: T.muted, marginTop: 7, lineHeight: 18 },
  caseMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  metaMuted: { fontSize: 11, color: T.mutedSoft },
  pickRight: { marginLeft: 'auto', fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  pickRightWrap: { marginLeft: 'auto' },
  // brief
  chipRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  // IOS_002: Start/End time pills shown next to the Group tile on the brief screen.
  briefTimeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  briefTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: ST.successSoft,
  },
  briefTimePillEnd: { backgroundColor: T.surfaceAlt },
  // IOS_002: match the "Group of N" chip text exactly (11 / mono) for BOTH the label and value.
  briefTimeLabel: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.ink,
  },
  briefTimeValue: { fontFamily: FONTS.mono, fontSize: 11, color: T.ink },
  roleBox: {
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}44`,
    borderRadius: 14,
    padding: 15,
  },
  roleName: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 7 },
  teamRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  teamName: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  teamRole: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  // "In the room" presence roster — avatar + online dot + name/role.
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 },
  roomName: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  roomRole: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 2 },
  // Sits on the avatar's bottom-right corner; the ring keeps it readable on any tone.
  presenceDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: T.surface,
  },
  aiNote: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
  },
  // chat
  chatHead: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  chatBack: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  chatSub: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  briefBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 34,
    marginTop: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: `${TONE.solid}55`,
    backgroundColor: TONE.soft,
  },
  briefBtnText: { fontFamily: FONTS.sansBold, fontSize: 12, color: TONE.ink },
  teammatesNote: { fontSize: 11, color: T.mutedSoft, textAlign: 'center', fontFamily: FONTS.mono },
  inputArea: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    gap: 8,
  },
  recipientRow: { flexDirection: 'row', gap: 7 },
  recipientBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
  },
  recipientText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5 },
  inputRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-end' },
  textInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: T.surface,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 9,
  },
  submitChipText: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: TONE.ink },
  charCount: { fontFamily: FONTS.monoBold, fontSize: 11 },
  // no-credits + continue-chat
  noCreditCard: {
    borderWidth: 1,
    borderColor: `${ST.warning}55`,
    backgroundColor: ST.warningSoft,
    borderRadius: 11,
    padding: 12,
  },
  noCreditRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  noCreditTitle: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  noCreditSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 17 },
  noCreditBtnRow: { flexDirection: 'row', gap: 7, marginTop: 9 },
  noCreditSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  noCreditSecondaryText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.ink },
  // is_conclusion "Submit / Continue chat" view (background matches the Facilitator bubble)
  concludeArea: { paddingHorizontal: 14, paddingTop: 12, backgroundColor: TONE.soft, gap: 8 },
  concludeBtnRow: { flexDirection: 'row', gap: 10 },
  concludePrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 11,
    backgroundColor: TONE.solid,
  },
  concludePrimaryText: { fontFamily: FONTS.sansBold, fontSize: 13, color: inkOn(TONE.solid) },
  concludeSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: T.surface,
  },
  concludeSecondaryText: { fontFamily: FONTS.sansBold, fontSize: 13, color: TONE.ink },
  // time's up
  timeoutWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  timeoutIcon: {
    width: 66,
    height: 66,
    borderRadius: 19,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  timeoutTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, textAlign: 'center' },
  timeoutBody: {
    fontSize: 13.5,
    color: T.muted,
    marginTop: 8,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 340,
  },
  timeoutInfo: {
    alignSelf: 'center',
    width: '100%',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginVertical: 18,
    maxWidth: 340,
  },
  timeoutInfoText: { fontSize: 12.5, color: T.ink, lineHeight: 18, textAlign: 'center' },
  // pre-start "Hang Tight" (waiting for start_time)
  hangWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hangIcon: {
    width: 66,
    height: 66,
    borderRadius: 19,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  hangTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, textAlign: 'center' },
  hangBody: {
    fontSize: 13.5,
    color: T.muted,
    marginTop: 8,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 340,
  },
  hangDots: { flexDirection: 'row', gap: 8, marginTop: 22 },
  hangDot: { width: 9, height: 9, borderRadius: 999, backgroundColor: TONE.solid },
  hangAuto: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.mutedSoft,
    marginTop: 22,
    textAlign: 'center',
  },
  // download report
  dlRow: { flexDirection: 'row', gap: 8 },
  dlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: `${TONE.solid}55`,
    backgroundColor: TONE.soft,
  },
  dlBtnText: { fontFamily: FONTS.sansBold, fontSize: 13, color: TONE.ink },
  // Muted, un-bordered format hint inside the Download button (#38) — reads as a label, not a control.
  dlFormat: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, letterSpacing: 0.4 },
  // reports
  // IOS_009: report "Your contribution" / group "Key contributions" + "Key findings"
  contribSub: { fontSize: 12, color: T.muted, lineHeight: 17, marginBottom: 12 },
  contribLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  contribLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  contribSwatch: { width: 10, height: 10, borderRadius: 3 },
  contribLegendText: { fontSize: 11, color: T.muted, fontFamily: FONTS.sansMedium },
  // IOS_009: "Your contribution" stacked-bar chart + value list
  contribChartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 18, marginTop: 14 },
  contribBarCol: { alignItems: 'center', gap: 6 },
  contribBarCaption: { fontSize: 11.5, color: T.muted, fontFamily: FONTS.sansMedium },
  contribValueCol: { flex: 1, gap: 12, paddingBottom: 22 },
  contribValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contribValueLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  contribValueLabel: { flex: 1, fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansMedium },
  contribValueNum: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  // group "Key contributions" — wrapping grid of per-member columns (bar + avatar + ordered counts)
  contribGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  contribCol: { alignItems: 'center' },
  contribColTile: { marginTop: 10, alignItems: 'center' },
  contribColName: {
    marginTop: 6,
    fontSize: 12.5,
    color: T.ink,
    fontFamily: FONTS.sansSemibold,
    textAlign: 'center',
  },
  contribCountList: { marginTop: 12, gap: 7, alignItems: 'center' },
  contribCountRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  contribCountNum: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink, minWidth: 24 },
  findingHead: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansBold, marginBottom: 4 },
  transcriptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  transcriptText: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  // ireport gate
  gateCard: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: `${TONE.solid}55`,
    borderRadius: 16,
    padding: 15,
  },
  gateTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  gateIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, lineHeight: 19 },
  gateSub: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 18 },
  gateCount: { fontFamily: FONTS.monoBold, fontSize: 11, color: TONE.ink },
  gateMembers: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  memberDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { fontSize: 11.5, color: T.muted },
  facNote: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 14,
    padding: 13,
  },
  // greport tabs
  tabRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  tab: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // overlays (drawer panel/backdrop now live in SlideDrawer)
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  drawerIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  drawerSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  briefTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink, lineHeight: 21 },
  // Spacing between the content sections inside the phase-start "Scenario" card (the drawer gets
  // the same rhythm from its ScrollView's gap).
  scenarioSections: { gap: 14 },
  bgBox: { marginTop: 10, padding: 12, backgroundColor: T.surfaceAlt, borderRadius: 11 },
  emptyMsg: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 30 },
  // Group report tab empty state (group phase not completed in time → no report generated).
  groupEmptyWrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 12, gap: 10 },
  groupEmptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupEmptyTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink },
  groupEmptyBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 20,
    color: T.muted,
    textAlign: 'center',
    maxWidth: 300,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 140,
    backgroundColor: 'rgba(18,16,14,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: T.surface,
    borderRadius: 18,
    padding: 20,
    gap: 9,
  },
  modalIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  modalTitle: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink },
  modalBody: { fontSize: 13, color: T.muted, lineHeight: 20, marginBottom: 9 },
  keepBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
