// Full-screen study-deck viewer — transcribed from prototype. Concept / visual+code /
// MCQ cards, deck switcher, progress segments, prev/next across decks.
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { DECK_CONTENT, makeDeck } from '../data/courses';
import { FONTS, inkOn, ORANGE, serifBold, ST, T, type Tone } from '../theme';
import type { DeckCard, TopicItem } from '../types';
import { ScreenGradient } from './atoms';

type DeckViewerProps = {
  topics: TopicItem[];
  deckIndex: number;
  tone: Tone;
  // Passed from the parent screen — a RN Modal is a separate native root, so reading
  // insets inside it returns 0. The parent reads the real device insets and hands
  // them down.
  insets: EdgeInsets;
  onClose: () => void;
};

export const DeckViewer = ({
  topics,
  deckIndex,
  tone,
  insets,
  onClose,
}: DeckViewerProps): JSX.Element => {
  const list = topics;
  const [di, setDi] = useState(deckIndex || 0);
  const [i, setI] = useState(0);
  const [mcq, setMcq] = useState<Record<number, number>>({});
  const topicName = list[di]?.name ?? '';
  const cards: DeckCard[] = DECK_CONTENT[topicName] ?? makeDeck(topicName, list[di]?.cards ?? 5);
  const c = cards[i]!;
  const atFirst = i === 0;
  const atLast = i === cards.length - 1;
  const hasPrevDeck = di > 0;
  const hasNextDeck = di < list.length - 1;

  const goNext = (): void => {
    if (!atLast) setI(i + 1);
    else if (hasNextDeck) {
      setDi(di + 1);
      setI(0);
      setMcq({});
    }
  };
  const goPrev = (): void => {
    if (!atFirst) setI(i - 1);
    else if (hasPrevDeck) {
      const prev = list[di - 1]!;
      const pc = DECK_CONTENT[prev.name] ?? makeDeck(prev.name, prev.cards ?? 5);
      setDi(di - 1);
      setI(pc.length - 1);
      setMcq({});
    }
  };
  const openDeck = (k: number): void => {
    setDi(k);
    setI(0);
    setMcq({});
  };

  const KICK = c.kind === 'mcq' ? ORANGE : tone;
  const KickIcon = c.kind === 'mcq' ? Icon.target : c.kind === 'visual' ? Icon.layers : Icon.bulb;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: tone.ink,
            paddingTop: insets.top,
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}
      >
        <ScreenGradient tone={tone} id={`deck-grad-${tone.solid.replace('#', '')}`} />
        {/* top bar */}
        <View style={styles.topBar}>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.topBtn}>
            <Icon.x size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.deckCount}>
              Deck {di + 1} of {list.length}
            </Text>
            <Text style={styles.topicName} numberOfLines={1}>
              {topicName}
            </Text>
          </View>
          <Text style={styles.cardCount}>
            {i + 1} / {cards.length}
          </Text>
        </View>

        {/* deck switcher */}
        {list.length > 1 ? (
          <View style={styles.switcherWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.switcher}
            >
              {list.map((t, k) => {
                const on = k === di;
                return (
                  <Touchable
                    key={k}
                    accessibilityLabel={t.name}
                    onPress={() => openDeck(k)}
                    style={[
                      styles.switchChip,
                      on
                        ? { backgroundColor: tone.solid, borderColor: 'transparent' }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.1)',
                            borderColor: 'rgba(255,255,255,0.25)',
                          },
                    ]}
                  >
                    <Text
                      style={[styles.switchText, { color: on ? inkOn(tone.solid) : '#fff' }]}
                      numberOfLines={1}
                    >
                      {k + 1}. {t.name}
                    </Text>
                  </Touchable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* progress */}
        <View style={styles.progress}>
          {cards.map((_, k) => (
            <Touchable
              key={k}
              accessibilityLabel={`Card ${k + 1}`}
              onPress={() => setI(k)}
              style={styles.progSegWrap}
            >
              <View
                style={[
                  styles.progSeg,
                  { backgroundColor: k <= i ? tone.solid : 'rgba(255,255,255,0.22)' },
                ]}
              />
            </Touchable>
          ))}
        </View>

        {/* card */}
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.cardScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={[styles.kicker, { backgroundColor: KICK.soft }]}>
              <KickIcon size={11} color={KICK.solid} />
              <Text style={[styles.kickerText, { color: KICK.ink }]}>{c.kicker}</Text>
            </View>
            <Text style={styles.cardTitle}>{c.title}</Text>
            {c.body ? <Text style={styles.cardBody}>{c.body}</Text> : null}
            {c.bullets
              ? c.bullets.map((b, k) => (
                  <View key={k} style={styles.bulletRow}>
                    <View style={[styles.bulletDot, { backgroundColor: tone.solid }]} />
                    <Text style={styles.bulletText}>{b}</Text>
                  </View>
                ))
              : null}
            {c.code ? (
              <View style={styles.codeBlock}>
                <Text style={styles.codeText}>{c.code}</Text>
              </View>
            ) : null}
            {c.kind === 'mcq' && c.options ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                {c.options.map((opt, k) => {
                  const chosen = mcq[i] === k;
                  const answered = mcq[i] != null;
                  const isAns = k === c.answer;
                  let bg: string = T.surface;
                  let bd: string = T.line;
                  if (answered) {
                    if (isAns) {
                      bg = ST.successSoft;
                      bd = ST.success;
                    } else if (chosen) {
                      bg = `${ST.warning}14`;
                      bd = ST.warning;
                    }
                  } else if (chosen) {
                    bd = tone.solid;
                  }
                  const badgeBg =
                    answered && isAns ? ST.success : chosen ? tone.solid : T.surfaceAlt;
                  const badgeFg = (answered && isAns) || chosen ? '#fff' : T.muted;
                  return (
                    <Touchable
                      key={k}
                      accessibilityLabel={opt}
                      disabled={answered}
                      onPress={() => setMcq((m) => ({ ...m, [i]: k }))}
                      style={[styles.option, { borderColor: bd, backgroundColor: bg }]}
                    >
                      <View style={[styles.optBadge, { backgroundColor: badgeBg }]}>
                        {answered && isAns ? (
                          <Icon.check size={12} color="#fff" />
                        ) : (
                          <Text style={[styles.optBadgeText, { color: badgeFg }]}>
                            {String.fromCharCode(65 + k)}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.optText}>{opt}</Text>
                    </Touchable>
                  );
                })}
                {mcq[i] != null ? <Text style={styles.explain}>{c.explain}</Text> : null}
              </View>
            ) : null}
            {c.callout ? (
              <View
                style={[
                  styles.callout,
                  { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                ]}
              >
                <Icon.bulb size={15} color={tone.solid} style={{ marginTop: 1 }} />
                <Text style={[styles.calloutText, { color: tone.ink }]}>{c.callout}</Text>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* footer nav */}
        <View style={styles.footer}>
          <Touchable
            accessibilityLabel="Previous"
            disabled={atFirst && !hasPrevDeck}
            onPress={goPrev}
            style={[styles.navBack, { opacity: atFirst && !hasPrevDeck ? 0.4 : 1 }]}
          >
            <Icon.chevronLeft size={16} color="#fff" />
            <Text style={styles.navBackText}>{atFirst && hasPrevDeck ? 'Prev' : 'Back'}</Text>
          </Touchable>
          {atLast && !hasNextDeck ? (
            <Touchable
              accessibilityLabel="Finish unit"
              onPress={onClose}
              style={[styles.navNext, { backgroundColor: ST.success }]}
            >
              <Icon.check size={15} color="#fff" />
              <Text style={[styles.navNextText, { color: '#fff' }]}>Finish unit</Text>
            </Touchable>
          ) : (
            <Touchable
              accessibilityLabel="Next"
              onPress={goNext}
              style={[styles.navNext, { backgroundColor: tone.solid }]}
            >
              <Text style={[styles.navNextText, { color: inkOn(tone.solid) }]}>
                {atLast && hasNextDeck ? 'Next deck' : 'Next card'}
              </Text>
              <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
            </Touchable>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  topBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckCount: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  topicName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: '#fff' },
  cardCount: { fontFamily: FONTS.mono, fontSize: 12.5, color: 'rgba(255,255,255,0.9)' },
  switcherWrap: { flexShrink: 0 },
  switcher: { gap: 6, paddingHorizontal: 14, paddingBottom: 9, alignItems: 'center' },
  switchChip: { borderWidth: 1, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999 },
  switchText: { fontSize: 11, fontFamily: FONTS.sansSemibold, maxWidth: 160 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 14, paddingBottom: 12 },
  progSegWrap: { flex: 1 },
  progSeg: { height: 4, borderRadius: 2 },
  cardScroll: { paddingHorizontal: 14, paddingBottom: 14 },
  card: { backgroundColor: T.surface, borderRadius: 18, padding: 20 },
  kicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    marginBottom: 12,
  },
  kickerText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardTitle: {
    fontSize: 21,
    fontFamily: FONTS.serif,
    color: T.ink,
    lineHeight: 25,
    marginBottom: 11,
    ...serifBold(T.ink),
  },
  cardBody: { fontSize: 14.5, color: T.ink, lineHeight: 23, marginBottom: 13 },
  bulletRow: { flexDirection: 'row', gap: 10, marginBottom: 9 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  bulletText: { flex: 1, fontSize: 13.5, color: T.ink, lineHeight: 20 },
  codeBlock: {
    backgroundColor: '#1E2230',
    borderRadius: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 13,
    marginTop: 4,
  },
  codeText: { color: '#E4E7EF', fontFamily: FONTS.mono, fontSize: 12, lineHeight: 19 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  optBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  optText: { flex: 1, fontSize: 13.5, color: T.ink },
  explain: {
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  callout: {
    flexDirection: 'row',
    gap: 9,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    marginTop: 13,
  },
  calloutText: { flex: 1, fontSize: 13, lineHeight: 20 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 16,
  },
  navBack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  navBackText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 14 },
  navNext: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
  },
  navNextText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
});
