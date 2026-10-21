// Instructions view — purple gradient header + stat grid + "how this works" list +
// monitored-session warning + agree checkbox + sticky CTA. 1:1 with the prototype's
// Instructions().
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { RichHtml, Touchable, type RichHtmlColors, type RichHtmlFonts } from '@core/components';

import { videoassessmentRemote } from '../services/videoassessmentRemote';
import { C, F, lh } from '../theme';
import type { Assessment } from '../types';
import { Icon, type IconName } from './Icon';
import { vs } from './styles';
import { GradientFill } from './ui';

type FaceStatus = 'checking' | 'registered' | 'unregistered';

// Faculty description is HTML (rich-text editor output), so render it through the shared native
// RichHtml (react-native-render-html) rather than raw <Text>. Plain HTML only — descriptions
// don't carry LaTeX, and this module has no math/WebView path (see CLAUDE.md rich-content rules).
const DESC_FONTS: RichHtmlFonts = {
  sans: F.sans400,
  bold: F.sans700,
  italic: F.serifItalic,
  mono: F.mono400,
  monoBold: F.mono700,
};
const DESC_COLORS: RichHtmlColors = {
  ink: C.ink,
  muted: C.muted,
  primary: C.primary,
  line: C.line,
  surfaceAlt: C.surfaceAlt,
};
const DESC_TEXT_STYLE = {
  fontFamily: F.sans400,
  fontSize: 12.5,
  color: C.muted,
  lineHeight: lh(12.5, 1.5),
} as const;

/** getFacialFeatures — was called nowhere in the app before; this is its first real UI use.
 *  Purely informational: nothing here blocks starting the test, since enrollment
 *  (uploadFacialFeaturesV2) isn't wired yet either — this just tells the student what the
 *  backend currently has on file. */
const FaceRegistrationBadge = ({ testId }: { testId?: number }): JSX.Element | null => {
  const [status, setStatus] = useState<FaceStatus>('checking');
  useEffect(() => {
    if (testId == null) return; // demo path — no real registration to check
    let cancelled = false;
    videoassessmentRemote
      .getFacialFeatures(testId)
      .then((r) => {
        if (!cancelled) setStatus(r.features_count > 0 ? 'registered' : 'unregistered');
      })
      .catch(() => {
        if (!cancelled) setStatus('unregistered');
      });
    return () => {
      cancelled = true;
    };
  }, [testId]);

  if (testId == null || status === 'checking') return null;
  const registered = status === 'registered';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        alignSelf: 'flex-start',
        backgroundColor: registered ? C.successSoft : C.warningSoft,
        borderRadius: 999,
        paddingVertical: 6,
        paddingHorizontal: 12,
        marginTop: 11,
      }}
    >
      <Icon
        name={registered ? 'check' : 'user'}
        size={12}
        color={registered ? C.success : C.warning}
      />
      <Text
        style={{
          fontFamily: F.sans600,
          fontSize: 11.5,
          color: registered ? C.success : C.warning,
        }}
      >
        {registered ? 'Face registered' : 'Face not registered yet'}
      </Text>
    </View>
  );
};

/** The `.hex` watermark — a translucent hexagon bleeding off the header's top-right. */
const Hex = (): JSX.Element => (
  <Svg width={180} height={180} style={{ position: 'absolute', top: -28, right: -32 }}>
    <Polygon points="45,7.2 135,7.2 180,90 135,172.8 45,172.8 0,90" fill="rgba(255,255,255,0.09)" />
  </Svg>
);

const Stat = ({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: string | number;
}): JSX.Element => (
  <View style={vs.stat}>
    <View style={vs.statStl}>
      <Icon name={icon} size={14} color={C.primary} />
      <Text style={vs.statStlTx}>{label}</Text>
    </View>
    <Text style={vs.statStv}>{value}</Text>
  </View>
);

interface Props {
  assessment: Assessment;
  agreed: boolean;
  topInset: number;
  bottomInset: number;
  onExit: () => void;
  onToggleAgree: () => void;
  onContinue: () => void;
  /** Real test id — drives the face-registration status badge (real tests only). */
  testId?: number;
}

