// The notebook — the prototype's `PgmNbScreen`, one screen for both modes.
//
//   mode 'pg' → a Playground notebook: Save, a Data sheet, a Variables sheet
//   mode 'ml' → an ML problem's notebook: a Steps counter, a Task sheet, and Submit
//
// The kernel is a hidden WebView running Pyodide (services/kernel/). It boots on mount, so the
// first paint shows "Starting Python…" rather than pretending to be ready. Cell outputs are held
// in screen state, not the slice: a result belongs to this kernel session, and a result restored
// from disk after a restart would be a result nobody can reproduce.
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { showAlert, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { Card, Eyebrow, GhostButton, PrimaryButton, Sheet } from '../components';
import { KernelChip } from '../notebook/KernelChip';
import { CellList } from '../notebook/CellList';
import { SaveSheet } from '../sheets/SaveSheet';
import { DATASETS, DATASET_ABOUT } from '../services/datasets';
import { mlProblem, stepDone, tierFor } from '../services/mlProblems';
import { useKernel, type ExecResult } from '../services/useKernel';
import {
  addMlSubmission,
  ensureMl,
  patchSnippet,
  selectActiveSnippet,
  selectPlaygroundState,
  setMlCells,
  setMlFacts,
  setNotebookCells,
  setNotebookVars,
  upsertNotebookHistory,
} from '../store/slice';
import { FONTS, ST, T, TIER_C, TONE } from '../theme';
import type { CellType, MlTier, NotebookCell, PlaygroundStackParamList } from '../types';
import { csvInfo, fmtBytes, isDirty, nbCode, newCell, pgId } from '../utils';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;
type SheetName = 'data' | 'vars' | 'steps' | 'task' | 'save';

/** Coalesce a notebook session into one history row for this long (prototype: 15 minutes). */
const SESSION_WINDOW_MS = 15 * 60_000;

const fmtMetric = (task: string, v: number): string =>
  task === 'regression' ? v.toFixed(2) : `${Math.round(v * 100)}%`;

export const NotebookScreen = (): JSX.Element | null => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { mode, problemId } = useRoute<RouteProp<PlaygroundStackParamList, 'Notebook'>>().params;
  const isMl = mode === 'ml';

  const state = useAppSelector(selectPlaygroundState);
  const snippet = useAppSelector(selectActiveSnippet);
  const kernel = useKernel();

  // The problem's starter cells are created on first visit; after that the student's own cells
  // are what persists (store/persist.ts keeps `ml`).
  useEffect(() => {
    if (isMl && problemId) {
      const p = mlProblem(problemId);
      dispatch(ensureMl({ problemId: p.id, starter: p.starter() }));
    }
  }, [dispatch, isMl, problemId]);

  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [saveName, setSaveName] = useState('');
  const [saveTags, setSaveTags] = useState<string[]>([]);
  const [outputs, setOutputs] = useState<Record<string, ExecResult | undefined>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [queued, setQueued] = useState<string[]>([]);
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState<
    { error: string } | { score: number; tier: MlTier['name'] | null } | null
  >(null);
  const stopped = useRef(false);

  // ── which notebook are we on ──
  // An ML problem is named by the route (MlProblemScreen passes it); a playground notebook is
  // whichever snippet is active.
  const problem = isMl ? mlProblem(problemId ?? '') : null;
  const ml = problem ? state.ml[problem.id] : undefined;

  const cells: NotebookCell[] = isMl ? (ml?.cells ?? []) : (snippet?.cells ?? []);
  const files = isMl
    ? problem
      ? [{ id: 'd', name: problem.data, content: DATASETS[problem.data] ?? '' }]
      : []
    : (snippet?.files ?? []);

  // Run all writes an execution counter per cell, one await apart. `cells` in those closures is
  // the array as it was when the loop STARTED, so mapping over it would overwrite each previous
  // cell's counter and only the last would survive. The ref always holds the latest.
  const cellsRef = useRef(cells);
  cellsRef.current = cells;

  const setCells = useCallback(
    (next: NotebookCell[]) => {
      if (isMl && problem) dispatch(setMlCells({ problemId: problem.id, cells: next }));
      else if (snippet) dispatch(setNotebookCells({ snippetId: snippet.id, cells: next }));
    },
    [dispatch, isMl, problem, snippet],
  );

  if (!isMl && !snippet) return null;
  if (isMl && !problem) return null;

  const dirty = snippet ? isDirty(snippet) : false;
  const vars = snippet ? state.nbVars[snippet.id] : undefined;
  const steps =
    isMl && problem?.steps
      ? problem.steps.map((s) => ({ ...s, ok: stepDone(s, ml?.facts ?? null) }))
      : null;

  // ── running ──

  const recordResult = (cell: NotebookCell, res: ExecResult, index: number): void => {
    setOutputs((prev) => ({ ...prev, [cell.id]: res }));
    setCells(
      cellsRef.current.map((c) => (c.id === cell.id ? { ...c, count: kernel.nextCount() } : c)),
    );
    if (isMl && problem) {
      if (res.facts) dispatch(setMlFacts({ problemId: problem.id, facts: res.facts }));
      return;
    }
    if (!snippet) return;
    if (res.vars) {
      dispatch(
        setNotebookVars({
          snippetId: snippet.id,
          vars: res.vars.map(([name, type, value]) => ({ name, type, value })),
        }),
      );
    }
    // One history row per session, not one per cell run.
    dispatch(
      upsertNotebookHistory({
        windowMs: SESSION_WINDOW_MS,
        entry: {
          id: pgId('h'),
          at: Date.now(),
          snippetId: snippet.id,
          name: snippet.name,
          lang: 'python',
          code: nbCode(cells),
          cells: cells.map((c) => ({ type: c.type, src: c.src })),
          stdin: '',
          caseLabel: '1 cell run',
          res: null,
          verdict: res.error
            ? { key: 're', label: `Error in cell ${index + 1}` }
            : { key: 'ran', label: 'Session · ran clean' },
          kind: 'nb',
          expected: null,
        },
      }),
    );
  };

  const runCell = async (cell: NotebookCell, index: number): Promise<boolean> => {
    setRunningId(cell.id);
    try {
      const res = await kernel.run(
        cell.src,
        index + 1,
        files.map((f) => ({ name: f.name, content: f.content })),
      );
      recordResult(cell, res, index);
      return !res.error;
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'That cell could not run.');
      return false;
    } finally {
      setRunningId(null);
    }
  };

  const runOne = (id: string): void => {
    const index = cells.findIndex((c) => c.id === id);
    const cell = cells[index];
    if (!cell || runningId) return;
    void runCell(cell, index);
  };

  const runAll = async (): Promise<void> => {
    if (runningId) return;
    stopped.current = false;
    const code = cells.filter((c) => c.type === 'code');
    setQueued(code.map((c) => c.id));
    for (const cell of code) {
      if (stopped.current) break;
      setQueued((q) => q.filter((x) => x !== cell.id));
      const index = cells.findIndex((c) => c.id === cell.id);
      // Sequential by definition: a notebook cell depends on the ones before it.
      // eslint-disable-next-line no-await-in-loop
      const ok = await runCell(cell, index);
      // A failed cell stops the run, exactly as a notebook "run all" does.
      if (!ok) break;
    }
    setQueued([]);
  };

  const stop = (): void => {
    stopped.current = true;
    setQueued([]);
  };

  // ── cells ──

  const changeCell = (id: string, src: string): void =>
    setCells(cells.map((c) => (c.id === id ? { ...c, src } : c)));

  const deleteCell = (id: string): void => {
    if (cells.length <= 1) return;
    setCells(cells.filter((c) => c.id !== id));
    setOutputs((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const addCell = (type: CellType): void => setCells([...cells, newCell(type, '')]);

  const insertLoad = (name: string): void => {
    setCells([
      ...cells,
      newCell('code', `import pandas as pd\n\ndf = pd.read_csv("${name}")\ndf.head()`),
    ]);
    setSheet(null);
    showToast(`Added a cell that reads ${name}`);
  };

  const addDataset = (name: string): void => {
    if (!snippet) return;
    const content = DATASETS[name];
    if (!content) return;
    dispatch(
      patchSnippet({
        id: snippet.id,
        patch: { files: [...snippet.files, { id: pgId('f'), name, content }] },
      }),
    );
    showToast(`${name} added`);
  };

  // ── save ──

  const doSave = (): void => {
    if (!snippet) return;
    if (!snippet.saved) {
      setSaveName(snippet.name === 'Untitled notebook' ? '' : snippet.name);
      setSaveTags(snippet.tags);
      setSheet('save');
      return;
    }
    dispatch(
      patchSnippet({
        id: snippet.id,
        patch: {
          savedCode: nbCode(cells),
          savedCases: JSON.stringify(snippet.cases),
          savedFiles: JSON.stringify(snippet.files),
          code: nbCode(cells),
        },
      }),
    );
    showToast('Saved');
  };

  const commitSave = (): void => {
    if (!snippet || !saveName.trim()) return;
    dispatch(
      patchSnippet({
        id: snippet.id,
        patch: {
          name: saveName.trim(),
          tags: saveTags,
          saved: true,
          code: nbCode(cells),
          savedCode: nbCode(cells),
          savedCases: JSON.stringify(snippet.cases),
          savedFiles: JSON.stringify(snippet.files),
        },
      }),
    );
    setSheet(null);
    showToast('Saved');
  };

  // ── submit (ML) ──

  /**
   * Records the metric the student's OWN notebook reported from their OWN test split, and says
   * so. The real score has to come from the held-back rows, which live on the server — the app
   * does not ship them (services/datasets.ts), so there is nothing here to grade against and
   * nothing worth faking.
   */
  const submit = async (): Promise<void> => {
    if (!problem || scoring) return;
    const metrics = (ml?.facts as { metrics?: Record<string, number> } | null)?.metrics;
    const key = problem.task === 'regression' ? 'r2' : 'accuracy';
    const value = metrics?.[key];

    if (value == null) {
      setResult({
        error: `Run your notebook first. Call evaluate(y_test, model.predict(X_test)) so there is ${problem.metric} to submit.`,
      });
      return;
    }

    setScoring(true);
    try {
      const tier = tierFor(problem, value);
      dispatch(
        addMlSubmission({
          problemId: problem.id,
          submission: { id: pgId('m'), at: Date.now(), score: value, tier: tier?.name ?? null },
        }),
      );
      setResult({ score: value, tier: tier?.name ?? null });
    } finally {
      setScoring(false);
    }
  };

  /** The tier above the one just reached, for the "X needs Y" line. */
  const nextTier = (score: number): MlTier | undefined =>
    problem?.tiers.find((t) => score < t.threshold);

  const title = isMl ? (problem?.title ?? '') : (snippet?.name ?? '');
  const best = ml?.best;

  return (
    <View style={styles.root}>
      {kernel.host}

      {/* header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.back}
        >
          <Icon.chevronLeft size={16} color={T.muted} />
        </Touchable>
        <View style={styles.flex1}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {isMl && problem ? (
            <Text style={styles.metaMl}>
              {problem.task.toUpperCase()} ·{' '}
              {best != null ? `BEST ${fmtMetric(problem.task, best)}` : 'NOT SUBMITTED'}
            </Text>
          ) : (
            <Text
              style={[
                styles.meta,
                {
                  color: !snippet?.saved ? T.mutedSoft : dirty ? ST.warning : ST.success,
                },
              ]}
            >
              {!snippet?.saved ? 'DRAFT · AUTOSAVED' : dirty ? '● UNSAVED CHANGES' : '✓ SAVED'}
            </Text>
          )}
        </View>
        {isMl ? (
          steps ? (
            <Touchable
              accessibilityLabel="Steps"
              onPress={() => setSheet('steps')}
              style={styles.stepsBtn}
            >
              <Text style={[styles.stepsText, steps.every((s) => s.ok) ? styles.stepsDone : null]}>
                STEPS {steps.filter((s) => s.ok).length}/{steps.length}
              </Text>
            </Touchable>
          ) : null
        ) : (
          <Touchable
            accessibilityLabel="Save"
            onPress={doSave}
            style={[styles.saveBtn, dirty ? styles.saveBtnOn : null]}
          >
            <Icon.save size={14} color={dirty ? TONE.solid : T.muted} />
            <Text style={[styles.saveText, dirty ? styles.saveTextOn : null]}>Save</Text>
          </Touchable>
        )}
      </View>

      {/* kernel row */}
      <View style={styles.kernelRow}>
        <KernelChip status={kernel.status} phase={kernel.phase} failure={kernel.failure} />
        {kernel.status === 'failed' ? (
          <Touchable
            accessibilityLabel="Restart Python"
            onPress={kernel.restart}
            style={styles.pillBtn}
          >
            <Icon.refresh size={13} color={TONE.solid} />
            <Text style={styles.pillBtnText}>Restart</Text>
          </Touchable>
        ) : null}
        {isMl ? (
          <Touchable
            accessibilityLabel="Task"
            onPress={() => setSheet('task')}
            style={styles.pillBtn}
          >
            <Text style={styles.pillBtnText}>Task</Text>
          </Touchable>
        ) : (
          <>
            <Touchable
              accessibilityLabel="Data files"
              onPress={() => setSheet('data')}
              style={styles.pillBtn}
            >
              <Icon.database size={13} color={TONE.solid} />
              <Text style={styles.pillBtnText}>{files.length}</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Variables"
              onPress={() => setSheet('vars')}
              style={styles.pillBtn}
            >
              <Icon.layers size={13} color={TONE.solid} />
              <Text style={styles.pillBtnText}>{vars ? vars.length : 0}</Text>
            </Touchable>
          </>
        )}
      </View>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.notice}>
          <Icon.grid size={16} color={T.muted} style={styles.noticeIcon} />
          <Text style={styles.noticeText}>
            Notebooks are easiest on a laptop or tablet. Everything still runs here; Python is
            downloaded the first time, so the first run needs a connection.
          </Text>
        </View>

        <CellList
          cells={cells}
          outputs={outputs}
          runner={{ busy: !!runningId, runningId, queued, runOne }}
          onChangeCell={changeCell}
          onDeleteCell={deleteCell}
          onAddCell={addCell}
        />
      </ScrollView>

      {/* footer */}
      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        {runningId ? (
          <GhostButton
            label="Stop"
            icon={Icon.stop}
            onPress={stop}
            style={styles.runAllGhost}
            textStyle={styles.runAllGhostText}
          />
        ) : isMl ? (
          <GhostButton
            label="Run all"
            icon={Icon.playAll}
            onPress={() => void runAll()}
            style={styles.runAllGhost}
            textStyle={styles.runAllGhostText}
          />
        ) : (
          <PrimaryButton
            label="Run all"
            icon={Icon.playAll}
            onPress={() => void runAll()}
            style={styles.runAllPrimary}
          />
        )}
        {isMl ? (
          <PrimaryButton
            label={scoring ? 'Scoring…' : 'Submit'}
            icon={Icon.medal}
            onPress={() => void submit()}
            disabled={scoring}
            style={styles.submitBtn}
          />
        ) : null}
      </View>

      {/* sheets */}
      {sheet === 'data' && snippet ? (
        <Sheet title="Data" sub="Files this notebook can read" onClose={() => setSheet(null)} tall>
          {files.map((f) => {
            const info = csvInfo(f.content);
            return (
              <Card key={f.id} style={styles.dataRow}>
                <Icon.database size={16} color={TONE.solid} />
                <View style={styles.flex1}>
                  <Text style={styles.dataName}>{f.name}</Text>
                  <Text style={styles.dataMeta}>
                    {info.cols > 1
                      ? `${info.rows} ROWS · ${info.cols} COLS`
                      : fmtBytes(f.content.length)}
                  </Text>
                </View>
                <Touchable
                  accessibilityLabel={`Load ${f.name}`}
                  onPress={() => insertLoad(f.name)}
                  style={styles.pillBtn}
                >
                  <Text style={styles.pillBtnText}>Load</Text>
                </Touchable>
              </Card>
            );
          })}
          <Eyebrow style={styles.dataEyebrow}>Sample datasets</Eyebrow>
          {Object.keys(DATASETS)
            .filter((n) => !n.startsWith('_'))
            .map((name) => {
              const has = files.some((f) => f.name === name);
              return (
                <Touchable
                  key={name}
                  accessibilityLabel={name}
                  onPress={() => !has && addDataset(name)}
                  disabled={has}
                  style={styles.dsWrap}
                >
                  <Card style={has ? styles.dsHas : undefined}>
                    <Text style={styles.dsName}>{name}</Text>
                    <Text style={styles.dsAbout}>{DATASET_ABOUT[name] ?? ''}</Text>
                    <Text style={styles.dataMeta}>{has ? 'ADDED' : 'TAP TO ADD'}</Text>
                  </Card>
                </Touchable>
              );
            })}
        </Sheet>
      ) : null}

      {sheet === 'vars' ? (
        <Sheet
          title="Variables"
          sub="What your notebook holds right now"
          onClose={() => setSheet(null)}
          tall
        >
          {vars && vars.length > 0 ? (
            vars.map((v) => (
              <Card key={v.name} style={styles.varRow}>
                <Text style={styles.varName}>{v.name}</Text>
                <Text style={styles.varType}>{v.type}</Text>
                <Text style={styles.varValue} numberOfLines={1}>
                  {v.value}
                </Text>
              </Card>
            ))
          ) : (
            <Text style={styles.sheetEmpty}>
              Nothing yet — run a cell and the variables it creates appear here.
            </Text>
          )}
        </Sheet>
      ) : null}

      {sheet === 'steps' && steps && problem ? (
        <Sheet
          title="Steps"
          sub="These tick off from what your code actually does"
          onClose={() => setSheet(null)}
          tall
        >
          {steps.map((s, i) => (
            <Card key={s.t} style={styles.stepRow}>
              <View style={[styles.stepDot, s.ok ? styles.stepDotOk : null]}>
                {s.ok ? (
                  <Icon.check size={12} color="#fff" strokeWidth={2.6} />
                ) : (
                  <Text style={styles.stepNo}>{i + 1}</Text>
                )}
              </View>
              <View style={styles.flex1}>
                <Text style={styles.stepTitle}>{s.t}</Text>
                <Text style={styles.stepDesc}>{s.d}</Text>
                <Text style={styles.stepHint}>{s.hint}</Text>
              </View>
            </Card>
          ))}
        </Sheet>
      ) : null}

      {sheet === 'task' && problem ? (
        <Sheet
          title={problem.title}
          sub={`${problem.task} · scored on ${problem.hiddenRows} held-back rows`}
          onClose={() => setSheet(null)}
          tall
        >
          <Text style={styles.taskText}>{problem.statement}</Text>
          <Eyebrow style={styles.dataEyebrow}>Columns</Eyebrow>
          {problem.columns.map(([name, about]) => (
            <View key={name} style={styles.colRow}>
              <Text style={styles.colName}>{name}</Text>
              <Text style={styles.colAbout}>{about}</Text>
            </View>
          ))}
          <Eyebrow style={styles.dataEyebrow}>Nudges</Eyebrow>
          {problem.nudges.map((n) => (
            <View key={n} style={styles.nudgeRow}>
              <Icon.bulb size={14} color={TONE.solid} />
              <Text style={styles.nudgeText}>{n}</Text>
            </View>
          ))}
        </Sheet>
      ) : null}

      {result && problem ? (
        <Sheet
          title={
            'error' in result
              ? "Couldn't score this yet"
              : result.tier
                ? `${result.tier} tier`
                : 'Below Bronze'
          }
          sub={
            'error' in result ? 'Nothing was submitted' : `${problem.metric} on your own test split`
          }
          onClose={() => setResult(null)}
          footer={
            <PrimaryButton
              label={'error' in result ? 'Back to the notebook' : 'Keep improving'}
              onPress={() => setResult(null)}
              style={styles.resultBtn}
            />
          }
        >
          {'error' in result ? (
            <Text style={styles.resultError}>{result.error}</Text>
          ) : (
            <View style={styles.resultBody}>
              <View
                style={[
                  styles.medal,
                  { backgroundColor: result.tier ? TIER_C[result.tier] : T.surfaceAlt },
                ]}
              >
                <Icon.medal size={28} color={result.tier ? '#fff' : T.mutedSoft} />
              </View>
              <Text style={styles.resultScore}>
                {problem.metric} {fmtMetric(problem.task, result.score)}
              </Text>
              {(() => {
                const next = nextTier(result.score);
                if (!next) return <Text style={styles.resultTop}>Top tier. Nicely done.</Text>;
                return (
                  <Text style={styles.resultNext}>
                    <Text style={styles.resultNextBold}>
                      {next.name} needs {fmtMetric(problem.task, next.threshold)}.
                    </Text>{' '}
                    {problem.nudges[next.name === 'Gold' ? 1 : 0]}
                  </Text>
                );
              })()}
              <Text style={styles.resultNote}>
                This is the score your own notebook reported on your own test split. The final score
                comes from the {problem.hiddenRows} held-back rows, which only the server can see —
                that scoring endpoint is not live yet.
              </Text>
            </View>
          )}
        </Sheet>
      ) : null}

      {sheet === 'save' ? (
        <SaveSheet
          name={saveName}
          tags={saveTags}
          onName={setSaveName}
          onToggleTag={(t) =>
            setSaveTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))
          }
          onClose={() => setSheet(null)}
          onSave={commitSave}
          title="Save notebook"
          placeholder="e.g. Iris, first classifier"
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },

  header: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  back: {
    width: 34,
    height: 34,
    flexShrink: 0,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  meta: { fontFamily: FONTS.monoBold, fontSize: 11 },
  metaMl: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.mutedSoft },
  saveBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  saveBtnOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  saveText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.muted },
  saveTextOn: { color: TONE.ink },
  stepsBtn: {
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsText: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.ink },
  stepsDone: { color: ST.success },

  kernelRow: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  pillBtn: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pillBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.ink },

  scroll: { paddingTop: 12, paddingRight: 14, paddingBottom: 20, paddingLeft: 14, gap: 10 },

  notice: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
  },
  noticeIcon: { marginTop: 1 },
  noticeText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 19, color: T.muted },

  footer: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
    paddingRight: 14,
    paddingBottom: 16,
    paddingLeft: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  runAllPrimary: { flex: 1, height: 46 },
  runAllGhost: { flex: 1, height: 46, borderColor: TONE.solid, backgroundColor: TONE.soft },
  runAllGhostText: { fontFamily: FONTS.sansBold, color: TONE.ink },
  submitBtn: { flex: 1.2, height: 46 },

  resultBtn: { flex: 1 },
  resultError: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 20,
    color: '#8E2418',
    backgroundColor: ST.dangerSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  resultBody: { alignItems: 'center' },
  // 62 circle, the tier's colour or a flat surface when below Bronze
  medal: {
    width: 62,
    height: 62,
    borderRadius: 31,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultScore: { fontFamily: FONTS.monoBold, fontSize: 30, color: T.ink, marginTop: 10 },
  resultNext: {
    alignSelf: 'stretch',
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: T.muted,
    marginTop: 12,
  },
  resultNextBold: { fontFamily: FONTS.sansBold, color: T.ink },
  resultTop: {
    alignSelf: 'stretch',
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    lineHeight: 19,
    color: ST.success,
    marginTop: 12,
  },
  resultNote: {
    alignSelf: 'stretch',
    fontFamily: FONTS.sans,
    fontSize: 11,
    lineHeight: 16,
    color: T.mutedSoft,
    marginTop: 12,
  },

  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  dataName: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  dataMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 3 },
  dataEyebrow: { marginTop: 14, marginBottom: 8 },
  dsWrap: { marginBottom: 8 },
  dsHas: { opacity: 0.6 },
  dsName: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink },
  dsAbout: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: T.muted, marginTop: 3 },

  varRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  varName: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  varType: { fontFamily: FONTS.mono, fontSize: 11, color: TONE.ink },
  varValue: {
    flex: 1,
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'right',
  },
  sheetEmpty: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: T.mutedSoft },

  stepRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepDotOk: { backgroundColor: ST.success },
  stepNo: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  stepTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  stepDesc: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: T.muted,
    marginTop: 2,
  },
  stepHint: { fontFamily: FONTS.mono, fontSize: 11, lineHeight: 16, color: TONE.ink, marginTop: 4 },

  taskText: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 22, color: T.ink },
  colRow: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
  colName: { width: 108, fontFamily: FONTS.mono, fontSize: 12, color: T.ink },
  colAbout: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: T.muted },
  nudgeRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  nudgeText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: T.muted },
});
