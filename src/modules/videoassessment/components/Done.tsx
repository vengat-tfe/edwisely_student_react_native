// Done view — the "answers submitted" confirmation. 1:1 with the prototype's Done().
import { ScrollView, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { C, F, lh } from '../theme';
import type { Assessment } from '../types';
import { Icon } from './Icon';
import { vs } from './styles';
import { Btn } from './ui';

interface Props {
  assessment: Assessment;
  answered: number;
  topInset: number;
  onExit: () => void;
  onResults: () => void;
  /** QA test-mode only: violation type → count for this run. Never set for a real test. */
  violations?: Record<string, number> | null;
}

/** QA-only violations report card — plain local counts, no backend involved. */
const ViolationsReport = ({ violations }: { violations: Record<string, number> }): JSX.Element => {
  const entries = Object.entries(violations).sort((x, y) => y[1] - x[1]);
  return (
    <View
      style={{
        backgroundColor: C.surface,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 14,
        padding: 15,
        gap: 10,
      }}
    >
      <Text style={{ fontFamily: F.mono700, fontSize: 10.5, letterSpacing: 0.5, color: C.primary }}>
        QA TEST MODE · VIOLATIONS REPORT
      </Text>
      {entries.length === 0 ? (
        <Text style={{ fontFamily: F.sans400, fontSize: 12.5, color: C.muted }}>
          No violations detected during this run.
        </Text>
      ) : (
        entries.map(([type, count]) => (
          <View
            key={type}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 6,
              borderBottomWidth: 1,
              borderBottomColor: C.line,
            }}
          >
            <Text style={{ fontFamily: F.sans600, fontSize: 13, color: C.ink }}>{type}</Text>
            <Text style={{ fontFamily: F.mono700, fontSize: 14, color: C.primaryInk }}>
              ×{count}
            </Text>
          </View>
        ))
      )}
    </View>
  );
};

export const Done = ({
  assessment: a,
  answered,
  topInset,
  onExit,
  onResults,
  violations,
}: Props): JSX.Element => (
  <View style={vs.view}>
    <View style={[vs.head, { paddingTop: topInset + 13 }]}>
      <Touchable style={vs.headBb} onPress={onExit} accessibilityLabel="Back">
        <Icon name="back" size={16} color={C.muted} />
      </Touchable>
      <View>
        <Text style={vs.headH1}>Submitted</Text>
        <Text style={vs.headSub}>
          {a.title} · {a.code}
        </Text>
      </View>
    </View>

    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[vs.pad, { gap: 15 }]}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          backgroundColor: C.surface,
          borderWidth: 1,
          borderColor: 'rgba(26,148,98,0.45)',
          borderRadius: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          padding: 17,
        }}
      >
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            backgroundColor: C.successSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="check" size={24} color={C.success} sw={2.4} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.sans700, fontSize: 15, color: C.ink }}>
            Answers submitted
          </Text>
          <Text style={{ fontFamily: F.sans400, fontSize: 12.5, color: C.muted, marginTop: 3 }}>
            {answered} of {a.questions.length} answered · uploads finishing in the background
          </Text>
        </View>
      </View>

      <View
        style={{
          backgroundColor: C.surfaceAlt,
          borderWidth: 1,
          borderColor: C.line,
          borderRadius: 14,
          paddingVertical: 14,
          paddingHorizontal: 15,
          flexDirection: 'row',
          gap: 11,
          alignItems: 'flex-start',
        }}
      >
        <Icon name="sparkles" size={17} color={C.primary} />
        <Text
          style={{
            flex: 1,
            fontFamily: F.sans400,
            fontSize: 12.5,
            color: C.ink,
            lineHeight: lh(12.5, 1.55),
          }}
        >
          Your responses will be analysed and graded. You&apos;ll be notified when your{' '}
          <Text style={{ fontFamily: F.sans700 }}>performance analysis</Text> is ready — confidence,
          delivery, pacing and per-question feedback.
        </Text>
      </View>

      {violations ? <ViolationsReport violations={violations} /> : null}

      <Btn label="Back to dashboard" variant="ghost" size="lg" onPress={onExit} />
      <Btn
        label="Preview results (demo)"
        variant="primary"
        size="lg"
        rightIcon="arrowR"
        onPress={onResults}
      />
    </ScrollView>
  </View>
);
