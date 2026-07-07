// DocBlocks — one RN component per guide block type (parallel to the web
// blocks.tsx), transcribing guide.css spacing onto the Help Center plum theme.
// Accent mapping: info → plum (module primary); success / warning / danger use
// the module's ST status palette.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { FONTS, PRIMARY, ST, T, TONE } from '../theme';
import type { GuideBlock, Integrity, Tone } from '../guides/types';
import { Rich } from './GuideRich';

const CALLOUT_TONE: Record<Tone, { soft: string; ic: string }> = {
  info: { soft: TONE.soft, ic: PRIMARY },
  success: { soft: ST.successSoft, ic: ST.success },
  warning: { soft: ST.warningSoft, ic: ST.warning },
  danger: { soft: ST.dangerSoft, ic: ST.danger },
};

const INTEGRITY: Record<Integrity, { bg: string; fg: string; label: string }> = {
  low: { bg: ST.dangerSoft, fg: ST.danger, label: 'Integrity · low' },
  medium: { bg: ST.warningSoft, fg: ST.warning, label: 'Integrity · medium' },
  high: { bg: ST.successSoft, fg: ST.success, label: 'Integrity · high' },
};

const chunk2 = <Item,>(arr: Item[]): Item[][] => {
  const rows: Item[][] = [];
  for (let i = 0; i < arr.length; i += 2) rows.push(arr.slice(i, i + 2));
  return rows;
};

const FaqList = ({ items }: { items: { q: string; a: string; open?: boolean }[] }): JSX.Element => {
  const [open, setOpen] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    items.forEach((it, i) => {
      if (it.open) init[i] = true;
    });
    return init;
  });
  return (
    <View style={styles.faq}>
      {items.map((it, i) => {
        const isOpen = !!open[i];
        return (
          <View key={i} style={styles.faqItem}>
            <Touchable
              accessibilityLabel={it.q}
              onPress={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
              style={styles.faqSummary}
            >
              <Text style={styles.faqSign}>{isOpen ? '–' : '+'}</Text>
              <Text style={styles.faqQ}>{it.q}</Text>
            </Touchable>
            {isOpen ? <Rich text={it.a} style={styles.faqA} /> : null}
          </View>
        );
      })}
    </View>
  );
};

