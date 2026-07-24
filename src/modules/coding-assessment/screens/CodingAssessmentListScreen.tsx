// List of available coding assessments. Errors are GLOBAL — no inline error UI.
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';

import { useCodingAssessmentList } from '../hooks/useCodingAssessment';
import { T, FONTS } from '../theme';
import type { CodingAssessmentStackParamList, CodingTestItem } from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentList'>;

export const CodingAssessmentListScreen = ({ navigation }: Props): JSX.Element => {
  const { data, isLoading } = useCodingAssessmentList();
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Screen scroll={false} style={styles.screen}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Screen scroll={false} style={styles.screen}>
        <EmptyState title={t('states.emptyTitle')} body={t('codingAssessment.listEmpty')} />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} padded={false} style={styles.screen}>
      <FlatList<CodingTestItem>
        data={data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Touchable
            onPress={() => navigation.navigate('CodingAssessmentInstructions', { id: item.id })}
            style={styles.card}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.cardCode}>{item.code}</Text>
            </View>
            <Text style={styles.cardCourse} numberOfLines={1}>
              {item.course}
            </Text>
            <View style={styles.cardMeta}>
              <Text style={styles.metaItem}>
                {item.totalProblems} problem{item.totalProblems === 1 ? '' : 's'}
              </Text>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.metaItem}>{item.totalMarks} pts</Text>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.metaItem}>{item.durationMin} min</Text>
            </View>
          </Touchable>
        )}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  screen: { backgroundColor: T.bg },
  list: { padding: 16, gap: 12 },
  card: {
    backgroundColor: T.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    padding: 15,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: FONTS.sansSemiBold,
    color: T.ink,
    marginRight: 8,
  },
  cardCode: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.primaryInk,
    backgroundColor: T.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  cardCourse: { fontSize: 12, fontFamily: FONTS.sans, color: T.muted, marginBottom: 10 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaItem: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  metaDot: { fontSize: 11.5, color: T.mutedSoft },
});
