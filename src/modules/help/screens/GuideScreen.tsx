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
//
// ⚠️ We do NOT use RN `stickyHeaderIndices` for the strip: RN pins a sticky header by
// applying a translateY transform, which leaves the pinned children's touch hit-rects
// at their ORIGINAL (scrolled-away) position — so after the first jump the chips are
// drawn at the top but not tappable (worse with the nested horizontal ScrollView). Instead
// the strip scrolls away normally and, once past the hero, a duplicate strip is drawn as an
// absolutely-positioned OVERLAY under the header. An absolute view is not transform-pinned,
// so its chips stay tappable at every scroll position. (Feature-guide chips fix)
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
import { AI_ENABLED, BRAND_NAME } from '@core/config/brandStrings';

import { PageHeader } from '../components';
import { GuideHero, GuideSections } from '../components/GuideRenderer';
import { GuideVideoPlayer } from '../components/GuideVideoPlayer';
import { applyBrand, type Brand } from '../guides/brand';
import { getGuide } from '../guides/registry';
import type { GuideDoc } from '../guides/types';
import { useCardMedia } from '../hooks/useGuideMedia';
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
  const { guide, title, desc } = route.params;
  const media = useCardMedia(title, guide);
  // Guide prose is branded to the ACTIVE brand: {{brand}} → the product form
  // (e.g. "Edwisely.AI" for AI brands, "Rmk" otherwise), {{ai}} → the plain name.
  const brand = useMemo<Brand>(() => ({ name: BRAND_NAME, ai: AI_ENABLED }), []);
  // A row with only a video opens on the header and the player — no body, no chips.
  const doc = useMemo<GuideDoc>(
    () =>
      guide
        ? applyBrand(getGuide(guide).doc, brand)
        : { eyebrow: 'Walkthrough', title, standfirst: desc ?? '', audiences: [], sections: [] },
    [guide, title, desc, brand],
  );

  const items = useMemo(
    () => doc.sections.map((s) => ({ id: s.id, title: s.title })),
    [doc.sections],
  );
  const hasChips = items.length > 1;

  const scrollRef = useRef<ScrollView>(null);
  // Two horizontal chip scrollers: the in-flow one and the pinned overlay one. Both are
  // kept in sync (same active chip + same horizontal reveal offset).
  const chipScrollRef = useRef<ScrollView>(null);
  const pinnedChipScrollRef = useRef<ScrollView>(null);
  // Each section's y relative to the sections container; the container's own y in
  // the scroll content. Jump target = sectionsTop + sectionY[id]. Captured via
  // onLayout, so they self-update when content reflows (e.g. an FAQ expands).
  const sectionY = useRef<Record<string, number>>({});
  const sectionsTop = useRef(0);
  const chipX = useRef<Record<string, number>>({});
  const heroH = useRef(0);
  const activeIdRef = useRef(items[0]?.id ?? '');
  // True while a chip-triggered scroll animation is in flight — the spy ignores
  // scroll events during this window so the highlight doesn't flicker.
  const jumpingRef = useRef(false);
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pinnedRef = useRef(false);
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const [stripHeight, setStripHeight] = useState(0);
  // Whether the overlay strip is shown (once the in-flow strip has scrolled under the header).
  const [pinned, setPinned] = useState(false);

  const revealChip = useCallback((id: string) => {
    const x = chipX.current[id];
    if (x == null) return;
    const to = { x: Math.max(0, x - 16), animated: true };
    chipScrollRef.current?.scrollTo(to);
    pinnedChipScrollRef.current?.scrollTo(to);
  }, []);

  const jumpTo = useCallback(
    (id: string) => {
      const y = sectionY.current[id];
      if (y == null) return;
      // Subtract the strip height so the section header lands just below the
      // pinned overlay strip, not hidden behind it.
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

  // Scroll-spy: highlight the chip of the section currently under the strip, and toggle the
  // pinned overlay once the in-flow strip has scrolled up under the header.
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      // Pin the overlay once the scroll passes the hero (the in-flow strip's top).
      const shouldPin = hasChips && y >= Math.max(0, heroH.current - 0.5);
      if (shouldPin !== pinnedRef.current) {
        pinnedRef.current = shouldPin;
        setPinned(shouldPin);
      }
      if (jumpingRef.current) return;
      const probe = y + (stripHeight || STRIP_EST) + SPY_MARGIN;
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
    [items, revealChip, stripHeight, hasChips],
  );

  // One chip strip. `variant='inflow'` captures the chip x-positions + strip height (used by
  // both copies); the overlay reuses those measurements.
  const chipStrip = (variant: 'inflow' | 'overlay'): JSX.Element => {
    const inflow = variant === 'inflow';
    return (
      <View
        style={styles.strip}
        onLayout={inflow ? (e) => setStripHeight(e.nativeEvent.layout.height) : undefined}
      >
        <ScrollView
          ref={inflow ? chipScrollRef : pinnedChipScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stripContent}
        >
          {items.map((it) => {
            const on = it.id === activeId;
            return (
              <View
                key={it.id}
                onLayout={
                  inflow
                    ? (e) => {
                        chipX.current[it.id] = e.nativeEvent.layout.x;
                      }
                    : undefined
                }
              >
                <Touchable
                  accessibilityLabel={it.title}
                  onPress={() => onChipPress(it.id)}
                  style={[styles.chip, on ? styles.chipOn : null]}
                >
                  <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>{it.title}</Text>
                </Touchable>
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  return (
    <View style={styles.fill}>
      <PageHeader topInset={insets.top} title="Feature guides" onBack={() => navigation.goBack()} />

      {/* Relative container so the pinned overlay sits directly under the header. */}
      <View style={styles.body}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={endJump}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          <View onLayout={(e) => (heroH.current = e.nativeEvent.layout.height)}>
            <GuideHero doc={doc} />
            {/* Inside the measured hero block, so the chip strip still pins after it. */}
            {media ? <GuideVideoPlayer media={media} /> : null}
          </View>

          {/* Jump-chip strip — scrolls away with the content; the overlay copy takes over on pin. */}
          {hasChips ? chipStrip('inflow') : null}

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

        {/* Pinned overlay — appears once scrolled past the hero. Rendered AFTER the ScrollView
            (so it draws on top) and absolutely positioned (NOT transform-pinned), so its chips
            stay tappable. */}
        {hasChips && pinned ? <View style={styles.pinned}>{chipStrip('overlay')}</View> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  body: { flex: 1 },
  // Surface bar with a bottom hairline — divides the strip from the sections and,
  // when pinned, sits flush under the PageHeader.
  strip: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  // Overlay copy pinned to the top of the scroll area (just under the header).
  pinned: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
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
