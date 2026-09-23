// Full-screen viewer for a PPT Engine deck a faculty shared (getPPTDeck). Mirrors the web
// viewer: header (title, "Presentation · N slides · faculty", Present, close), the slide,
// the slide rail (a horizontal strip on a phone) and Previous · n / N · Next. Speaker
// notes as on web: a "Notes" toggle in the header, shown only on a slide that has notes
// (only a `notes`-scope share carries them), and a panel between the slide and the pager.
//
// A deck opens straight into Present mode, which fills the phone in landscape; Exit drops
// to the portrait viewer (rail, notes). The app is portrait-locked, so instead of rotating
// the device the present canvas is turned 90° with a transform.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { ApiError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';

import { usePPTDeck } from '../hooks/useCourseOverview';
import { Icon } from '../Icons';
import { resolveDeckTheme, slideNumber } from '../ppt/deckTheme';
import { SlideFrame, SlideView } from '../ppt/SlideView';
import { FONTS, T, inkOn, type Tone } from '../theme';
import type { CoMaterial } from '../types';

const THUMB_W = 124;

export const PPTDeckViewer = ({
  material,
  sectionId,
  tone,
  insets,
  onClose,
}: {
  material: CoMaterial;
  sectionId: number;
  tone: Tone;
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const deckId = material.deck_id ?? material.id;
  const q = usePPTDeck(deckId, sectionId);
  const deck = q.data;
  const slides = deck?.slides ?? [];
  const total = slides.length;
  const theme = useMemo(() => resolveDeckTheme(deck?.theme), [deck?.theme]);
  const [idx, setIdx] = useState(0);
  const [presenting, setPresenting] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);
  const railRef = useRef<FlatList>(null);
  const { width: winW, height: winH } = useWindowDimensions();

  const slide = slides[idx];
  const go = (i: number): void => {
    if (i < 0 || i >= total) return;
    setIdx(i);
  };

  // Keep the selected thumbnail centred in the rail, never scrolled past either end.
  const [railW, setRailW] = useState(0);
  useEffect(() => {
    if (total === 0 || railW === 0) return;
    const step = THUMB_W + 10;
    const max = Math.max(0, total * step - 10 - railW);
    const offset = Math.min(max, Math.max(0, idx * step - (railW - THUMB_W) / 2));
    railRef.current?.scrollToOffset({ offset, animated: true });
  }, [idx, total, railW]);

  // Present hides the status bar. The app drives the bars through edge-to-edge (RN's
  // StatusBar is overridden), so hide/restore imperatively with it.
  useEffect(() => {
    if (!presenting) return undefined;
    SystemBars.setHidden(true);
    return () => SystemBars.setHidden(false);
  }, [presenting]);

  // Absolute-fill overlay (like MaterialViewer), so wire the Android back button:
  // it leaves Present first, then closes the viewer.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (presenting) setPresenting(false);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [presenting, onClose]);

  const faculty = deck?.faculty_name ?? material.faculty_name;
  const count = deck?.slide_count ?? material.slide_count ?? total;
  const meta = ['Presentation', `${count} slides`, faculty?.trim() || null]
    .filter(Boolean)
    .join(' · ');
  const notes = deck?.has_notes ? (slide?.notes ?? '').trim() : '';

  const notFound =
    q.isError && q.error instanceof ApiError && (q.error.status === 404 || q.error.status === 400);

  const body = ((): JSX.Element => {
    if (q.isPending) return <Loader label="Loading presentation…" color={tone.solid} />;
    if (notFound || (q.isSuccess && total === 0)) {
      return (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>This presentation isn’t available</Text>
          <Text style={styles.emptyBody}>
            It may have been removed or is no longer shared with you.
          </Text>
        </View>
      );
    }
    if (q.isError || !slide) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
    return (
      <ScrollView contentContainerStyle={styles.bodyScroll} showsVerticalScrollIndicator={false}>
        <SlideFrame radius={12} border={T.line}>
          <SlideView slide={slide} theme={theme} num={idx + 1} total={total} large />
        </SlideFrame>

        <FlatList
          ref={railRef}
          data={slides}
          horizontal
          keyExtractor={(sl, i) => String(sl.id ?? i)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rail}
          onLayout={(e) => setRailW(e.nativeEvent.layout.width)}
          getItemLayout={(_d, i) => ({
            length: THUMB_W + 10,
            offset: (THUMB_W + 10) * i,
            index: i,
          })}
          renderItem={({ item, index }) => {
            const on = index === idx;
            return (
              <Touchable
                accessibilityLabel={`Slide ${index + 1}`}
                onPress={() => go(index)}
                style={styles.thumbWrap}
              >
                <View
                  style={[
                    styles.thumb,
                    { borderColor: on ? tone.solid : T.line, borderWidth: on ? 2 : 1 },
                  ]}
                >
                  <SlideFrame radius={6}>
                    <SlideView slide={item} theme={theme} num={index + 1} total={total} />
                  </SlideFrame>
                </View>
                <Text style={[styles.thumbNum, { color: on ? tone.ink : T.mutedSoft }]}>
                  {String(index + 1).padStart(2, '0')}
                </Text>
              </Touchable>
            );
          }}
        />
      </ScrollView>
    );
  })();

  const pager = (dark: boolean): JSX.Element => (
    <View style={styles.pager}>
      <Touchable
        accessibilityLabel="Previous slide"
        disabled={idx === 0}
        onPress={() => go(idx - 1)}
        style={[styles.pageBtn, dark ? styles.pageBtnDark : null, { opacity: idx === 0 ? 0.4 : 1 }]}
      >
        <Icon.chevronLeft size={14} color={dark ? '#fff' : T.ink} />
        <Text style={[styles.pageBtnText, dark ? { color: '#fff' } : null]}>Previous</Text>
      </Touchable>
      <View style={[styles.pageNum, { backgroundColor: dark ? '#26262A' : tone.soft }]}>
        <Text style={[styles.pageNumText, { color: dark ? '#fff' : tone.ink }]}>
          {slideNumber(idx + 1, Math.max(total, 1), 'pad2')}
        </Text>
      </View>
      <Touchable
        accessibilityLabel="Next slide"
        disabled={idx >= total - 1}
        onPress={() => go(idx + 1)}
        style={[
          styles.pageBtn,
          dark ? styles.pageBtnDark : null,
          { opacity: idx >= total - 1 ? 0.4 : 1 },
        ]}
      >
        <Text style={[styles.pageBtnText, dark ? { color: '#fff' } : null]}>Next</Text>
        <Icon.chevronRight size={14} color={dark ? '#fff' : T.ink} />
      </Touchable>
    </View>
  );

  if (presenting && slide) {
    // Landscape canvas turned 90°: its width runs along the phone's height.
    const landW = winH - insets.top - insets.bottom;
    const landH = winW;
    const slideW = Math.min(landW - 40, ((landH - 84) * 16) / 9);
    return (
      <View style={styles.presentRoot}>
        <View
          style={{
            width: landW,
            height: landH,
            transform: [{ rotate: '90deg' }],
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
          }}
        >
          <View style={{ width: slideW }}>
            <SlideFrame radius={10}>
              <SlideView slide={slide} theme={theme} num={idx + 1} total={total} large />
            </SlideFrame>
          </View>
          <View style={styles.presentBar}>
            {pager(true)}
            <Touchable
              accessibilityLabel="Exit presentation"
              onPress={() => setPresenting(false)}
              style={[styles.pageBtn, styles.pageBtnDark]}
            >
              <Icon.x size={13} color="#fff" />
              <Text style={[styles.pageBtnText, { color: '#fff' }]}>Exit</Text>
            </Touchable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
          <Icon.layers size={17} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.hTitle} numberOfLines={1}>
            {deck?.title ?? material.name}
          </Text>
          <Text style={styles.hMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        {notes ? (
          <Touchable
            accessibilityLabel="Speaker notes"
            onPress={() => setNotesOpen((o) => !o)}
            style={[
              styles.notesBtn,
              notesOpen
                ? { borderColor: tone.solid, backgroundColor: tone.soft }
                : { borderColor: T.line, backgroundColor: T.surfaceAlt },
            ]}
          >
            <Icon.notebookPen size={14} color={notesOpen ? tone.ink : T.ink} strokeWidth={1.7} />
          </Touchable>
        ) : null}
        {slide ? (
          <Touchable
            accessibilityLabel="Present"
            onPress={() => setPresenting(true)}
            style={[styles.presentBtn, { backgroundColor: tone.solid }]}
          >
            <Icon.play size={12} color={inkOn(tone.solid)} />
            <Text style={[styles.presentBtnText, { color: inkOn(tone.solid) }]}>Present</Text>
          </Touchable>
        ) : null}
        <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
      </View>

      <View style={styles.flex1}>{body}</View>

      {notesOpen && notes ? (
        <ScrollView style={styles.notesPanel} contentContainerStyle={styles.notesPanelIn}>
          <Text style={styles.notesLabel}>SPEAKER NOTES</Text>
          <Text style={styles.notesText}>{notes}</Text>
        </ScrollView>
      ) : null}

      {slide ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{pager(false)}</View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 50, backgroundColor: T.bg },
  flex1: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  emptyTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, textAlign: 'center' },
  emptyBody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  hMeta: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  presentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  presentBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: { padding: 16, gap: 14 },
  notesBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesPanel: {
    flexGrow: 0,
    maxHeight: '22%',
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  notesPanelIn: { paddingHorizontal: 24, paddingVertical: 14 },
  notesLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.mutedSoft,
    letterSpacing: 0.25,
    marginBottom: 6,
  },
  notesText: { fontFamily: FONTS.sans, fontSize: 13, color: T.ink, lineHeight: 20.8 },
  rail: { gap: 10, paddingVertical: 2 },
  thumbWrap: { width: THUMB_W, gap: 4 },
  thumb: { borderRadius: 8, overflow: 'hidden', padding: 1, backgroundColor: T.surface },
  thumbNum: { fontFamily: FONTS.monoBold, fontSize: 10.5 },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  pageBtnDark: { backgroundColor: '#1C1C20', borderColor: '#3A3A40' },
  pageBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  pageNum: { height: 36, paddingHorizontal: 12, borderRadius: 9, justifyContent: 'center' },
  pageNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  presentRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 60,
    backgroundColor: '#111114',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presentBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
