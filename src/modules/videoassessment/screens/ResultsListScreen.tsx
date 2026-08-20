// Results overview — total marks card + a tappable row per question. 1:1 with the
// prototype's ResultsList().
import { ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { SystemBars } from 'react-native-edge-to-edge';

import { Loader, Touchable } from '@core/components';

import { Icon } from '../components/Icon';
import { ResultsGate } from '../components/ResultsGate';
import { vs } from '../components/styles';
import { Chip, GradientFill, Pill } from '../components/ui';
import { useResults } from '../hooks/useVideoassessment';
import { C, F, lh } from '../theme';
import type { VideoassessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<VideoassessmentStackParamList, 'VideoAssessmentResults'>;

export const ResultsListScreen = (): JSX.Element => {
  const route = useRoute<RouteProp<VideoassessmentStackParamList, 'VideoAssessmentResults'>>();
  const testId = route.params?.testId;
  const { data: a, isPending, isError, error, refetch } = useResults(testId);
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();

  useFocusEffect(
    useCallback(() => {
      SystemBars.setStyle({ statusBar: 'dark' });
      return () => SystemBars.setStyle({ statusBar: 'light' });
    }, []),
  );

  if (isError) {
    return <ResultsGate error={error} onRetry={() => void refetch()} topInset={insets.top} />;
  }

  if (isPending || !a) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Loader label="Loading results…" color={C.primary} />
      </View>
    );
  }

  const pct = Math.round((a.scored / a.totalMarks) * 100);
  return (
    <View style={vs.screen}>
      <View style={[vs.head, { paddingTop: insets.top + 13 }]}>
        <Touchable style={vs.headBb} onPress={() => nav.goBack()} accessibilityLabel="Back">
          <Icon name="back" size={16} color={C.muted} />
        </Touchable>
        <View>
          <Text style={vs.headH1}>{a.title}</Text>
          <Text style={vs.headSub}>
            {a.code} · {a.section}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[vs.pad, { gap: 13 }]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            borderRadius: 16,
            overflow: 'hidden',
            paddingVertical: 18,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <GradientFill
            stops={[
              { offset: 0, color: '#7E4A8E' },
              { offset: 1, color: '#5A3066' },
            ]}
          />
          <View>
            <Text
              style={{
                fontFamily: F.mono700,
                fontSize: 11,
                letterSpacing: 0.5,
                color: '#fff',
                opacity: 0.85,
                textTransform: 'uppercase',
              }}
            >
              Total assessment marks
            </Text>
            <Text
              style={{
                fontFamily: F.mono700,
                fontSize: 30,
                color: '#fff',
                marginTop: 4,
                // CSS line-height:1 (=30) clips the tall mono digits in RN and shrinks
                // the card; give the glyph room so it renders in full.
                lineHeight: 38,
              }}
            >
              {a.scored}
              <Text style={{ fontFamily: F.sans500, fontSize: 15, opacity: 0.8 }}>
                /{a.totalMarks}
              </Text>
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Pill
              label={`${pct}%`}
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
              textStyle={{ color: '#fff' }}
            />
            <Text
              style={{
                fontFamily: F.sans400,
                fontSize: 11,
                color: '#fff',
                opacity: 0.85,
                marginTop: 6,
              }}
            >
              {a.questions.length} video responses
            </Text>
          </View>
        </View>

        <Text
          style={{
            fontFamily: F.mono700,
            fontSize: 10.5,
            color: C.muted,
            textTransform: 'uppercase',
            letterSpacing: 0.4,
          }}
        >
          Part 1 · Questions
        </Text>
        <View style={{ gap: 8 }}>
          {a.questions.map((q, i) => (
            <Touchable
              key={i}
              style={vs.qrow}
              onPress={() => nav.navigate('VideoAssessmentResultQ', { index: i, testId })}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: C.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="video" size={17} color={C.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 3 }}
                >
                  <Chip
                    label={q.id}
                    mono
                    style={{ paddingVertical: 2, paddingHorizontal: 7 }}
                    textStyle={{ fontSize: 10 }}
                  />
                  <Text style={{ fontFamily: F.mono700, fontSize: 10, color: C.danger }}>
                    {q.diff}
                  </Text>
                </View>
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: F.sans400,
                    fontSize: 12.5,
                    color: C.ink,
                    lineHeight: lh(12.5, 1.4),
                  }}
                >
                  {q.q}
                </Text>
              </View>
              <Text style={vs.qscore}>
                {q.score}
                <Text style={{ fontFamily: F.sans500, fontSize: 10, color: C.mutedSoft }}>/10</Text>
              </Text>
            </Touchable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};
