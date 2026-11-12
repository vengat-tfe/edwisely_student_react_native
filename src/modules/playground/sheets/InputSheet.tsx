// "Input" sheet — the prototype's `sheet === 'input'`.
//
// Owns everything about what a run reads and what it should print: the case chips, typed stdin
// vs a data file, and the optional expected-output check.
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FilterPill, GhostButton, PrimaryButton, Segmented, Sheet } from '../components';
import { FONTS, ST, T, TONE } from '../theme';
import type { CaseResult, Snippet, TestCase } from '../types';
import { fmtBytes } from '../utils';

export const InputSheet = ({
  snippet,
  caseIdx,
  results,
  onClose,
  onPickCase,
  onAddCase,
  onRemoveCase,
  onPatchCase,
  onUploadAsInput,
  onRun,
  fileError,
}: {
  snippet: Snippet;
  caseIdx: number;
  results: Record<string, CaseResult>;
  onClose: () => void;
  onPickCase: (i: number) => void;
  onAddCase: () => void;
  onRemoveCase: (c: TestCase) => void;
  onPatchCase: (id: string, patch: Partial<TestCase>) => void;
  onUploadAsInput: () => void;
  onRun: () => void;
  fileError: string | null;
}): JSX.Element | null => {
  const cs = snippet.cases[caseIdx];
  if (!cs) return null;
  const fromFile = cs.src !== 'text';

  return (
    <Sheet
      title="Input"
      sub="What your program reads, and what it should print"
      onClose={onClose}
      tall
      footer={
        <PrimaryButton
          label={`Run ${cs.label}`}
          icon={Icon.play}
          onPress={onRun}
          style={styles.footerPrimary}
        />
      }
    >
      {/* case chips + add */}
      <View style={styles.chipRow}>
        {snippet.cases.map((c, i) => {
          const r = results[`${snippet.id}:${c.id}`];
          const on = i === caseIdx;
          return (
            <Touchable
              key={c.id}
              accessibilityLabel={c.label}
              onPress={() => onPickCase(i)}
              style={[styles.caseChip, on ? styles.caseChipOn : null]}
            >
              {r ? (
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        r.verdict.key === 'match'
                          ? ST.success
                          : r.verdict.key === 'ran'
                            ? T.mutedSoft
                            : ST.danger,
                    },
                  ]}
                />
              ) : null}
              <Text style={[styles.caseChipText, on ? styles.caseChipTextOn : null]}>
                {c.label}
              </Text>
            </Touchable>
          );
        })}
        <FilterPill label="Case" icon={Icon.plus} dashed onPress={onAddCase} />
      </View>

      <Segmented<'text' | 'file'>
        items={[
          { key: 'text', label: 'Type it' },
          { key: 'file', label: 'From a file' },
        ]}
        value={fromFile ? 'file' : 'text'}
        onChange={(k) => {
          if (k === 'text') onPatchCase(cs.id, { src: 'text' });
          else if (!fromFile) onPatchCase(cs.id, { src: snippet.files[0]?.id ?? 'pick' });
        }}
        style={styles.seg}
      />

      {!fromFile ? (
        <TextInput
          value={cs.stdin}
          onChangeText={(v) => onPatchCase(cs.id, { stdin: v })}
          multiline
          placeholder="One value per line, or space-separated"
          placeholderTextColor={T.mutedSoft}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          style={styles.stdin}
        />
      ) : (
        <View>
          {snippet.files.length > 0 ? (
            <View style={styles.fileList}>
              {snippet.files.map((f) => {
                const on = cs.src === f.id;
                return (
                  <Touchable
                    key={f.id}
                    accessibilityLabel={f.name}
                    onPress={() => onPatchCase(cs.id, { src: f.id })}
                    style={[styles.fileRow, on ? styles.fileRowOn : null]}
                  >
                    <Icon.file size={15} color={on ? TONE.solid : T.muted} />
                    <Text style={styles.fileName}>{f.name}</Text>
                    <Text style={styles.fileSize}>{fmtBytes(f.content.length)}</Text>
                  </Touchable>
                );
              })}
            </View>
          ) : (
            <Text style={styles.noFiles}>No data files yet.</Text>
          )}
          <GhostButton
            label="Upload a file as input"
            icon={Icon.upload}
            onPress={onUploadAsInput}
            style={styles.upload}
            textStyle={styles.uploadText}
          />
        </View>
      )}

      {/* "Check against expected output" — always visible, not only when on. */}
      <View style={styles.checkRow}>
        <Switch
          value={cs.checkOn}
          onValueChange={(v) => onPatchCase(cs.id, { checkOn: v })}
          trackColor={{ true: TONE.soft, false: T.line }}
          thumbColor={cs.checkOn ? TONE.solid : T.surface}
          accessibilityLabel="Check against expected output"
        />
        <Text style={styles.checkLabel}>Check against expected output</Text>
      </View>

      {cs.checkOn ? (
        <TextInput
          value={cs.expected}
          onChangeText={(v) => onPatchCase(cs.id, { expected: v })}
          multiline
          placeholder="What it should print"
          placeholderTextColor={T.mutedSoft}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          style={styles.expected}
        />
      ) : null}

      {snippet.cases.length > 1 ? (
        <Touchable
          accessibilityLabel={`Remove ${cs.label}`}
          onPress={() => onRemoveCase(cs)}
          style={styles.removeRow}
        >
          <Icon.trash size={14} color={ST.danger} />
          <Text style={styles.removeText}>Remove {cs.label}</Text>
        </Touchable>
      ) : null}

      {fileError ? <Text style={styles.error}>{fileError}</Text> : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  footerPrimary: { flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  caseChip: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  caseChipOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  caseChipText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  caseChipTextOn: { fontFamily: FONTS.sansBold, color: TONE.ink },
  dot: { width: 7, height: 7, borderRadius: 4 },

  seg: { marginBottom: 10 },

  stdin: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    paddingTop: 10,
    paddingRight: 12,
    paddingBottom: 10,
    paddingLeft: 12,
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 19,
    color: T.ink,
    textAlignVertical: 'top',
  },
  expected: {
    minHeight: 90,
    marginTop: 9,
    borderWidth: 1,
    borderColor: `${TONE.solid}40`,
    borderRadius: 10,
    backgroundColor: T.surface,
    paddingTop: 10,
    paddingRight: 12,
    paddingBottom: 10,
    paddingLeft: 12,
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 19,
    color: T.ink,
    textAlignVertical: 'top',
  },

  fileList: { gap: 7 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  fileRowOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  fileName: { flex: 1, fontFamily: FONTS.mono, fontSize: 13, color: T.ink },
  fileSize: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  noFiles: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    paddingTop: 6,
    paddingBottom: 10,
  },
  upload: { width: '100%', height: 40, marginTop: 9 },
  uploadText: { fontSize: 13 },

  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 14 },
  checkLabel: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },

  removeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  removeText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ST.danger },

  error: { marginTop: 10, fontFamily: FONTS.sans, fontSize: 12.5, color: ST.danger },
});
