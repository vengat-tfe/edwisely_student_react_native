// A single counsellor pick row (prototype CounsellorRow) — used inside
// CounsellorLookup's "who would you like to talk to" step.
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { Counsellor } from '../types';
import { Avatar, Chip } from './atoms';

export const CounsellorRow = ({
  counsellor,
  selected,
  onPick,
  badge,
}: {
  counsellor: Counsellor;
  selected: boolean;
  onPick: (id: string) => void;
  badge?: string;
}): JSX.Element => {
  const detail = [counsellor.focusAreas, counsellor.languages].filter(Boolean).join(' · ');
  return (
    <Touchable
      accessibilityLabel={counsellor.name}
      onPress={() => onPick(counsellor.id)}
      style={[
        styles.row,
        {
          borderColor: selected ? C.plum.solid : T.line,
          backgroundColor: selected ? C.plum.soft : T.surface,
        },
      ]}
    >
      <Avatar initials={counsellor.avatar} size={34} from={C.lilac.solid} to={C.lilac.ink} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.nameRow}>
          <Text style={styles.name}>{counsellor.name}</Text>
          {badge ? (
            <Chip bg={C.lilac.soft} color={C.lilac.ink}>
              {badge}
            </Chip>
          ) : null}
        </View>
        {detail ? (
          <Text style={styles.detail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon.check size={15} color={C.plum.solid} /> : null}
    </Touchable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  detail: { fontSize: 11, color: T.muted, marginTop: 2, lineHeight: 15 },
});
