// "Output" sheet — the prototype's `sheet === 'output'`.
//
// Output | Errors | Files over one run's result, with the expected-vs-yours diff, the Run-all
// summary strip, "jump to line N" from a traceback, and the files the program wrote.
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { langOf } from '../constants';
import {
  Card,
  ExpectedDiff,
  GhostButton,
  MonoBlock,
  PrimaryButton,
  Segmented,
  Sheet,
  VerdictChip,
} from '../components';
import { FONTS, ST, T, TONE } from '../theme';
import type { AllRunSummary, CaseResult, OutFile, Snippet, TestCase } from '../types';
import { compare, definesButNeverCalls, errorLines } from '../utils';

export type OutTab = 'output' | 'errors' | 'files';

export const OutputSheet = ({
  snippet,
  testCase,
  current,
  allRun,
  tab,
  onTab,
  onClose,
  onEditInput,
  onRunAgain,
  onJumpToLine,
  onPickCase,
  onKeepFile,
}: {
  snippet: Snippet;
  testCase: TestCase;
  current: CaseResult;
  allRun: AllRunSummary | undefined;
  tab: OutTab;
  onTab: (t: OutTab) => void;
  onClose: () => void;
  onEditInput: () => void;
  onRunAgain: () => void;
  onJumpToLine: (n: number) => void;
  onPickCase: (i: number) => void;
  onKeepFile: (f: OutFile, existing: boolean) => void;
}): JSX.Element => {
  const { res, verdict } = current;
  const L = langOf(snippet.lang);
  const errText = res.compile || res.stderr;
  // The live engine reports neither timing nor memory, so those segments drop out rather than
  // showing a zero the engine never measured.
  const sub = [
    testCase.label,
    `${L.name} ${L.ver}`,
    res.ms != null ? `${res.ms} ms` : null,
    res.mem != null ? `${res.mem} MB` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const errs = errorLines(errText);
  const cmp =
    testCase.checkOn && res.status === 'ok' ? compare(res.stdout, testCase.expected, true) : null;

  return (
    <Sheet
      title={verdict.label}
      sub={sub}
      onClose={onClose}
      tall
      footer={
        <>
          <GhostButton label="Edit input" onPress={onEditInput} style={styles.flex1} />
          <PrimaryButton
            label="Run again"
            icon={Icon.refresh}
            onPress={onRunAgain}
            style={styles.footerPrimary}
          />
        </>
      }
    >
      {allRun ? (
        <View
          style={[
            styles.allRun,
            {
              backgroundColor:
                allRun.key === 'match'
                  ? ST.successSoft
                  : allRun.key === 'ran'
                    ? T.surfaceAlt
                    : ST.dangerSoft,
            },
          ]}
        >
          <Text
            style={[
              styles.allRunLabel,
              {
                color:
                  allRun.key === 'match' ? ST.success : allRun.key === 'ran' ? T.ink : ST.danger,
              },
            ]}
          >
            Run all · {allRun.label}
          </Text>
          {allRun.verdicts.map((x, i) => (
            <Touchable key={x.id} accessibilityLabel={x.label} onPress={() => onPickCase(i)}>
              <VerdictChip v={{ key: x.v.key, label: x.label.replace('Case ', '#') }} />
            </Touchable>
          ))}
        </View>
      ) : null}

      <Segmented<OutTab>
        items={[
          { key: 'output', label: 'Output' },
          { key: 'errors', label: errText ? 'Errors ●' : 'Errors' },
          { key: 'files', label: `Files${res.outFiles.length ? ` · ${res.outFiles.length}` : ''}` },
        ]}
        value={tab}
        onChange={onTab}
        style={styles.seg}
      />

      {tab === 'output' ? (
        <>
          {res.status === 'tle' ? (
            <MonoBlock style={styles.tle} textStyle={styles.tleText}>
              {`Stopped after about 5s. Often a loop that never ends.`}
            </MonoBlock>
          ) : null}
          {res.status === 'mle' ? (
            <MonoBlock style={styles.tle} textStyle={styles.tleText}>
              Ran out of memory (the limit is 256 MB). Often a list or array that keeps growing.
            </MonoBlock>
          ) : null}
          {res.status === 'ce' ? (
            <Text style={styles.ceNote}>It didn&apos;t compile, so nothing ran. See Errors.</Text>
          ) : null}

          {cmp ? (
            <ExpectedDiff cmp={cmp} />
          ) : res.status !== 'ce' && res.status !== 'tle' && res.status !== 'mle' ? (
            <MonoBlock style={styles.stdout}>{res.stdout || '(no output)'}</MonoBlock>
          ) : null}

          {res.status === 'ok' &&
          !res.stdout &&
          definesButNeverCalls(snippet.lang, snippet.code) ? (
            <View style={styles.hintRow}>
              <Icon.bulb size={14} color={TONE.solid} />
              <Text style={styles.hintText}>
                Your code defines a function but never calls it. Add a call and print the result.
              </Text>
            </View>
          ) : null}

          {res.outFiles.length > 0 ? (
            <Touchable accessibilityLabel="Show written files" onPress={() => onTab('files')}>
              <Text style={styles.filesLink}>
                Your program wrote {res.outFiles.length} file
                {res.outFiles.length > 1 ? 's' : ''} →
              </Text>
            </Touchable>
          ) : null}
        </>
      ) : tab === 'errors' ? (
        errText ? (
          <>
            <MonoBlock style={styles.stderr} textStyle={styles.stderrText}>
              {errText}
            </MonoBlock>
            {errs.length > 0 ? (
              <View style={styles.jumpRow}>
                <Text style={styles.jumpLabel}>Jump to</Text>
                {errs.map((n) => (
                  <Touchable
                    key={n}
                    accessibilityLabel={`Jump to line ${n}`}
                    onPress={() => onJumpToLine(n)}
                    style={styles.jumpBtn}
                  >
                    <Text style={styles.jumpBtnText}>Line {n}</Text>
                  </Touchable>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.muted}>No errors on this run.</Text>
        )
      ) : res.outFiles.length > 0 ? (
        <View style={styles.outFiles}>
          {res.outFiles.map((f) => {
            const existing = snippet.files.some((x) => x.name === f.name);
            return (
              <Card key={f.name} style={styles.outFileCard}>
                <View style={styles.outFileHead}>
                  <Icon.file size={15} color={TONE.solid} />
                  <Text style={styles.outFileName}>{f.name}</Text>
                  <Text style={[styles.outFileTag, { color: existing ? ST.warning : ST.success }]}>
                    {existing ? 'CHANGED' : 'NEW'}
                  </Text>
                  <Touchable
                    accessibilityLabel={existing ? `Replace ${f.name}` : `Keep ${f.name}`}
                    onPress={() => onKeepFile(f, existing)}
                    style={styles.outFileBtn}
                  >
                    <Text style={styles.outFileBtnText}>{existing ? 'Replace' : 'Keep'}</Text>
                  </Touchable>
                </View>
                <MonoBlock
                  style={styles.outFileBody}
                  textStyle={styles.outFileBodyText}
                  maxHeight={180}
                >
                  {f.content}
                </MonoBlock>
              </Card>
            );
          })}
        </View>
      ) : (
        <Text style={styles.muted}>This run didn&apos;t write any files.</Text>
      )}

      {!res.live ? (
        <Text style={styles.engineNote}>
          {res.fallback
            ? "Couldn't reach the execution service; this run was simulated on your device."
            : 'Runs are simulated on your device until the execution service is switched on.'}
        </Text>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  footerPrimary: { flex: 1.3 },
  seg: { marginBottom: 12 },

  allRun: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    marginBottom: 12,
  },
  allRunLabel: { fontFamily: FONTS.sansBold, fontSize: 12.5, marginRight: 'auto' },

  tle: { backgroundColor: ST.warningSoft },
  tleText: { color: ST.warning },
  ceNote: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: ST.danger },
  stdout: { minHeight: 50 },
  stderr: { backgroundColor: ST.dangerSoft },
  stderrText: { color: '#8E2418', fontSize: 11, lineHeight: 16 },

  hintRow: { flexDirection: 'row', gap: 6, marginTop: 9 },
  hintText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: T.muted },

  filesLink: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: TONE.ink, marginTop: 10 },

  jumpRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  jumpLabel: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  jumpBtn: {
    borderWidth: 1,
    borderColor: `${ST.danger}55`,
    backgroundColor: T.surface,
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  jumpBtnText: { fontFamily: FONTS.monoBold, fontSize: 12, color: ST.danger },

  muted: { fontFamily: FONTS.sans, fontSize: 13, color: T.mutedSoft },

  outFiles: { gap: 9 },
  outFileCard: { padding: 0, overflow: 'hidden' },
  outFileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  outFileName: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  outFileTag: { fontFamily: FONTS.monoBold, fontSize: 11 },
  outFileBtn: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  outFileBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.ink },
  outFileBody: { borderRadius: 0, borderTopWidth: 1, borderTopColor: T.lineSoft },
  outFileBodyText: { fontSize: 11, lineHeight: 16 },

  engineNote: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    lineHeight: 16,
    color: T.mutedSoft,
    marginTop: 12,
  },
});
