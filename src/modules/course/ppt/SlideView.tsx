// One PPT Engine slide, read-only — a port of the student web app's slide renderer, so a
// deck looks the same on web and mobile. Sizes follow the web's container units: the
// slide padding is 6% / 7% of the slide width, and every size inside it is a percentage
// of the INNER width (slide width minus the 7% side padding on each side), which is what
// web's `cqw` resolves to. All text is left-aligned; only a cover is centred vertically.
//
// `large` = the viewer / Present slide: it scrolls when the content is taller than the
// canvas and shows every item. Thumbnails clip, and trim long blocks the way web does
// (bullets 6, steps 3, table rows 3, code 5 lines).
import { memo, useState, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { FONTS } from '../theme';
import type { DeckBlock, DeckSlide } from '../types';
import { slideNumber, slideTypeLabel, type DeckTheme } from './deckTheme';
import { hasMath, latexToReadable } from './latex';
import { MathText, RichText } from './MathText';

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

/** `text` values may carry HTML fragments — keep the words and line breaks only. */
const htmlToText = (s: string): string =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|pre|h[1-6])>/gi, '\n')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/g, (m) => ENTITIES[m] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** Font for a theme role. The app bundles no bold serif, so serif stays regular. */
const famFor = (role: DeckTheme['titleFamily'], strong: boolean): string => {
  if (role === 'serif') return FONTS.serif;
  if (role === 'mono') return strong ? FONTS.monoBold : FONTS.mono;
  return strong ? FONTS.sansSemibold : FONTS.sans;
};

/** Web shows five or more bullets on a text-only slide as two columns. */
const TWO_COL_MIN = 5;

interface Props {
  slide: DeckSlide;
  theme: DeckTheme;
  /** 1-based number shown bottom-right */
  num: number;
  total: number;
  /** full-size render: scrolls on overflow and typesets LaTeX with KaTeX */
  large?: boolean;
}

