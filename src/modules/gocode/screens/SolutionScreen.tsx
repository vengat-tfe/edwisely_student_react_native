// Solution — two tabs: the model "Reference Solution" and the student's own
// "Submitted Solution", both from getGoCodeReferenceSolution.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader } from '@core/components';

import { PageHeader, Segmented } from '../components';
import { DarkCodeEditor } from '../DarkCode';
import { Icon } from '../Icons';
import { useReferenceSolution } from '../hooks/useGoCode';
import { FONTS, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Solution'>;
type Tab = 'reference' | 'submitted';

const EXT: Record<string, string> = {
  python: 'py',
  javascript: 'js',
  typescript: 'ts',
  java: 'java',
  'c++': 'cpp',
  c: 'c',
  go: 'go',
  rust: 'rs',
};
const fileFor = (base: string, lang: string): string =>
  `${base}.${EXT[lang.toLowerCase()] ?? 'txt'}`;

export const SolutionScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const { data, isLoading } = useReferenceSolution(params.categoryLevelId, params.questionId);
  const [tab, setTab] = useState<Tab>('reference');

  const ref = data?.reference_solution;
  const sub = data?.submitted_solution;
  const isRef = tab === 'reference';
  const source = isRef ? ref?.source : sub?.source;
  // Both tabs are the same question → same language; derive one label for the filename.
  const lang = ref?.language ?? sub?.compiler_name?.split(/[\s\d.]+/)[0] ?? '';
  const footer = isRef
    ? (ref?.language ?? 'reference').toUpperCase()
    : [sub?.compiler_name, sub?.compiler_version_name].filter(Boolean).join(' · ') || 'SUBMITTED';

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Solution"
        subtitle="Reference & your submission"
        onBack={() => navigation.goBack()}
      />
      {isLoading ? (
        <Loader color={TONE.solid} />
      ) : (
        <View style={styles.body}>
          <View style={styles.segWrap}>
            <Segmented
              options={[
                { id: 'reference', label: 'Reference Solution' },
                { id: 'submitted', label: 'Submitted Solution' },
              ]}
              value={tab}
              onChange={(id) => setTab(id as Tab)}
            />
          </View>
          {source ? (
            <View style={[styles.codeWrap, { paddingBottom: insets.bottom + 16 }]}>
              <DarkCodeEditor
                code={source}
                readOnly
                fileName={fileFor(isRef ? 'reference' : 'solution', lang)}
                footer={footer}
              />
            </View>
          ) : (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Icon.code size={22} color={T.mutedSoft} />
              </View>
              <Text style={styles.emptyText}>
                {isRef
                  ? 'No reference solution is available for this problem yet.'
                  : "You haven't submitted a solution to this problem yet."}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  body: { flex: 1 },
  segWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  codeWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 14,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: T.muted,
    textAlign: 'center',
  },
});
