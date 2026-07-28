// GUIDE — renders one feature guide's content (GuideDoc) under a "Feature guides"
// header styled the same as the Help Center title (shared PageHeader). Opened from
// a Feature-guides row on Home; back pops to the Help Center landing.
//
// A horizontal jump-chip strip (the contents / table-of-contents chips) sits below
// the hero and STICKS to the top once scrolled past. Each section registers its y
// via onLayout, so tapping a chip scrolls to that section; scrolling the content
// highlights + reveals the matching chip (scroll-spy). The spy is suppressed for
// the duration of a chip jump so the highlight doesn't flicker across the sections
// the animated scroll passes over.
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Touchable } from '@core/components';

import { PageHeader } from '../components';
import { GuideHero, GuideSections } from '../components/GuideRenderer';
import { applyBrand, DEFAULT_BRAND } from '../guides/brand';
import { getGuide } from '../guides/registry';
import { FONTS, PRIMARY, T } from '../theme';
import type { HelpStackParamList } from '../types';

type Props = NativeStackScreenProps<HelpStackParamList, 'HelpGuide'>;

// Room left below the pinned strip when a chip jumps to a section.
const SCROLL_GAP = 12;
// A section counts as active once its top passes this far below the strip's edge.
const SPY_MARGIN = 16;
// Strip height fallback used until the strip measures itself.
const STRIP_EST = 44;
// Spy stays suppressed this long after a chip jump, in case onMomentumScrollEnd
// never fires (e.g. the target is already near the top → no momentum).
const JUMP_LOCK_MS = 450;

export const GuideScreen = ({ route, navigation }: Props): JSX.Element => {
  const insets = useSafeAreaInsets();
  const entry = getGuide(route.params.guide);
  const doc = useMemo(() => applyBrand(entry.doc, DEFAULT_BRAND), [entry.doc]);

  const items = useMemo(
    () => doc.sections.map((s) => ({ id: s.id, title: s.title })),
    [doc.sections],
  );
  const hasChips = items.length > 1;

  const scrollRef = useRef<ScrollView>(null);
  const chipScrollRef = useRef<ScrollView>(null);
  // Each section's y relative to the sections container; the container's own y in
  // the scroll content. Jump target = sectionsTop + sectionY[id]. Captured via
  // onLayout, so they self-update when content reflows (e.g. an FAQ expands).
  const sectionY = useRef<Record<string, number>>({});
  const sectionsTop = useRef(0);
  const chipX = useRef<Record<string, number>>({});
  const activeIdRef = useRef(items[0]?.id ?? '');
  // True while a chip-triggered scroll animation is in flight — the spy ignores
  // scroll events during this window so the highlight doesn't flicker.
  const jumpingRef = useRef(false);
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const [stripHeight, setStripHeight] = useState(0);

  const revealChip = useCallback((id: string) => {
    const x = chipX.current[id];
    if (x != null) chipScrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, []);

  const jumpTo = useCallback(
    (id: string) => {
      const y = sectionY.current[id];
      if (y == null) return;
      // Subtract the strip height so the section header lands just below the
      // pinned strip, not hidden behind it.
      const strip = stripHeight || STRIP_EST;
      scrollRef.current?.scrollTo({
        y: Math.max(0, sectionsTop.current + y - strip - SCROLL_GAP),
        animated: true,
      });
    },
    [stripHeight],
  );

  const onChipPress = useCallback(
    (id: string) => {
      jumpingRef.current = true;
      if (jumpTimer.current) clearTimeout(jumpTimer.current);
      jumpTimer.current = setTimeout(() => {
        jumpingRef.current = false;
      }, JUMP_LOCK_MS);
      activeIdRef.current = id;
      setActiveId(id);
      revealChip(id);
      jumpTo(id);
    },
    [jumpTo, revealChip],
  );

  const endJump = useCallback(() => {
    jumpingRef.current = false;
  }, []);

  // Scroll-spy: highlight the chip of the section currently under the strip.
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (jumpingRef.current) return;
      const probe = e.nativeEvent.contentOffset.y + (stripHeight || STRIP_EST) + SPY_MARGIN;
      let active = items[0]?.id;
      for (const it of items) {
        const top = sectionsTop.current + (sectionY.current[it.id] ?? 0);
        if (top <= probe) active = it.id;
        else break;
      }
      if (active && active !== activeIdRef.current) {
        activeIdRef.current = active;
        setActiveId(active);
        revealChip(active);
      }
    },
    [items, revealChip, stripHeight],
  );

  return (
    <View style={styles.fill}>
      <PageHeader topInset={insets.top} title="Feature guides" onBack={() => navigation.goBack()} />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={endJump}
        // The strip is the 2nd direct child (index 1); RN pins it to the top once
        // the user scrolls past the hero.
        stickyHeaderIndices={hasChips ? [1] : undefined}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <GuideHero doc={doc} />

        {/* Jump-chip strip — a horizontal table of contents, pinned when scrolled past. */}
        {hasChips ? (
          <View style={styles.strip} onLayout={(e) => setStripHeight(e.nativeEvent.layout.height)}>
            <ScrollView
              ref={chipScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stripContent}
            >
              {items.map((it) => {
                const on = it.id === activeId;
                return (
                  <View
                    key={it.id}
                    onLayout={(e) => {
                      chipX.current[it.id] = e.nativeEvent.layout.x;
                    }}
                  >
                    <Touchable
                      accessibilityLabel={it.title}
                      onPress={() => onChipPress(it.id)}
                      style={[styles.chip, on ? styles.chipOn : null]}
                    >
                      <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>
                        {it.title}
                      </Text>
                    </Touchable>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          // Keep index alignment for stickyHeaderIndices even without chips.
          <View />
        )}

        <GuideSections
          doc={doc}
          onSectionsLayout={(y) => {
            sectionsTop.current = y;
          }}
          onSectionLayout={(id, y) => {
            sectionY.current[id] = y;
          }}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },

  // Surface bar with a bottom hairline — divides the strip from the sections and,
  // when pinned, sits flush under the PageHeader.
  strip: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  stripContent: { gap: 7, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center' },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
  },
  chipOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  chipText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    letterSpacing: 0.3,
    color: T.muted,
    textTransform: 'uppercase',
  },
  chipTextOn: { color: '#FFFFFF' },
});
