// The notebook's cells — the prototype's `PgmCells`.
//
// A markdown cell renders as prose and becomes a text box when tapped; a code cell carries its
// `[N]` counter, a Run button, a delete, the editor and its output. Two dashed buttons at the
// bottom add a cell.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { Card } from '../components';
import { FONTS, ST, T, TONE, inkOn } from '../theme';
import type { ExecResult } from '../services/useKernel';
import type { CellType, NotebookCell } from '../types';
import { CellOutputView } from './CellOutputView';
import { CodeCell } from './CodeCell';
import { Markdown } from './Markdown';

export interface CellRunner {
  busy: boolean;
  runningId: string | null;
  queued: string[];
  runOne: (id: string) => void;
}

export const CellList = ({
  cells,
  outputs,
  runner,
  onChangeCell,
  onDeleteCell,
  onAddCell,
}: {
  cells: NotebookCell[];
  /** Latest kernel result per cell id. Kept out of the cell so a re-run doesn't rewrite state. */
  outputs: Record<string, ExecResult | undefined>;
  runner: CellRunner;
  onChangeCell: (id: string, src: string) => void;
  onDeleteCell: (id: string) => void;
  onAddCell: (type: CellType) => void;
}): JSX.Element => {
  const [editMd, setEditMd] = useState<string | null>(null);
  const [jump, setJump] = useState<{ id: string; line: number } | null>(null);

  return (
    <View style={styles.list}>
      {cells.map((c, i) => {
        if (c.type === 'md') {
          return (
            <View key={c.id} style={styles.mdWrap}>
              {editMd === c.id ? (
                <View>
                  <TextInput
                    value={c.src}
                    onChangeText={(v) => onChangeCell(c.id, v)}
                    multiline
                    autoFocus
                    placeholder="# heading, **bold**, - list"
                    placeholderTextColor={T.mutedSoft}
                    style={styles.mdInput}
                  />
                  <View style={styles.mdActions}>
                    <Touchable
                      accessibilityLabel="Done editing note"
                      onPress={() => setEditMd(null)}
                    >
                      <Text style={styles.mdDone}>Done</Text>
                    </Touchable>
                    {cells.length > 1 ? (
                      <Touchable
                        accessibilityLabel="Delete note"
                        onPress={() => onDeleteCell(c.id)}
                      >
                        <Text style={styles.mdDelete}>Delete note</Text>
                      </Touchable>
                    ) : null}
                  </View>
                </View>
              ) : (
                <Touchable accessibilityLabel="Edit note" onPress={() => setEditMd(c.id)}>
                  <Markdown src={c.src} />
                </Touchable>
              )}
            </View>
          );
        }

        const running = runner.runningId === c.id;
        const queued = runner.queued.includes(c.id);
        const out = outputs[c.id];

        return (
          <Card key={c.id} style={[styles.codeCard, running ? styles.codeCardRunning : null]}>
            <View style={styles.cellHead}>
              <Text style={[styles.count, running ? styles.countRunning : null]}>
                [{running ? '*' : queued ? '·' : c.count || ' '}]
              </Text>
              <Text style={styles.cellNo}>CELL {i + 1}</Text>
              {cells.length > 1 ? (
                <Touchable
                  accessibilityLabel={`Delete cell ${i + 1}`}
                  onPress={() => onDeleteCell(c.id)}
                  style={styles.deleteBtn}
                >
                  <Icon.trash size={13} color={T.mutedSoft} />
                </Touchable>
              ) : null}
              <Touchable
                accessibilityLabel={`Run cell ${i + 1}`}
                onPress={() => runner.runOne(c.id)}
                disabled={runner.busy}
                style={[
                  styles.runBtn,
                  running ? styles.runBtnActive : null,
                  runner.busy && !running ? styles.dim : null,
                ]}
              >
                {running ? null : <Icon.play size={10} color={inkOn(TONE.solid)} />}
                <Text style={[styles.runText, running ? styles.runTextActive : null]}>
                  {running ? 'Running' : 'Run'}
                </Text>
              </Touchable>
            </View>

            <CodeCell
              value={c.src}
              onChange={(v) => {
                onChangeCell(c.id, v);
                if (jump?.id === c.id) setJump(null);
              }}
              fontSize={12}
              errLine={jump?.id === c.id ? jump.line : null}
            />

            {out ? (
              <CellOutputView
                out={out}
                cellNo={i + 1}
                onJump={(line) => setJump({ id: c.id, line })}
              />
            ) : null}
          </Card>
        );
      })}

      <View style={styles.addRow}>
        <Touchable
          accessibilityLabel="Add a code cell"
          onPress={() => onAddCell('code')}
          style={styles.addBtn}
        >
          <Icon.plus size={13} color={T.muted} />
          <Text style={styles.addText}>Code</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Add a note"
          onPress={() => {
            onAddCell('md');
          }}
          style={styles.addBtn}
        >
          <Icon.plus size={13} color={T.muted} />
          <Text style={styles.addText}>Note</Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  list: { gap: 12 },
  dim: { opacity: 0.5 },

  mdWrap: { padding: 2 },
  mdInput: {
    borderWidth: 1,
    borderColor: `${TONE.solid}66`,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 19,
    color: T.ink,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  mdActions: { flexDirection: 'row', gap: 14, marginTop: 6 },
  mdDone: { fontFamily: FONTS.sansBold, fontSize: 13, color: TONE.ink },
  mdDelete: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ST.danger },

  // card — padding 9px 10px 10px
  codeCard: { paddingTop: 9, paddingRight: 10, paddingBottom: 10, paddingLeft: 10 },
  codeCardRunning: { borderColor: `${TONE.solid}66` },
  cellHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 7 },
  count: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.mutedSoft },
  countRunning: { color: TONE.solid },
  cellNo: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  deleteBtn: {
    marginLeft: 'auto',
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 8,
    backgroundColor: TONE.solid,
  },
  runBtnActive: { backgroundColor: TONE.soft },
  runText: { fontFamily: FONTS.sansBold, fontSize: 12, color: inkOn(TONE.solid) },
  runTextActive: { color: TONE.ink },

  addRow: { flexDirection: 'row', gap: 8 },
  addBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.muted },
});