export const Instructions = ({
  assessment: a,
  agreed,
  topInset,
  bottomInset,
  onExit,
  onToggleAgree,
  onContinue,
  testId,
}: Props): JSX.Element => {
  const n = a.questions.length;
  const scrollRef = useRef<ScrollView>(null);
  // Description HTML wraps inside the padded card: screen pad (16×2) + card pad (14×2) = 60.
  const { width } = useWindowDimensions();
  const descWidth = width - 60;
  const toggle = (): void => {
    onToggleAgree();
    // Prototype scrolls to the CTA when the box is ticked.
    if (!agreed) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };
  return (
    <View style={vs.view}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={vs.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        <View style={[vs.gradHead, { paddingTop: topInset + 6 }]}>
          <GradientFill
            stops={[
              { offset: 0, color: '#5A3066' },
              { offset: 0.55, color: '#7E4A8E' },
              { offset: 1, color: '#B38FC4' },
            ]}
          />
          <Hex />
          <View style={vs.headRow}>
            <Touchable style={vs.backbtn} onPress={onExit} accessibilityLabel="Exit">
              <Icon name="back" size={18} color="#fff" />
            </Touchable>
            <View>
              <Text style={vs.eyebrow}>Video Assessment</Text>
              <Text style={vs.eyebrowSub}>
                {a.course} · {a.code}
              </Text>
            </View>
          </View>
          <Text style={vs.gradEyebrow}>SPOKEN VIDEO VIVA</Text>
          <Text style={vs.gradTitle}>{a.title}</Text>
        </View>

        <View style={vs.pad}>
          <View style={vs.statGrid}>
            <View style={vs.statRow}>
              <Stat icon="video" label="Questions" value={n} />
              <Stat icon="target" label="Total marks" value={a.totalMarks} />
            </View>
            <View style={vs.statRow}>
              <Stat icon="clock" label="Prep / Q" value={`${a.prepSec}s`} />
              <Stat icon="refresh" label="Takes / Q" value={`Up to ${a.maxAttempts}`} />
            </View>
          </View>

          <FaceRegistrationBadge testId={testId} />

          {/* Faculty-authored description — its own section, hidden when blank (mirrors the
              objective/adaptive intro's "Description" card). */}
          {a.description ? (
            <>
              <View style={vs.insHead}>
                <Text style={vs.insHeadH2}>Description</Text>
                <Text style={vs.insHeadEb}>· from your faculty</Text>
              </View>
              <View style={vs.insCard}>
                <RichHtml
                  html={a.description}
                  fonts={DESC_FONTS}
                  colors={DESC_COLORS}
                  textStyle={DESC_TEXT_STYLE}
                  contentWidth={descWidth}
                  compact
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : null}

          <View style={vs.insHead}>
            <Text style={vs.insHeadH2}>How this works</Text>
            <Text style={vs.insHeadEb}>· read before you start</Text>
          </View>
          {a.instructions.map((t, i) => (
            <View key={i} style={vs.insCard}>
              <View style={vs.insNum}>
                <Text style={vs.insNumTx}>{i + 1}</Text>
              </View>
              <Text style={vs.insCardTx}>{t}</Text>
            </View>
          ))}

          <View style={[vs.warnBanner, { marginTop: 6 }]}>
            <Icon name="shield" size={18} color={C.warning} />
            <Text style={vs.warnBannerTx}>
              This is a <Text style={{ fontFamily: F.sans700 }}>monitored</Text> session. Tab
              switches, focus loss and network drops are logged and may flag your attempt for
              review.
            </Text>
          </View>

          <Touchable style={[vs.agree, agreed && vs.agreeOn, { marginTop: 11 }]} onPress={toggle}>
            <View style={[vs.checkbox, agreed && vs.checkboxOn]}>
              {agreed ? <Icon name="check" size={13} color="#fff" sw={2.4} /> : null}
            </View>
            <Text style={vs.agreeTx}>
              I&apos;m ready to be recorded and I agree to take this assessment in a monitored
              session.
            </Text>
          </Touchable>
        </View>
      </ScrollView>

      <View style={[vs.stickyCta, { paddingBottom: 13 + bottomInset }]}>
        <Touchable
          style={[vs.startBtn, { opacity: agreed ? 1 : 0.55 }]}
          onPress={onContinue}
          disabled={!agreed}
        >
          <Icon name="arrowR" size={16} color="#fff" />
          <Text style={vs.startBtnTx}>Continue to system check</Text>
        </Touchable>
      </View>
    </View>
  );
};
