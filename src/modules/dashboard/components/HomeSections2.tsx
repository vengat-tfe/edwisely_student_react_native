// Home sections (final set): Wellbeing check-in, Insights & actions, Play & learn,
// Knowledge bytes (+ reader), Around you — transcribed 1:1 from the prototype.
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Touchable } from '@core/components';
import { useFeature } from '@core/hooks';
import { DeadlineChooser, planDeadline } from '@modules/activitywall';

import { Avatar, GradientFill, HexIcon, SubHead } from './primitives';
import { useInsightActions } from '../hooks/useDashboard';
import { Icon, type IconProps } from '../Icons';
import { C, FONTS, inkOn, PRIMARY, ST, T, type Tone } from '../theme';
import type {
  Game,
  Insight,
  InsightKind,
  InsightsDeck,
  KnowledgeByte,
  KnowledgeReader,
  Peer,
} from '../types';

type Go = (target: string, msg?: string) => void;
type IconCmp = (p: IconProps) => JSX.Element;
const tone = (a: 'orange' | 'teal'): Tone => (a === 'teal' ? C.teal : C.orange);
const INSIGHT_DOT: Record<InsightKind, string> = {
  urgent: ST.danger,
  attention: ST.warning,
  opportunity: C.orange.solid,
  good: ST.success,
};
// Type eyebrow shown on each card (SP_021). The `good` type reads "GOOD" (not "WIN"), using the
// same kind colours as the accent bar.
const INSIGHT_LABEL: Record<InsightKind, string> = {
  urgent: 'URGENT',
  attention: 'ATTENTION',
  opportunity: 'OPPORTUNITY',
  good: 'GOOD',
};
const INSIGHT_SOFT: Record<InsightKind, string> = {
  urgent: ST.dangerSoft,
  attention: ST.warningSoft,
  opportunity: C.orange.soft,
  good: ST.successSoft,
};

// ── Wellbeing (How are you doing) ──
const MOODS = [
  { key: 'great', label: 'On Top of It', emoji: '😊', tone: C.teal, score: 4 },
  { key: 'ok', label: 'Managing', emoji: '🙂', tone: C.teal, score: 3 },
  { key: 'meh', label: 'A Bit Much', emoji: '😐', tone: C.orange, score: 2 },
  { key: 'stressed', label: 'Overwhelmed', emoji: '😰', tone: C.orange, score: 1 },
] as const;
const MOOD_HISTORY = [
  { day: 'Mon', key: 'ok' },
  { day: 'Tue', key: 'meh' },
  { day: 'Wed', key: 'stressed' },
  { day: 'Thu', key: 'meh' },
  { day: 'Fri', key: 'ok' },
];
const scoreOf = (k: string): number => MOODS.find((x) => x.key === k)?.score ?? 0;
const toneOf = (k: string): Tone => MOODS.find((x) => x.key === k)?.tone ?? C.teal;

// Per-mood pulse status + response — matched 1:1 with the web app so each mood reads distinctly
// (mobile previously collapsed to 2 labels / 2 messages). Status: Lifting ↑ (green), Steady ↓
// (grey), Dipping ↓ (amber). The response is the single line shown inside the pulse card.
const PULSE_STATUS: Record<string, { label: string; up: boolean; color: string }> = {
  great: { label: 'Lifting', up: true, color: ST.success },
  ok: { label: 'Steady', up: false, color: T.muted },
  meh: { label: 'Dipping', up: false, color: ST.warning },
  stressed: { label: 'Dipping', up: false, color: ST.warning },
};
const PULSE_MSG: Record<string, string> = {
  great:
    "Love that energy — you're on a roll. Maybe take on today's coding challenge while you're in the zone?",
  ok: "Solid day. You've got pending activities — knocking one out now could feel great.",
  meh: "That's okay. Take it one step at a time. A short review session might help clear your head.",
  stressed:
    "Rough days happen. It's okay to slow down. Consider reaching out to a classmate or your faculty.",
};

