// Solution — reference approaches + walkthrough. MOCK: there is no
// reference-solution endpoint, so this is served from fakeData.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Chip, Eyebrow, PageHeader, Segmented, SecHead, cardStyle } from '../components';
import { DarkCodeEditor } from '../DarkCode';
import { useReferenceSolution } from '../hooks/useGoCode';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Solution'>;

export const SolutionScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const { data, isLoading } = useReferenceSolution(params.questionId);
  const [seg, setSeg] = useState<string>('');

  const approaches = data ?? [];
  const active = approaches.find((a) => a.id === seg) ?? approaches[0];

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Solution"
        subtitle="Reference approaches"
        onBack={() => navigation.goBack()}
      />
      {isLoading || !active ? (
        <Loader color={TONE.solid} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
          showsVerticalScrollIndicator={false}
        >
          <Segmented
            options={approaches.map((a) => ({ id: a.id, label: a.label }))}
            value={active.id}
            onChange={setSeg}
          />

          <View style={cardStyle}>
            <View style={styles.headRow}>
              <Eyebrow>Approach</Eyebrow>
              <Chip bg={ST.successSoft} color={ST.success} mono>
                {active.complexity}
              </Chip>
            </View>
            <Text style={styles.title}>{active.title}</Text>
            <Text style={styles.body}>{active.explanation}</Text>
            <View style={styles.complexRow}>
              {[
                ['Time', active.time],
                ['Space', active.space],
              ].map(([k, v]) => (
                <View key={k} style={styles.complexTile}>
                  <Eyebrow>{k}</Eyebrow>
                  <Text style={styles.complexValue}>{v}</Text>
                </View>
              ))}
            </View>
          </View>

          <View>
            <View style={styles.refHead}>
              <Eyebrow>Reference code · python</Eyebrow>
              <Touchable
                accessibilityLabel="Copy code"
                onPress={() => {
                  void Clipboard.setStringAsync(active.code);
                  showToast('Copied to clipboard');
                }}
              >
                <Text style={styles.copyText}>COPY</Text>
              </Touchable>
            </View>
            <View style={{ height: 220 }}>
              <DarkCodeEditor code={active.code} readOnly fileName="reference.py" />
            </View>
          </View>

          <View>
            <SecHead label="Walkthrough" />
            <View style={{ gap: 8 }}>
              {active.walkthrough.map((w, i) => (
                <View key={w.title} style={[cardStyle, styles.stepRow]}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.stepTitle}>{w.title}</Text>
                    <Text style={styles.stepSub}>{w.sub}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  refHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  copyText: { fontFamily: FONTS.monoBold, fontSize: 11, color: TONE.ink, letterSpacing: 0.4 },
  title: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, marginTop: 6 },
  body: { fontSize: 13.5, lineHeight: 22, color: T.ink, marginTop: 8, fontFamily: FONTS.sans },
  complexRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  complexTile: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
  },
  complexValue: { fontFamily: FONTS.monoBold, fontSize: 16, color: T.ink, marginTop: 4 },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNum: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: FONTS.monoBold, fontSize: 12, color: TONE.ink },
  stepTitle: { fontFamily: FONTS.serif, fontSize: 14.5, color: T.ink },
  stepSub: { fontSize: 12.5, color: T.muted, marginTop: 2 },
});
