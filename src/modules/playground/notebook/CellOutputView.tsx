// A code cell's output — the prototype's `PgNbOutput` / `PgNbTable` / `PgNbMetrics`.
//
// Four display kinds come back from the kernel (see services/kernel/kernelPython.ts):
// plain text, a DataFrame table, an `evaluate()` metrics report, and a matplotlib PNG.
// Plus stdout, stderr and a structured error with a jump-to-line button.
import { memo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { MonoBlock } from '../components';
import { FONTS, ST, T, TONE } from '../theme';
import type { KernelDisplay, ExecResult } from '../services/useKernel';

const isNumeric = (v: string): boolean => /^-?[\d.]+$/.test(v) || v === 'NaN';

/** A pandas DataFrame / Series, as a table with an index column. */
const NbTable = ({ d }: { d: Extract<KernelDisplay, { kind: 'table' }> }): JSX.Element => (
  <View style={styles.table}>
    <Text style={styles.tableHead}>
      {`${d.shape[0]} row${d.shape[0] === 1 ? '' : 's'} × ${d.shape[1]} column${
        d.shape[1] === 1 ? '' : 's'
      }${d.truncated ? ` · first ${d.rows.length} shown` : ''}`}
    </Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        <View style={styles.tr}>
          <Text style={[styles.th, styles.indexCell]} />
          {d.columns.map((c) => (
            <Text key={c} style={[styles.th, styles.cell]} numberOfLines={1}>
              {c}
            </Text>
          ))}
        </View>
        {d.rows.map((r, i) => (
          <View key={i} style={[styles.tr, i % 2 ? styles.trAlt : null]}>
            <Text style={[styles.td, styles.indexCell, styles.indexText]} numberOfLines={1}>
              {d.index[i]}
            </Text>
            {r.map((v, j) => (
              <Text
                key={j}
                style={[
                  styles.td,
                  styles.cell,
                  isNumeric(v) ? styles.tdRight : null,
                  v === 'NaN' ? styles.tdNaN : null,
                ]}
                numberOfLines={1}
              >
                {v}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  </View>
);

/** The `evaluate()` report: metric tiles, plus a confusion matrix for a classifier. */
const NbMetrics = ({ d }: { d: Extract<KernelDisplay, { kind: 'metrics' }> }): JSX.Element => {
  const max = d.confusion ? Math.max(1, ...d.confusion.matrix.flat()) : 1;
  return (
    <View style={styles.metrics}>
      <View style={styles.metricsHead}>
        <Icon.target size={15} color={TONE.solid} />
        <Text style={styles.metricsTitle}>
          {d.task === 'classification' ? 'Classification report' : 'Regression report'}
        </Text>
        <Text style={styles.metricsN}>on {d.n} rows</Text>
      </View>
      <View style={styles.tiles}>
        {d.metrics.map(([k, v, hint]) => (
          <View key={k} style={styles.tile}>
            <Text style={styles.tileKey}>{k.toUpperCase()}</Text>
            <Text style={styles.tileValue}>{v}</Text>
            {hint ? <Text style={styles.tileHint}>{hint}</Text> : null}
          </View>
        ))}
      </View>
      {d.confusion ? (
        <View style={styles.confusion}>
          <Text style={styles.tileKey}>CONFUSION MATRIX · ROWS ARE ACTUAL, COLUMNS PREDICTED</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.cmScroll}>
            <View>
              <View style={styles.cmRow}>
                <Text style={styles.cmLabelCell} />
                {d.confusion.labels.map((l) => (
                  <Text key={l} style={styles.cmHead} numberOfLines={1}>
                    {l}
                  </Text>
                ))}
              </View>
              {d.confusion.matrix.map((row, i) => (
                <View key={i} style={styles.cmRow}>
                  <Text style={styles.cmLabelCell} numberOfLines={1}>
                    {d.confusion?.labels[i]}
                  </Text>
                  {row.map((v, j) => {
                    const diag = i === j;
                    const a = v / max;
                    return (
                      <View
                        key={j}
                        style={[
                          styles.cmCell,
                          {
                            backgroundColor:
                              v === 0
                                ? T.surfaceAlt
                                : diag
                                  ? `rgba(26,148,98,${0.35 + a * 0.65})`
                                  : ST.dangerSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cmValue,
                            { color: v === 0 ? T.mutedSoft : diag ? '#fff' : ST.danger },
                          ]}
                        >
                          {v}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
};

/** A matplotlib figure. Its aspect ratio is fixed by the kernel's figsize (6.4 × 3.6). */
const NbImage = ({ src }: { src: string }): JSX.Element => (
  <Image source={{ uri: src }} style={styles.figure} resizeMode="contain" />
);

export const CellOutputView = memo(function CellOutputView({
  out,
  cellNo,
  onJump,
}: {
  out: ExecResult;
  cellNo: number;
  onJump?: (line: number) => void;
}): JSX.Element | null {
  const [tbOpen, setTbOpen] = useState(false);
  const empty = !out.stdout && !out.stderr && out.displays.length === 0 && !out.error;
  if (empty) return null;

  return (
    <View style={styles.wrap}>
      {out.stdout ? <MonoBlock>{out.stdout}</MonoBlock> : null}

      {out.displays.map((d, i) =>
        d.kind === 'table' ? (
          <NbTable key={i} d={d} />
        ) : d.kind === 'metrics' ? (
          <NbMetrics key={i} d={d} />
        ) : d.kind === 'image' ? (
          <NbImage key={i} src={d.src} />
        ) : (
          <MonoBlock key={i}>{d.text}</MonoBlock>
        ),
      )}

      {out.stderr && !out.error ? (
        <MonoBlock style={styles.warnBlock} textStyle={styles.warnText}>
          {out.stderr}
        </MonoBlock>
      ) : null}

      {out.error ? (
        <View style={styles.error}>
          <Text style={styles.errorTitle}>
            {out.error.ename}: {out.error.evalue}
          </Text>
          <View style={styles.errorActions}>
            {out.error.line ? (
              <Touchable
                accessibilityLabel={`Go to line ${out.error.line}`}
                onPress={() => out.error?.line && onJump?.(out.error.line)}
                style={styles.jumpBtn}
              >
                <Text style={styles.jumpText}>
                  Cell {cellNo} · line {out.error.line}
                </Text>
              </Touchable>
            ) : null}
            {out.error.tb ? (
              <Touchable
                accessibilityLabel={tbOpen ? 'Hide traceback' : 'Show traceback'}
                onPress={() => setTbOpen(!tbOpen)}
              >
                <Text style={styles.tbToggle}>{tbOpen ? 'Hide traceback' : 'Show traceback'}</Text>
              </Touchable>
            ) : null}
          </View>
          {tbOpen ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tbScroll}>
              <Text style={styles.tb}>{out.error.tb}</Text>
            </ScrollView>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 8 },

  // table
  table: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: T.surface,
  },
  tableHead: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tr: { flexDirection: 'row', backgroundColor: T.surface },
  trAlt: { backgroundColor: T.bg },
  th: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    color: T.ink,
    paddingVertical: 6,
    paddingHorizontal: 10,
    textAlign: 'right',
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  td: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.ink,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  tdRight: { textAlign: 'right' },
  tdNaN: { color: T.mutedSoft },
  cell: { minWidth: 86 },
  indexCell: { minWidth: 56 },
  indexText: { fontFamily: FONTS.monoBold, color: T.mutedSoft },

  // metrics
  metrics: {
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 12,
    // RN has no gradient fill on a View; the design's 160° soft→surface wash reads as the soft
    // tint at this size, so the tint is used flat (a one-off SVG gradient here would cost a
    // layer for an effect nobody can see behind the tiles).
    backgroundColor: TONE.soft,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  metricsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 11 },
  metricsTitle: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  metricsN: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexGrow: 1,
    flexBasis: 128,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  tileKey: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted, letterSpacing: 0.4 },
  tileValue: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.ink, marginTop: 3 },
  tileHint: { fontFamily: FONTS.sans, fontSize: 11, lineHeight: 15, color: T.muted, marginTop: 2 },

  confusion: { marginTop: 12 },
  cmScroll: { marginTop: 6 },
  cmRow: { flexDirection: 'row', alignItems: 'center' },
  cmHead: {
    width: 52,
    marginHorizontal: 3,
    textAlign: 'center',
    fontFamily: FONTS.sansSemibold,
    fontSize: 12,
    color: T.muted,
  },
  cmLabelCell: {
    width: 76,
    textAlign: 'right',
    paddingRight: 8,
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.muted,
  },
  cmCell: {
    width: 52,
    height: 30,
    marginHorizontal: 3,
    marginVertical: 3,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cmValue: { fontFamily: FONTS.monoBold, fontSize: 12 },

  // figure — 6.4 × 3.6 is the kernel's rcParams figsize
  figure: { width: '100%', aspectRatio: 6.4 / 3.6, borderRadius: 10, backgroundColor: '#fff' },

  warnBlock: { backgroundColor: ST.warningSoft },
  warnText: { color: ST.warning, fontSize: 11, lineHeight: 16 },

  error: {
    backgroundColor: ST.dangerSoft,
    borderWidth: 1,
    borderColor: `${ST.danger}33`,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  errorTitle: { fontFamily: FONTS.monoBold, fontSize: 12.5, lineHeight: 18, color: '#8E2418' },
  errorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 7,
    flexWrap: 'wrap',
  },
  jumpBtn: {
    borderWidth: 1,
    borderColor: `${ST.danger}55`,
    backgroundColor: T.surface,
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  jumpText: { fontFamily: FONTS.monoBold, fontSize: 11, color: ST.danger },
  tbToggle: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: '#8E2418' },
  tbScroll: { marginTop: 8 },
  tb: { fontFamily: FONTS.mono, fontSize: 11, lineHeight: 16, color: '#8E2418' },
});
