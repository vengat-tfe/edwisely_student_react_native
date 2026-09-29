// Guide content pieces — the HERO (eyebrow · title · standfirst · "Made for")
// and the numbered SECTIONS + footer, rendered as two separate components so
// GuideScreen can slot a sticky jump-chip strip between them (a sticky header
// must be a direct child of the ScrollView, so the hero and sections can't share
// one wrapper View). Parallel to the web DocRenderer. `doc` is expected
// brand-resolved — GuideScreen applies the brand once.
import { StyleSheet, Text, View } from 'react-native';

import { FONTS, PRIMARY, T } from '../theme';
import type { GuideDoc } from '../guides/types';
import { Block } from './GuideBlocks';

/** Hero: eyebrow, title, standfirst and the "Made for" persona row. */
export const GuideHero = ({ doc }: { doc: GuideDoc }): JSX.Element => (
  <View style={styles.header}>
    <View style={styles.eyebrow}>
      <Text style={styles.eyebrowIc}>◆</Text>
      <Text style={styles.eyebrowText}>{doc.eyebrow.toUpperCase()}</Text>
    </View>
    <Text style={styles.title}>{doc.title}</Text>
    <Text style={styles.standfirst}>{doc.standfirst}</Text>
    {/* A video-only row has no audience list — drop the row rather than show an empty label. */}
    {doc.audiences.length ? (
      <View style={styles.meta}>
        <Text style={styles.metaLabel}>Made for</Text>
        {doc.audiences.map((a) => (
          <View key={a} style={styles.persona}>
            <View style={styles.personaDot} />
            <Text style={styles.personaText}>{a}</Text>
          </View>
        ))}
      </View>
    ) : null}
  </View>
);

interface GuideSectionsProps {
  doc: GuideDoc;
  /** Reports the sections container's y within the scroll content (jump base). */
  onSectionsLayout?: (y: number) => void;
  /** Reports each section's y relative to the sections container. */
  onSectionLayout?: (id: string, y: number) => void;
}

/** The numbered sections and the optional footer. */
export const GuideSections = ({
  doc,
  onSectionsLayout,
  onSectionLayout,
}: GuideSectionsProps): JSX.Element => (
  <View onLayout={(e) => onSectionsLayout?.(e.nativeEvent.layout.y)}>
    <View style={styles.main}>
      {doc.sections.map((s) => (
        <View
          key={s.id}
          style={styles.section}
          onLayout={(e) => onSectionLayout?.(s.id, e.nativeEvent.layout.y)}
        >
          <Text style={styles.knum}>{s.num}</Text>
          <Text style={styles.h2}>{s.title}</Text>
          {s.blocks.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </View>
      ))}
    </View>

    {doc.footer ? (
      <View style={styles.footer}>
        <Text style={styles.footerText}>{doc.footer}</Text>
      </View>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  eyebrowIc: { fontFamily: FONTS.sans, fontSize: 10, color: PRIMARY },
  eyebrowText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: T.mutedSoft,
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: T.ink,
    marginTop: 12,
    marginBottom: 12,
  },
  standfirst: {
    fontFamily: FONTS.sans,
    fontSize: 15.5,
    lineHeight: 24,
    color: T.ink2,
    marginBottom: 20,
  },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  metaLabel: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  persona: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 11,
  },
  personaDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PRIMARY },
  personaText: { fontFamily: FONTS.monoMedium, fontSize: 11.5, color: T.ink2 },

  main: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 8 },
  section: { marginBottom: 32 },
  knum: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, color: PRIMARY },
  h2: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: T.ink,
    marginTop: 6,
    marginBottom: 14,
  },

  footer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    paddingVertical: 24,
    paddingHorizontal: 18,
  },
  footerText: {
    textAlign: 'center',
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: T.mutedSoft,
  },
});