export const Block = ({ block }: { block: GuideBlock }): JSX.Element | null => {
  switch (block.type) {
    case 'prose':
      return <Rich text={block.text} style={block.lead ? styles.lead : styles.prose} />;

    case 'subhead':
      return <Text style={styles.h3}>{block.text}</Text>;

    case 'bullets':
      return (
        <View style={styles.bullets}>
          {block.items.map((it, i) => (
            <View key={i} style={styles.bulletRow}>
              <View style={styles.bulletDot} />
              <Rich text={it} style={styles.bulletText} />
            </View>
          ))}
        </View>
      );

    case 'callout': {
      const tone = CALLOUT_TONE[block.tone ?? 'info'];
      return (
        <View style={[styles.callout, { backgroundColor: tone.soft }]}>
          <View style={[styles.calloutIc, { backgroundColor: tone.ic }]}>
            <Text style={styles.calloutIcText}>i</Text>
          </View>
          <Rich text={block.text} style={styles.calloutText} />
        </View>
      );
    }

    case 'lifecycle':
      return (
        <View style={styles.life}>
          {block.stages.map((s, i) => (
            <View key={i} style={styles.lifeItem}>
              <Text style={styles.lifeN}>{s}</Text>
              {i < block.stages.length - 1 ? <Text style={styles.lifeAr}>→</Text> : null}
            </View>
          ))}
        </View>
      );

    case 'steps':
      return (
        <View style={styles.steps}>
          {block.items.map((it, i) => (
            <View key={i} style={[styles.step, i === 0 ? styles.stepFirst : null]}>
              <Text style={styles.stepNum}>{`0${i + 1}`}</Text>
              <View style={styles.stepBody}>
                <Text style={styles.stepTitle}>{it.title}</Text>
                <Rich text={it.desc} style={styles.stepDesc} />
              </View>
            </View>
          ))}
        </View>
      );

    case 'strategies':
      return (
        <View>
          {block.items.map((it, i) => {
            const integ = INTEGRITY[it.integrity];
            return (
              <View key={i} style={styles.strat}>
                <View style={styles.stratHead}>
                  <Text style={styles.stratCode}>{it.code}</Text>
                  <Text style={styles.stratName}>{it.name}</Text>
                  <View style={[styles.integ, { backgroundColor: integ.bg }]}>
                    <Text style={[styles.integText, { color: integ.fg }]}>
                      {integ.label.toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Rich text={it.body} style={styles.stratBody} />
                <Text style={styles.stratBf}>
                  <Text style={styles.stratBfLabel}>Best for: </Text>
                  <Rich text={it.bestFor} />
                </Text>
              </View>
            );
          })}
        </View>
      );

    case 'qtypes':
      return (
        <View style={styles.qtypes}>
          {block.items.map((it, i) => (
            <View key={i} style={styles.qtype}>
              <Text style={styles.qtypeName}>{it.name}</Text>
              <Text style={styles.qtypeDesc}>{it.desc}</Text>
            </View>
          ))}
        </View>
      );

    case 'miniGrid':
      return (
        <View style={styles.grid2}>
          {chunk2(block.items).map((row, ri) => (
            <View key={ri} style={styles.grid2Row}>
              {row.map((it, ci) => (
                <View key={ci} style={styles.mini}>
                  <Text style={styles.miniTitle}>{it.title}</Text>
                  <Rich text={it.body} style={styles.miniBody} />
                </View>
              ))}
              {row.length === 1 ? <View style={styles.miniSpacer} /> : null}
            </View>
          ))}
        </View>
      );

    case 'recipe':
      return (
        <View style={styles.recipe}>
          <View style={styles.recipeHead}>
            <Text style={styles.recipeTitle}>{block.title}</Text>
            <Text style={styles.recipeGoal}>{block.goal}</Text>
          </View>
          <View style={styles.rsteps}>
            {block.steps.map((s, i) => (
              <View key={i} style={styles.rstep}>
                <View style={styles.rstepBadge}>
                  <Text style={styles.rstepBadgeText}>{i + 1}</Text>
                </View>
                <Rich text={s} style={styles.rstepText} />
              </View>
            ))}
          </View>
        </View>
      );

    case 'faq':
      return <FaqList items={block.items} />;

    default: {
      const _never: never = block;
      return _never;
    }
  }
};

const styles = StyleSheet.create({
  prose: {
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    lineHeight: 23,
    color: T.ink2,
    marginBottom: 14,
  },
  lead: {
    fontFamily: FONTS.sans,
    fontSize: 15.5,
    lineHeight: 25,
    color: T.ink2,
    marginBottom: 14,
  },
  h3: {
    fontFamily: FONTS.sansBold,
    fontSize: 15,
    color: T.ink,
    marginTop: 22,
    marginBottom: 6,
  },

  bullets: { marginTop: 6, marginBottom: 14, gap: 2 },
  bulletRow: { flexDirection: 'row', paddingVertical: 3 },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY,
    marginTop: 8,
    marginRight: 12,
  },
  bulletText: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    lineHeight: 22,
    color: T.ink2,
  },

  callout: {
    flexDirection: 'row',
    gap: 11,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginVertical: 16,
  },
  calloutIc: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  calloutIcText: { fontFamily: FONTS.serif, fontSize: 12, color: T.surface },
  calloutText: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 21,
    color: T.ink2,
  },

  life: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginVertical: 7 },
  lifeItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lifeN: {
    fontFamily: FONTS.monoMedium,
    fontSize: 12,
    color: T.ink2,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 13,
    overflow: 'hidden',
  },
  lifeAr: { fontFamily: FONTS.sans, fontSize: 13, color: T.mutedSoft },

  steps: { marginTop: 10 },
  step: {
    flexDirection: 'row',
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  stepFirst: { borderTopWidth: 0 },
  stepNum: {
    width: 38,
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: PRIMARY,
    marginTop: 1,
  },
  stepBody: { flex: 1 },
  stepTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: T.ink },
  stepDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 21,
    color: T.muted,
    marginTop: 2,
  },

  strat: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginVertical: 11,
  },
  stratHead: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 11,
    marginBottom: 7,
  },
  stratCode: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: T.surface,
    backgroundColor: PRIMARY,
    borderRadius: 7,
    paddingVertical: 3,
    paddingHorizontal: 9,
    overflow: 'hidden',
  },
  stratName: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink },
  integ: {
    marginLeft: 'auto',
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  integText: { fontFamily: FONTS.monoBold, fontSize: 10.5, letterSpacing: 0.4 },
  stratBody: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 21,
    color: T.ink2,
    marginBottom: 8,
  },
  stratBf: { fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 19, color: T.muted },
  stratBfLabel: { fontFamily: FONTS.sansSemibold, color: T.ink2 },

  qtypes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 14 },
  qtype: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 13,
    minWidth: 120,
  },
  qtypeName: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  qtypeDesc: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2 },

  grid2: { marginTop: 10, marginBottom: 4, gap: 12 },
  grid2Row: { flexDirection: 'row', gap: 12 },
  mini: {
    flex: 1,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  miniSpacer: { flex: 1 },
  miniTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, marginBottom: 5 },
  miniBody: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 20, color: T.muted },

  recipe: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    overflow: 'hidden',
    marginVertical: 13,
    backgroundColor: T.surface,
  },
  recipeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  recipeTitle: { flex: 1, fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  recipeGoal: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  rsteps: { paddingVertical: 14, paddingHorizontal: 18 },
  rstep: { flexDirection: 'row', paddingVertical: 7 },
  rstepBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  rstepBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11, color: PRIMARY },
  rstepText: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 21,
    color: T.ink2,
    marginTop: 1,
  },

  faq: { marginTop: 4 },
  faqItem: { borderBottomWidth: 1, borderBottomColor: T.lineSoft, paddingVertical: 4 },
  faqSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 4,
  },
  faqSign: {
    width: 16,
    textAlign: 'center',
    fontFamily: FONTS.monoBold,
    fontSize: 15,
    color: PRIMARY,
  },
  faqQ: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 15, color: T.ink },
  faqA: {
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 22,
    color: T.ink2,
    paddingLeft: 30,
    paddingRight: 4,
    paddingBottom: 14,
  },
});