function SlideViewBase({ slide, theme, num, total, large = false }: Props): JSX.Element {
  const [w, setW] = useState(0);
  // Web `cqw`: 1% of the inner width (the slide minus its 7% + 7% side padding).
  const u = (n: number): number => (w * 0.86 * n) / 100;
  const c = theme.colors;
  const isCover = slide.type === 'cover';
  const emph = isCover || (slide.type === 'summary' && !c.night);

  const bg = emph ? c.emphBg : c.bg;
  const ink = emph ? c.emphInk : c.ink;
  const body = emph ? c.emphSoft : c.body;
  const accent = emph ? c.emphAccent : c.accentInk;
  const numColor = emph ? c.emphSoft : c.mutedSoft;

  const layout = slide.layout ?? 'text-only';
  const content = slide.content ?? [];
  const imageUri = slide.image_url || null;
  const titleFam = famFor(theme.titleFamily, true);
  const bodyFam = famFor(theme.bodyFamily, false);
  const bodyStrong = famFor(theme.bodyFamily, true);
  const serifTitle = theme.titleFamily === 'serif';

  // Prose that may carry LaTeX — KaTeX on the full-size slide, readable text on thumbs.
  const prose = (value: string, style: TextStyle, key?: number | string): ReactNode => {
    const text = htmlToText(value);
    if (large) return <RichText key={key} content={text} style={style} background={bg} />;
    return (
      <Text key={key} style={style}>
        {hasMath(text) ? latexToReadable(text) : text}
      </Text>
    );
  };

  const dot = (size: number, top: number): ReactNode => (
    <View
      style={{
        width: u(size),
        height: u(size),
        borderRadius: u(size) / 2,
        backgroundColor: accent,
        marginTop: u(top),
      }}
    />
  );

  const renderBlock = (b: DeckBlock, i: number): ReactNode => {
    switch (b.type) {
      case 'heading':
        return (
          <Text
            key={i}
            style={{
              fontFamily: titleFam,
              fontSize: u(2.8),
              lineHeight: u(2.8) * 1.2,
              color: ink,
            }}
          >
            {htmlToText(String((b as { value: string }).value ?? ''))}
          </Text>
        );
      case 'text':
        return prose(
          String((b as { value: string }).value ?? ''),
          { fontFamily: bodyFam, fontSize: u(2), lineHeight: u(2) * 1.5, color: body },
          i,
        );
      case 'bullets': {
        const all = ((b as { items: string[] }).items ?? []).map(htmlToText);
        const items = large ? all : all.slice(0, 6);
        const twoCol = items.length >= TWO_COL_MIN && layout === 'text-only';
        const half = twoCol ? Math.ceil(items.length / 2) : items.length;
        const cols = twoCol ? [items.slice(0, half), items.slice(half)] : [items];
        return (
          <View key={i} style={{ flexDirection: 'row', gap: u(3) }}>
            {cols.map((col, ci) => (
              <View key={ci} style={{ flex: 1, minWidth: 0, gap: u(1.2) }}>
                {col.map((it, j) => (
                  <View
                    key={j}
                    style={{ flexDirection: 'row', gap: u(1.4), alignItems: 'flex-start' }}
                  >
                    {dot(1, 0.9)}
                    <View style={{ flex: 1 }}>
                      {prose(it, {
                        fontFamily: bodyFam,
                        fontSize: u(2),
                        lineHeight: u(2) * 1.4,
                        color: ink,
                      })}
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>
        );
      }
      case 'steps': {
        const all = (b as { steps: { step?: string; description?: string }[] }).steps ?? [];
        const steps = large ? all : all.slice(0, 3);
        return (
          <View key={i} style={{ gap: u(1) }}>
            {steps.map((st, j) => (
              <View key={j} style={{ flexDirection: 'row', gap: u(1.2), alignItems: 'flex-start' }}>
                <View
                  style={{
                    width: u(2.5),
                    height: u(2.5),
                    borderRadius: u(1.25),
                    backgroundColor: accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: u(0.2),
                  }}
                >
                  <Text style={{ fontFamily: FONTS.monoBold, fontSize: u(1.2), color: '#fff' }}>
                    {j + 1}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  {st.step ? (
                    <Text
                      style={{
                        fontFamily: bodyStrong,
                        fontSize: u(1.9),
                        lineHeight: u(1.9) * 1.3,
                        color: ink,
                      }}
                    >
                      {htmlToText(st.step)}
                    </Text>
                  ) : null}
                  {st.description ? (
                    <Text
                      style={{
                        fontFamily: bodyFam,
                        fontSize: u(1.6),
                        lineHeight: u(1.6) * 1.4,
                        color: body,
                        marginTop: u(0.2),
                      }}
                    >
                      {htmlToText(st.description)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        );
      }
      case 'comparison': {
        const cmp = b as {
          left: { label: string; points: string[] };
          right: { label: string; points: string[] };
        };
        return (
          <View key={i} style={{ flexDirection: 'row', gap: u(2) }}>
            {[cmp.left, cmp.right].map((side, si) => (
              <View
                key={si}
                style={{
                  flex: 1,
                  paddingVertical: u(1.2),
                  paddingHorizontal: u(1.4),
                  borderRadius: u(0.6),
                  backgroundColor: emph ? c.emphPanel : c.surfaceP,
                  borderWidth: 1,
                  borderColor: emph ? c.emphLine : c.line,
                }}
              >
                <Text
                  style={{
                    fontFamily: bodyStrong,
                    fontSize: u(1.8),
                    color: accent,
                    paddingBottom: u(0.4),
                    borderBottomWidth: 1,
                    borderBottomColor: accent,
                    marginBottom: u(0.8),
                  }}
                >
                  {htmlToText(side?.label ?? '')}
                </Text>
                {(side?.points ?? []).slice(0, 4).map((pt, pi) => (
                  <View
                    key={pi}
                    style={{
                      flexDirection: 'row',
                      gap: u(0.8),
                      alignItems: 'flex-start',
                      marginTop: u(0.5),
                    }}
                  >
                    {dot(0.8, 0.7)}
                    <Text
                      style={{
                        flex: 1,
                        fontFamily: bodyFam,
                        fontSize: u(1.7),
                        lineHeight: u(1.7) * 1.4,
                        color: ink,
                      }}
                    >
                      {htmlToText(pt)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        );
      }
      case 'callout': {
        const cl = b as { variant?: string; value: string };
        return (
          <View
            key={i}
            style={{
              paddingVertical: u(1.4),
              paddingHorizontal: u(1.8),
              borderRadius: u(0.6),
              backgroundColor: c.accentSoft,
              borderLeftWidth: u(0.4),
              borderLeftColor: accent,
            }}
          >
            {cl.variant && cl.variant !== 'note' ? (
              <Text
                style={{
                  fontFamily: bodyStrong,
                  fontSize: u(1.4),
                  color: accent,
                  marginBottom: u(0.4),
                  textTransform: 'uppercase',
                  letterSpacing: u(1.4) * 0.08,
                }}
              >
                {cl.variant}
              </Text>
            ) : null}
            {prose(cl.value ?? '', {
              fontFamily: bodyFam,
              fontSize: u(1.9),
              lineHeight: u(1.9) * 1.5,
              color: ink,
            })}
          </View>
        );
      }
      case 'quote': {
        const q = b as { value: string; attribution?: string };
        return (
          <View
            key={i}
            style={{
              paddingVertical: u(1.4),
              paddingHorizontal: u(2),
              borderLeftWidth: u(0.5),
              borderLeftColor: accent,
            }}
          >
            <Text
              style={{
                fontFamily: serifTitle ? 'InstrumentSerif_400Regular_Italic' : titleFam,
                fontStyle: serifTitle ? 'normal' : 'italic',
                fontSize: u(2.2),
                lineHeight: u(2.2) * 1.5,
                color: body,
              }}
            >
              {htmlToText(q.value ?? '')}
            </Text>
            {q.attribution ? (
              <Text
                style={{
                  fontFamily: bodyStrong,
                  fontSize: u(1.5),
                  color: accent,
                  marginTop: u(0.6),
                }}
              >
                — {htmlToText(q.attribution)}
              </Text>
            ) : null}
          </View>
        );
      }
      case 'code': {
        const cd = b as { language?: string; value: string };
        const lines = String(cd.value ?? '').split('\n');
        return (
          <View
            key={i}
            style={{ padding: u(1.4), borderRadius: u(0.6), backgroundColor: c.codeBg }}
          >
            {cd.language ? (
              <Text
                style={{
                  fontFamily: FONTS.monoBold,
                  fontSize: u(1.2),
                  color: c.codeLabel,
                  marginBottom: u(0.4),
                }}
              >
                {cd.language}
              </Text>
            ) : null}
            <Text
              style={{
                fontFamily: FONTS.mono,
                fontSize: u(1.6),
                lineHeight: u(1.6) * 1.5,
                color: c.codeFg,
              }}
            >
              {(large ? lines : lines.slice(0, 5)).join('\n')}
            </Text>
          </View>
        );
      }
      case 'table': {
        const t = b as { headers: string[]; rows: string[][] };
        const rows = large ? (t.rows ?? []) : (t.rows ?? []).slice(0, 3);
        const cell: TextStyle = {
          flex: 1,
          fontFamily: bodyFam,
          fontSize: u(1.7),
          lineHeight: u(1.7) * 1.3,
        };
        return (
          <View key={i}>
            <View style={{ flexDirection: 'row' }}>
              {(t.headers ?? []).map((h, j) => (
                <Text
                  key={j}
                  style={[
                    cell,
                    {
                      fontFamily: bodyStrong,
                      color: accent,
                      backgroundColor: c.accentSoft,
                      paddingVertical: u(0.5),
                      paddingHorizontal: u(0.8),
                      borderBottomWidth: u(0.15),
                      borderBottomColor: accent,
                    },
                  ]}
                >
                  {htmlToText(h)}
                </Text>
              ))}
            </View>
            {rows.map((r, ri) => (
              <View key={ri} style={{ flexDirection: 'row' }}>
                {r.map((v, ci) => (
                  <Text
                    key={ci}
                    style={[
                      cell,
                      {
                        color: ink,
                        backgroundColor: ri % 2 === 1 ? c.surface : c.surfaceP,
                        paddingVertical: u(0.4),
                        paddingHorizontal: u(0.8),
                        borderBottomWidth: Math.max(0.5, u(0.1)),
                        borderBottomColor: `${accent}30`,
                      },
                    ]}
                  >
                    {htmlToText(String(v ?? ''))}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        );
      }
      case 'formula': {
        const v = String((b as { value: string }).value ?? '');
        // Generated decks sometimes put a line of code in a formula block. KaTeX would
        // typeset it as maths and drop every space, so without any LaTeX syntax
        // (no \command, ^, _ or braces) it shows as plain monospace text.
        const latex = /\\[a-zA-Z]|[\^_{}]/.test(v);
        return (
          <View
            key={i}
            style={{
              paddingVertical: u(1.4),
              paddingHorizontal: u(2),
              borderRadius: u(0.6),
              backgroundColor: c.surface,
            }}
          >
            {latex && large ? (
              <MathText
                content={v}
                block
                color={ink}
                fontSize={u(2)}
                align="center"
                background={c.surface}
              />
            ) : (
              <Text
                style={{
                  fontFamily: latex ? bodyFam : FONTS.mono,
                  fontSize: u(latex ? 2 : 1.8),
                  lineHeight: u(2) * 1.5,
                  color: ink,
                  textAlign: 'center',
                }}
              >
                {latex ? latexToReadable(v) : v}
              </Text>
            )}
          </View>
        );
      }
      default:
        // New block types may be added server-side — skip what we don't know.
        return null;
    }
  };

  // ── Header: eyebrow, title, (cover) subtitle ──
  const kicker = isCover
    ? htmlToText(
        String(
          (content.find((b) => b.type === 'text') as { value?: string } | undefined)?.value ??
            'Lecture',
        ),
      )
    : slideTypeLabel(slide.type);
  const eyebrow = (
    <Text
      style={{
        fontFamily: FONTS.monoBold,
        fontSize: u(1.6),
        lineHeight: u(1.6) * 1.5,
        color: accent,
        ...(theme.eyebrowUpper
          ? { textTransform: 'uppercase', letterSpacing: u(1.6) * 0.1 }
          : { fontStyle: 'italic', letterSpacing: u(1.6) * 0.02 }),
      }}
    >
      {kicker}
    </Text>
  );
  const titleSize = isCover ? u(8.5) : u(4.8);
  const title = (
    <Text
      style={{
        fontFamily: titleFam,
        fontSize: titleSize,
        lineHeight: titleSize * 1.05,
        letterSpacing: -titleSize * 0.015,
        color: ink,
      }}
    >
      {slide.title}
    </Text>
  );
  const subtitle =
    isCover && slide.subtitle ? (
      <Text
        style={{
          fontFamily: serifTitle ? 'InstrumentSerif_400Regular_Italic' : titleFam,
          fontSize: u(2.2),
          color: body,
          marginTop: u(1),
        }}
      >
        {htmlToText(slide.subtitle)}
      </Text>
    ) : null;

  // ── Body ──
  const blocks = isCover ? [] : content.map(renderBlock).filter((x) => x != null);
  const blockStack =
    blocks.length > 0 ? <View style={{ gap: u(1.2), flex: 1, minWidth: 0 }}>{blocks}</View> : null;
  const scroller = (children: ReactNode): ReactNode =>
    large ? (
      <ScrollView
        key={slide.id}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        {children}
      </ScrollView>
    ) : (
      <View style={{ flex: 1, overflow: 'hidden' }}>{children}</View>
    );

  const frame = (width: `${number}%`): ReactNode =>
    imageUri ? (
      <View
        style={{
          width,
          height: '100%',
          borderRadius: u(0.8),
          backgroundColor: c.surfaceP,
          borderWidth: 1,
          borderColor: c.line,
          padding: u(1),
        }}
      >
        <Image
          source={{ uri: imageUri }}
          style={{ flex: 1, borderRadius: u(0.4) }}
          resizeMode="contain"
        />
      </View>
    ) : null;

  let bodyEl: ReactNode = null;
  if (!isCover) {
    if (layout === 'image-full' && imageUri) {
      bodyEl = <View style={{ flex: 1, overflow: 'hidden' }}>{frame('100%')}</View>;
    } else if ((layout === 'image-right' || layout === 'image-left') && imageUri) {
      bodyEl = (
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            gap: u(3),
            marginTop: u(1.6),
            alignItems: 'flex-start',
            overflow: 'hidden',
          }}
        >
          {layout === 'image-left' ? frame('42%') : null}
          <View style={{ flex: 1, minWidth: 0, alignSelf: 'stretch' }}>{scroller(blockStack)}</View>
          {layout === 'image-right' ? frame('42%') : null}
        </View>
      );
    } else if (blockStack) {
      bodyEl = (
        <View style={{ flex: 1, marginTop: u(1.6), minWidth: 0 }}>{scroller(blockStack)}</View>
      );
    }
  }

  return (
    <View
      style={[
        s.slide,
        {
          backgroundColor: bg,
          paddingVertical: w * 0.06,
          paddingHorizontal: w * 0.07,
          justifyContent: isCover ? 'center' : 'flex-start',
          gap: u(1.4),
        },
      ]}
      onLayout={(e) => {
        const lw = e.nativeEvent.layout.width;
        if (lw && Math.abs(lw - w) > 0.5) setW(lw);
      }}
    >
      {w > 0 ? (
        <>
          {eyebrow}
          {title}
          {subtitle}
          {bodyEl}
          <Text
            style={{
              position: 'absolute',
              right: u(5),
              bottom: u(4),
              fontFamily: FONTS.mono,
              fontSize: u(1.4),
              color: numColor,
            }}
          >
            {slideNumber(num, total, theme.numStyle)}
          </Text>
        </>
      ) : null}
    </View>
  );
}

export const SlideView = memo(SlideViewBase);

/** 16:9 frame a SlideView fills. */
export function SlideFrame({
  children,
  radius = 12,
  border,
}: {
  children: ReactNode;
  radius?: number;
  border?: string;
}): JSX.Element {
  return (
    <View
      style={[
        s.frame,
        { borderRadius: radius, borderWidth: border ? 1 : 0, borderColor: border ?? 'transparent' },
      ]}
    >
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  slide: { flex: 1, alignSelf: 'stretch' },
  frame: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
});