export const WellbeingSection = ({ first, go }: { first: string; go: Go }): JSX.Element => {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<string | null>(null);

  if (mood == null && !open) {
    return (
      <Touchable
        accessibilityLabel="Wellbeing check-in"
        onPress={() => setOpen(true)}
        style={[styles.wbCollapsed, { borderColor: `${C.orange.solid}33` }]}
      >
        <GradientFill colors={[C.orange.solid, C.teal.solid]} />
        <Text style={styles.wave}>👋</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.wbTitle}>How are you doing, {first}?</Text>
          <Text style={styles.wbSub}>Tap for a quick, private check-in</Text>
        </View>
        <Icon.chevronRight size={18} color="rgba(255,255,255,0.9)" />
      </Touchable>
    );
  }

  const picked = MOODS.find((m) => m.key === mood);
  return (
    <View style={[styles.wbBox, { borderColor: `${C.orange.solid}33` }]}>
      <View style={styles.wbHeader}>
        <GradientFill colors={[C.orange.solid, C.teal.solid]} />
        <Text style={styles.waveSm}>👋</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.wbTitle}>How are you doing, {first}?</Text>
          <Text style={styles.wbSub}>A quick, private check-in — only you see this</Text>
        </View>
        {mood == null ? (
          <Touchable
            accessibilityLabel="Collapse"
            onPress={() => setOpen(false)}
            style={styles.wbCollapseBtn}
          >
            <Icon.chevronDown
              size={15}
              color="#fff"
              style={{ transform: [{ rotate: '180deg' }] }}
            />
          </Touchable>
        ) : null}
      </View>
      <View style={styles.wbBody}>
        {mood == null ? (
          <View style={styles.moodGrid}>
            {MOODS.map((m) => (
              <Touchable
                key={m.key}
                accessibilityLabel={m.label}
                onPress={() => {
                  setMood(m.key);
                  go('', 'Thanks for checking in');
                }}
                style={styles.moodBtn}
              >
                <Text style={styles.moodEmoji}>{m.emoji}</Text>
                <Text style={styles.moodLabel}>{m.label}</Text>
              </Touchable>
            ))}
          </View>
        ) : (
          (() => {
            const series = [...MOOD_HISTORY, { day: 'Today', key: mood }];
            const status = PULSE_STATUS[mood] ?? { label: 'Steady', up: false, color: T.muted };
            return (
              <View style={{ gap: 12 }}>
                <View style={styles.wbThanksRow}>
                  <Text style={styles.moodEmojiLg}>{picked?.emoji}</Text>
                  <Text style={styles.wbThanks}>Thanks for sharing — noted for today.</Text>
                </View>
                {/* Your week's pulse — a 6-day mood bar chart with a trend label */}
                <View style={styles.pulseCard}>
                  <View style={styles.pulseHead}>
                    <Text style={styles.pulseLabel}>Your week&apos;s pulse</Text>
                    <View style={styles.pulseTrend}>
                      {status.up ? (
                        <Icon.arrowUp size={11} color={status.color} />
                      ) : (
                        <Icon.arrowDown size={11} color={status.color} />
                      )}
                      <Text style={[styles.pulseTrendText, { color: status.color }]}>
                        {status.label}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.pulseBars}>
                    {series.map((d, i) => {
                      const sc = scoreOf(d.key);
                      const mt = toneOf(d.key);
                      const isToday = d.day === 'Today';
                      return (
                        <View key={i} style={styles.pulseCol}>
                          <View
                            style={{
                              width: '100%',
                              maxWidth: 20,
                              height: (sc / 4) * 36 + 6,
                              borderRadius: 5,
                              backgroundColor: isToday ? mt.solid : mt.soft,
                              borderWidth: 1,
                              borderColor: isToday ? mt.solid : `${mt.solid}55`,
                            }}
                          />
                          <Text
                            style={[
                              styles.pulseDay,
                              {
                                color: isToday ? T.ink : T.mutedSoft,
                                fontFamily: isToday ? FONTS.monoBold : FONTS.mono,
                              },
                            ]}
                          >
                            {isToday ? '•' : d.day[0]}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  <Text style={styles.pulseMsg}>{PULSE_MSG[mood] ?? ''}</Text>
                </View>
                <Touchable
                  accessibilityLabel="Change answer"
                  onPress={() => setMood(null)}
                  style={styles.wbChange}
                >
                  <Text style={styles.wbChangeText}>Change answer</Text>
                </Touchable>
              </View>
            );
          })()
        )}
      </View>
    </View>
  );
};

// ── Insights & actions ──
// Subject-scoped dests → open catch-up for that subject (payload.csm) directly, like web's
// /improve?csm=… — NOT the course list (which would fire getCourses). All four carry a csm.
// Subject-scoped dests carry `payload.csm` and are handled before DEST_ROUTE, matching web:
//   improve         → build a catch-up track from the card's topics, open the runner
//   practice        → the Quizzes & tests hub, that subject pre-selected (/practice/quizzes?csm=)
//   course_insights / course_study → the catch-up Course-insights tab for that subject
const INSIGHTS_DESTS = new Set(['course_study', 'course_insights']);
type CardTopic = { type?: string; code: string; name: string };
// Pull the buildTrack topic trio out of the card's (loosely-typed) payload.
const cardTopics = (payload: Record<string, unknown>): CardTopic[] =>
  Array.isArray(payload.topics)
    ? (payload.topics as CardTopic[]).filter((t) => t && !!t.code && !!t.name)
    : [];
// `action.primary.dest` → a dashboard route key (undefined → toast "coming soon"). Route by
// dest, NOT category (the same category can point to different dests per student). The
// subject-scoped dests above are handled before this map.
const DEST_ROUTE: Record<string, string | undefined> = {
  course_study: 'course',
  practice: 'course',
  course_insights: 'course',
  improve: 'course',
  gocode: 'gocode',
  daily: 'challenges',
  attendance: 'attendance',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}` : iso;
};
export const InsightsSection = ({
  deck,
  go,
  onImprove,
  onResumeTrack,
  onPractice,
  onInsights,
}: {
  deck: InsightsDeck;
  go: Go;
  // dest 'improve' → open the catch-up topic picker PRE-SELECTED with the card's
  // topics (close-the-loop: confirm, don't auto-build). `cardId` rides along as
  // `source_card_id` so the created track links back to this card.
  onImprove?: (csm: number, topics: CardTopic[], cardId: number) => void;
  // dest 'improve' with mode:'resume' → open the live track that already covers it.
  onResumeTrack?: (trackId: number) => void;
  // dest 'practice' → the Quizzes & tests hub with that subject pre-selected.
  onPractice?: (csm: number) => void;
  // dest 'course_insights' / 'course_study' → the catch-up Course-insights tab.
  onInsights?: (csm: number) => void;
}): JSX.Element => {
  const { act, plan } = useInsightActions();
  const attendanceOn = useFeature('attendance');
  const [expanded, setExpanded] = useState(false);
  const [planningId, setPlanningId] = useState<number | null>(null);
  // Card id whose checkbox was just ticked — shows the coloured tick briefly before act() marks
  // it acted and the card drops off the list.
  const [checkedId, setCheckedId] = useState<number | null>(null);
  const markActed = (id: number): void => {
    if (checkedId === id) return;
    setCheckedId(id);
    setTimeout(() => act(id), 380);
  };

  // Ticking the top-right checkbox marks the insight acted (POST /actCard) and drops it from the
  // list — an acted card disappears, it isn't shown "Done".
  const cards = deck.cards.filter((c) => !c.acted);
  const pending = cards.length;
  const VISIBLE = 3;
  const list = expanded ? cards : cards.slice(0, VISIBLE);

  // Route by dest only. actCard is NO LONGER fired here — it's fired solely by the per-card
  // checkbox (below), so navigating to an insight doesn't mark it acted.
  const openCard = (ins: Insight): void => {
    if (!ins.action) return;
    const { dest, payload, mode, remediationId } = ins.action;
    const csm = Number(payload?.csm) || 0;
    // Resume flip (close-the-loop): a live track already covers this card's topics →
    // open it instead of routing to a build. Checked before the csm branch because a
    // resume needs only the track id.
    if (mode === 'resume' && typeof remediationId === 'number' && onResumeTrack) {
      onResumeTrack(remediationId);
      return;
    }
    if (csm) {
      if (dest === 'practice' && onPractice) {
        onPractice(csm);
        return;
      }
      if (dest === 'improve') {
        const topics = cardTopics(payload);
        // The picker needs topics; without them, fall back to the Course-insights tab.
        if (topics.length && onImprove) {
          onImprove(csm, topics, ins.id);
          return;
        }
        if (onInsights) {
          onInsights(csm);
          return;
        }
      }
      if (INSIGHTS_DESTS.has(dest) && onInsights) {
        onInsights(csm);
        return;
      }
    }
    // Attendance is runtime-gated — never route into it when off (defensive; the API shouldn't
    // send attendance insights for a disabled brand, but don't navigate there if one slips through).
    const route = dest === 'attendance' && !attendanceOn ? undefined : DEST_ROUTE[dest];
    if (route) go(route);
    else go('', `${ins.action.label} — coming soon`);
  };

  return (
    <View style={styles.insCard}>
      <View style={styles.insHead}>
        <View style={styles.insDotWrap}>
          <View style={styles.insDot} />
        </View>
        <Text style={styles.insTitle}>Insights &amp; actions</Text>
        <Text style={styles.insCount}>{pending}</Text>
        {deck.counts.urgent > 0 ? (
          <Text style={styles.insUrgentTag}>{deck.counts.urgent} urgent</Text>
        ) : null}
      </View>

      {deck.doneForDay ? (
        <View style={styles.insDone}>
          <Icon.check size={14} color={ST.success} />
          <Text style={styles.insDoneText}>You&rsquo;re all caught up for today.</Text>
        </View>
      ) : null}

      {cards.length === 0 && !deck.doneForDay ? (
        <Text style={styles.insEmptyText}>Nothing needs your attention right now.</Text>
      ) : null}

      <View style={{ gap: 8 }}>
        {list.map((ins) => {
          const isPlanning = planningId === ins.id;
          return (
            <View
              key={ins.id}
              style={[styles.insItem, { backgroundColor: ins.acted ? T.surfaceAlt : T.surface }]}
            >
              {/* Urgency accent as an absolute bar, not borderLeftColor — Android doesn't render a
                  per-side border color together with borderRadius (the accent goes invisible). An
                  overlaid View works identically on both platforms. */}
              <View style={[styles.insAccent, { backgroundColor: INSIGHT_DOT[ins.kind] }]} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.insEyebrow,
                    { color: INSIGHT_DOT[ins.kind], backgroundColor: INSIGHT_SOFT[ins.kind] },
                  ]}
                >
                  {INSIGHT_LABEL[ins.kind]}
                </Text>
                <View style={styles.insItemHead}>
                  {ins.isFresh && !ins.acted ? <View style={styles.insFresh} /> : null}
                  <Text
                    style={[styles.insItemTitle, ins.acted ? styles.strike : null]}
                    numberOfLines={3}
                  >
                    {ins.title}
                  </Text>
                </View>
                {ins.sub ? <Text style={styles.insItemMeta}>{ins.sub}</Text> : null}

                {ins.evidence.length ? (
                  <View style={styles.insEvidence}>
                    {ins.evidence.map((e, i) => (
                      <View key={i} style={styles.insChip}>
                        <Text style={styles.insChipText}>
                          {e.label}: {e.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {isPlanning ? (
                  <View style={{ marginTop: 8 }}>
                    <DeadlineChooser
                      onPick={(label) => {
                        const { dueISO } = planDeadline(label);
                        setPlanningId(null);
                        if (dueISO) {
                          const date = dueISO.slice(0, 10);
                          plan(ins, date);
                          go('', `Planned for ${shortDate(date)}`);
                        }
                      }}
                      onCancel={() => setPlanningId(null)}
                    />
                  </View>
                ) : null}

                <View style={styles.insActions}>
                  {ins.acted ? (
                    <View style={styles.insPlanned}>
                      <Icon.check size={12} color={ST.success} />
                      <Text style={styles.insPlannedText}>Done</Text>
                    </View>
                  ) : (
                    <>
                      {ins.action ? (
                        <Touchable
                          accessibilityLabel={ins.action.label}
                          onPress={() => openCard(ins)}
                          style={styles.insCta}
                        >
                          <Text style={styles.insCtaText} numberOfLines={1}>
                            {ins.action.label}
                          </Text>
                          <Icon.arrowRight size={11} color={inkOn(PRIMARY)} />
                        </Touchable>
                      ) : null}
                      {ins.planned ? (
                        <Touchable
                          accessibilityLabel="Remove from plan"
                          onPress={() => {
                            plan(ins, null);
                            go('', 'Removed from plan');
                          }}
                          style={styles.insPlanned}
                        >
                          <Icon.check size={12} color={ST.success} />
                          <Text style={styles.insPlannedText}>
                            Planned{ins.targetDate ? ` · ${shortDate(ins.targetDate)}` : ''}
                          </Text>
                        </Touchable>
                      ) : ins.kind === 'good' ? null : (
                        // Green (good/recognition) cards have nothing to plan — hide Plan.
                        <Touchable
                          accessibilityLabel="Plan"
                          onPress={() => setPlanningId(isPlanning ? null : ins.id)}
                          style={styles.insPlanBtn}
                        >
                          <Icon.plus size={11} color={T.muted} />
                          <Text style={styles.insPlanText}>Plan</Text>
                        </Touchable>
                      )}
                    </>
                  )}
                </View>
              </View>
              {/* Checkbox pinned to the card's top-right corner — the ONLY control that marks the
                  insight acted (POST /actCard); the card then drops off the list. The CTA below
                  only navigates. */}
              <Touchable
                accessibilityLabel="Mark as acted"
                onPress={() => markActed(ins.id)}
                style={styles.insCheckWrap}
              >
                <View style={[styles.insCheck, checkedId === ins.id ? styles.insCheckOn : null]}>
                  {checkedId === ins.id ? <Icon.check size={13} color={PRIMARY} /> : null}
                </View>
              </Touchable>
            </View>
          );
        })}
      </View>

      {cards.length > VISIBLE ? (
        <Touchable
          accessibilityLabel="Toggle"
          onPress={() => setExpanded((x) => !x)}
          style={styles.insMore}
        >
          <Text style={styles.insMoreText}>
            {expanded ? 'Show less' : `+${cards.length - VISIBLE} more`}
          </Text>
          <Icon.chevronDown
            size={12}
            color={T.muted}
            style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined}
          />
        </Touchable>
      ) : null}
      <Touchable
        accessibilityLabel="Insights log"
        onPress={() => go('outcomes')}
        style={styles.insLog}
      >
        <Icon.trend size={12} color={T.muted} />
        <Text style={styles.insLogText}>See insights log &amp; outcomes</Text>
      </Touchable>
    </View>
  );
};

// ── Play & learn (games) ──
export const GamesSection = ({ games, go }: { games: Game[]; go: Go }): JSX.Element => (
  <View>
    <SubHead
      label="Play & learn"
      action="All games"
      onAction={() => go('games', 'Play & learn — coming soon')}
    />
    <View style={{ gap: 9 }}>
      {games.map((g, i) => {
        const GI = Icon[g.iconKey] as IconCmp;
        const tn = tone(g.accent);
        return (
          <Touchable
            key={i}
            accessibilityLabel={g.name}
            onPress={() => go('games', `${g.name} — coming soon`)}
            style={styles.gameCard}
          >
            <HexIcon size={40} colors={[tn.solid, tn.ink]}>
              <GI size={17} color="#fff" />
            </HexIcon>
            <View style={{ flex: 1 }}>
              <Text style={styles.gameName}>{g.name}</Text>
              <Text style={styles.gameTag}>{g.tag}</Text>
            </View>
            <Text style={[styles.gameMeta, { color: tn.ink, backgroundColor: tn.soft }]}>
              {g.meta}
            </Text>
          </Touchable>
        );
      })}
    </View>
  </View>
);

// ── Knowledge bytes (carousel only; the reader is rendered at the SCREEN root) ──
export const KnowledgeSection = ({
  cards,
  onOpen,
}: {
  cards: KnowledgeByte[];
  onOpen: (title: string, url: string) => void;
}): JSX.Element => (
  <View>
    <SubHead label="Knowledge bytes" />
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.kbRow}
    >
      {cards.map((b, i) => {
        const tn = tone(b.accent);
        // Tapping a byte opens the source article in the in-app WebView (same as login Terms/Privacy).
        return (
          <Touchable
            key={i}
            accessibilityLabel={b.title}
            onPress={() => b.url && onOpen(b.title, b.url)}
            style={styles.kbCard}
          >
            <View style={[styles.kbHeader, { backgroundColor: tn.soft }]}>
              <Icon.bulb size={24} color={tn.solid} />
            </View>
            <View style={styles.kbBody}>
              <Text style={[styles.kbTag, { color: tn.ink }]}>{b.tag.toUpperCase()}</Text>
              <Text style={styles.kbTitle}>{b.title}</Text>
              {/* Excerpt + source URL hidden to match web (only tag · title · Read); also removes
                  the long-URL-overlapping-Read overlap. Data kept in the mapping. */}
              <View style={styles.kbFooter}>
                <View style={styles.kbRead}>
                  <Text style={[styles.kbReadText, { color: tn.ink }]}>Read</Text>
                  <Icon.arrowRight size={11} color={tn.solid} />
                </View>
              </View>
            </View>
          </Touchable>
        );
      })}
    </ScrollView>
  </View>
);

// Full-screen bottom-sheet reader. Rendered at the HomeScreen root (NOT inside the
// section) so it covers the whole screen and slides up from the bottom — same as the
// prototype's absolute overlay. (the inline-in-section bug fix)
export const KnowledgeByteReader = ({
  byte,
  onClose,
}: {
  byte: KnowledgeReader;
  onClose: () => void;
}): JSX.Element => {
  const tn = tone(byte.accent);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim]);
  // ⚠️ PLATFORM: Android hardware back closes the reader; no-op on iOS.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [700, 0] });
  return (
    <View style={styles.readerOverlay}>
      <Animated.View style={[styles.readerBackdrop, { opacity: anim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View style={[styles.readerSheet, { transform: [{ translateY }] }]}>
        {/* gradient header band */}
        <View style={styles.readerBand}>
          <GradientFill colors={[tn.solid, tn.ink]} />
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.readerClose}>
            <Icon.x size={15} color="#fff" />
          </Touchable>
          <View style={styles.readerKicker}>
            <Icon.bulb size={12} color="#fff" />
            <Text style={styles.readerKickerText}>
              {byte.cat} · {byte.mins} min read
            </Text>
          </View>
          <Text style={styles.readerTitle}>{byte.title}</Text>
        </View>
        <ScrollView
          style={{ maxHeight: 360 }}
          contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.readerSummary}>{byte.summary}</Text>
          <View style={{ gap: 11 }}>
            {byte.body.map((p, i) => (
              <Text key={i} style={styles.readerPara}>
                {p}
              </Text>
            ))}
          </View>
          <View style={styles.readerTags}>
            {byte.tags.map((t, i) => (
              <Text key={i} style={[styles.readerTag, { color: tn.ink, backgroundColor: tn.soft }]}>
                {t}
              </Text>
            ))}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
};

// ── Around you (peers) ──
export const PeersSection = ({ peers, go }: { peers: Peer[]; go: Go }): JSX.Element => (
  <View>
    <SubHead label="Around you" action="See all" onAction={() => go('around')} />
    <View style={styles.peersCard}>
      {peers.slice(0, 3).map((p, i) => {
        const PI = Icon[p.iconKey] as IconCmp;
        const tn = tone(p.accent);
        return (
          <Touchable
            key={p.id}
            accessibilityLabel={p.who}
            onPress={() => go('around')}
            style={[styles.peerRow, i ? { borderTopWidth: 1, borderTopColor: T.lineSoft } : null]}
          >
            <View>
              <Avatar initials={p.av} size={34} colors={[tn.solid, tn.ink]} />
              <View style={styles.peerBadge}>
                <PI size={9} color={tn.solid} />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.peerText}>
                <Text style={styles.peerWho}>{p.who}</Text> {p.what}{' '}
                <Text style={[styles.peerHi, { color: tn.ink }]}>{p.highlight}</Text>
                {p.tail ? ` ${p.tail}` : ''}
              </Text>
              <Text style={styles.peerWhen}>
                {p.when} · {p.claps} reactions
              </Text>
            </View>
          </Touchable>
        );
      })}
    </View>
  </View>
);

const styles = StyleSheet.create({
  // wellbeing
  wbCollapsed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  wbBox: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  wbHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 14,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  wbBody: { backgroundColor: T.surface, paddingVertical: 14, paddingHorizontal: 15 },
  wave: { fontSize: 22 },
  waveSm: { fontSize: 20 },
  wbTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: '#fff' },
  wbSub: { fontSize: 11, color: 'rgba(255,255,255,0.92)' },
  wbCollapseBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodGrid: { flexDirection: 'row', gap: 8 },
  moodBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  moodEmoji: { fontSize: 24 },
  moodEmojiLg: { fontSize: 26 },
  moodLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    textAlign: 'center',
    lineHeight: 12,
  },
  wbThanksRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wbThanks: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink, flex: 1 },
  wbAdvice: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: `${C.teal.solid}0A`,
    borderWidth: 1,
    borderColor: `${C.teal.solid}33`,
  },
  wbAdviceText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  wbChange: { alignSelf: 'flex-start' },
  wbChangeText: { fontSize: 12, color: T.muted },
  // week's pulse chart
  pulseCard: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  pulseHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  pulseLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  pulseTrend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pulseTrendText: { fontSize: 11.5, fontFamily: FONTS.sansBold },
  pulseBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 50 },
  pulseCol: { flex: 1, alignItems: 'center', gap: 4 },
  pulseDay: { fontSize: 8.5 },
  pulseMsg: { fontSize: 11.5, color: T.muted, lineHeight: 17, marginTop: 9 },
  // insights
  insCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  insHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  insDotWrap: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  insDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: PRIMARY },
  insTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  insCount: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: PRIMARY,
    backgroundColor: `${PRIMARY}18`,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  insUrgentTag: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: ST.danger },
  insItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingTop: 10,
    paddingBottom: 15,
    paddingHorizontal: 12,
    // clip the absolute accent bar to the rounded corners
    overflow: 'hidden',
  },
  // Left urgency accent (replaces borderLeftColor for Android). paddingLeft on insItem (12)
  // already leaves room so the 3px bar doesn't overlap the content.
  insAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  insEyebrow: {
    alignSelf: 'flex-start',
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    marginBottom: 6,
    overflow: 'hidden',
  },
  insCheckWrap: { position: 'absolute', top: 8, right: 8, padding: 4 },
  insCheck: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insCheckOn: { borderColor: PRIMARY },
  insItemTitle: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 18 },
  strike: { textDecorationLine: 'line-through', color: T.muted },
  insItemMeta: { fontSize: 11.5, color: T.muted, lineHeight: 16, marginTop: 3 },
  insActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // nowrap so the dismiss (X) stays anchored on this row instead of dropping to a new line when
    // the CTA label is long. The CTA truncates instead (see insCta flexShrink).
    flexWrap: 'nowrap',
    marginTop: 9,
  },
  insCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    // allow the CTA to shrink (its label truncates) so the row never overflows/wraps.
    flexShrink: 1,
    minWidth: 0,
  },
  // flexShrink + minWidth:0 so a long label ELLIPSIZES within the button instead of pushing
  // the trailing arrow past the right padding (the arrow was overflowing the tile edge).
  insCtaText: {
    fontSize: 12,
    fontFamily: FONTS.sansSemibold,
    color: inkOn(PRIMARY),
    flexShrink: 1,
    minWidth: 0,
  },
  insPlanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  insPlanText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  insPlanned: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  insPlannedText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: ST.success },
  insMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 10,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 8,
  },
  insMoreText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  insLog: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 8,
    paddingVertical: 4,
  },
  insLogText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  insDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
    borderRadius: 9,
    backgroundColor: ST.successSoft,
  },
  insDoneText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: ST.success },
  insEmptyText: { fontSize: 12, color: T.muted, lineHeight: 17, paddingVertical: 6 },
  insItemHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  insFresh: { width: 6, height: 6, borderRadius: 3, backgroundColor: PRIMARY, marginTop: 1 },
  insEvidence: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  insChip: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  insChipText: { fontSize: 10.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  // games
  gameCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  gameName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  gameTag: { fontSize: 11, color: T.muted, marginTop: 1 },
  gameMeta: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  // knowledge
  kbRow: { flexDirection: 'row', gap: 11, paddingBottom: 4 },
  kbCard: {
    width: 214,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  kbHeader: {
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  kbBody: { paddingTop: 11, paddingHorizontal: 13, paddingBottom: 13 },
  kbTag: { fontSize: 9.5, fontFamily: FONTS.monoBold, letterSpacing: 0.4, marginBottom: 4 },
  kbTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  kbExcerpt: { fontSize: 11.5, color: T.muted, marginTop: 5, lineHeight: 16 },
  kbFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 9,
  },
  kbSource: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  kbRead: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  kbReadText: { fontSize: 11, fontFamily: FONTS.sansSemibold },
  // reader
  readerOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, justifyContent: 'flex-end' },
  readerBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.5)' },
  readerSheet: {
    maxHeight: '92%',
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  readerBand: { paddingTop: 18, paddingHorizontal: 18, paddingBottom: 20, overflow: 'hidden' },
  readerClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  readerKicker: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  readerKickerText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.95)',
    textTransform: 'uppercase',
  },
  readerTitle: {
    fontSize: 20,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.3,
    marginTop: 6,
    paddingRight: 30,
  },
  readerSummary: {
    fontSize: 14,
    fontFamily: FONTS.sansMedium,
    color: T.ink,
    lineHeight: 22,
    marginBottom: 13,
  },
  readerPara: { fontSize: 13, color: T.muted, lineHeight: 21 },
  readerTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 15 },
  readerTag: {
    fontSize: 11,
    fontFamily: FONTS.sansSemibold,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  // peers
  peersCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  peerRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11 },
  peerBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peerText: { fontSize: 12.5, color: T.ink, lineHeight: 18 },
  peerWho: { fontFamily: FONTS.sansBold },
  peerHi: { fontFamily: FONTS.sansSemibold },
  peerWhen: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
});
