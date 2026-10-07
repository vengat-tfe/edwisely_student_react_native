// A single to-do row — 1:1 with the prototype's TaskRow().
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import type { MentoringTask } from '../types';
import { FONTS, ST, T, taskTone, typeMeta } from '../theme';
import { Chip, HexIcon, Icon } from './atoms';

export const TaskRow = ({
  task,
  onOpen,
}: {
  task: MentoringTask;
  onOpen: (id: string) => void;
}): JSX.Element => {
  const tt = taskTone(task.status);
  const meta = typeMeta(task.type);
  const TypeIcon = Icon[meta.icon];
  const overdue = task.status === 'overdue';
  const showSubmit = task.action === 'submit' && task.status !== 'done';

  return (
    <Touchable
      accessibilityLabel={task.title}
      onPress={() => onOpen(task.id)}
      style={[
        styles.row,
        { borderColor: overdue || task.status === 'changes' ? `${ST.danger}30` : T.line },
      ]}
    >
      <HexIcon size={40} from={meta.tone.solid} to={meta.tone.ink}>
        <TypeIcon size={17} color="#fff" />
      </HexIcon>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.badges}>
          <View style={[styles.typeBadge, { backgroundColor: meta.tone.soft }]}>
            <Text style={[styles.typeBadgeText, { color: meta.tone.ink }]}>{task.type}</Text>
          </View>
          {task.group ? (
            <View style={styles.groupBadge}>
              <Text style={styles.groupBadgeText}>GROUP</Text>
            </View>
          ) : null}
          {showSubmit ? (
            <View
              style={[
                styles.submitBadge,
                {
                  backgroundColor:
                    task.status === 'changes' ? ST.warningSoft : styles.submitBadge.backgroundColor,
                },
              ]}
            >
              <Icon.upload
                size={9}
                color={
                  task.status === 'changes' ? ST.warning : (styles.submitBadgeText.color as string)
                }
              />
              <Text
                style={[
                  styles.submitBadgeText,
                  task.status === 'changes' ? { color: ST.warning } : null,
                ]}
              >
                {task.status === 'changes' ? 'RESUBMIT' : 'SUBMIT'}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[styles.title, task.status === 'done' ? styles.titleDone : null]}
          numberOfLines={2}
        >
          {task.title}
        </Text>
        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Icon.clock size={11} color={overdue ? ST.danger : T.mutedSoft} />
            <Text style={[styles.metaText, { color: overdue ? ST.danger : T.muted }]}>
              {task.status === 'done' ? 'Completed' : `Due ${task.due}`}
            </Text>
          </View>
          {task.thread.length > 0 ? (
            <View style={styles.metaItem}>
              <Icon.message size={11} color={T.mutedSoft} />
              <Text style={styles.metaText}>{task.thread.length}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Chip bg={tt.bg} color={tt.fg}>
        {tt.label}
      </Chip>
    </Touchable>
  );
};

const styles = StyleSheet.create({
  row: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  typeBadge: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 5 },
  typeBadgeText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  groupBadge: {
    backgroundColor: '#F1E8F4',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
  },
  groupBadgeText: { fontSize: 8.5, fontFamily: FONTS.monoBold, color: '#6B3E78' },
  submitBadge: {
    backgroundColor: '#F1E8F4',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  submitBadgeText: { fontSize: 8.5, fontFamily: FONTS.monoBold, color: '#6B3E78' },
  title: {
    fontSize: 13,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    marginTop: 4,
    lineHeight: 17,
  },
  titleDone: {
    textDecorationLine: 'line-through',
    textDecorationColor: T.mutedSoft,
    color: T.muted,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted },
});
