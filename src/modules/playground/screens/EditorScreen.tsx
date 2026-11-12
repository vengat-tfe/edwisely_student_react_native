// The playground editor — the prototype's `PgmEdit`.
//
// Header (title + save state + Save) · optional "from GoCode" banner · language pill and file
// tabs · the code surface · the symbol strip · the Input card · Run all / Run. Five sheets hang
// off it (sheets/), each an absolute-fill overlay rather than a native Modal so the global
// blocking loader can cover them.
//
// The code surface is `@core/components` CodeMirrorEditor (CodeMirror 6 in a WebView), the same
// editor coding-assessment and gocode use — NOT the prototype's textarea-plus-hand-built-gutter,
// which exists in the design only because a browser prototype has no editor component. It brings
// real line numbers, bracket matching and a caret that tracks the glyphs.
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isOfflineError } from '@core/api';
import {
  CodeMirrorEditor,
  Touchable,
  type CodeMirrorEditorHandle,
  type CodeMirrorLanguage,
  type CodeMirrorTheme,
} from '@core/components';
import { showAlert, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { SymbolStrip } from '../SymbolStrip';
import { PG_TEMPLATES, langOf, readsInput } from '../constants';
import { Eyebrow, GhostButton, VerdictChip } from '../components';
import { AddFileSheet } from '../sheets/AddFileSheet';
import { InputSheet } from '../sheets/InputSheet';
import { LanguageSheet } from '../sheets/LanguageSheet';
import { OutputSheet, type OutTab } from '../sheets/OutputSheet';
import { SaveSheet } from '../sheets/SaveSheet';
import { RunRejected, runCode } from '../services/execution';
import { pickTextFile } from '../services/filePicker';
import {
  addHistory,
  clearAllRun,
  dismissBanner,
  patchSnippet,
  selectActiveSnippet,
  selectPlaygroundState,
  setAllRun,
  setCaseIdx,
  setCaseResult,
} from '../store/slice';
import { ED, FONTS, ST, T, TONE, card, inkOn } from '../theme';
import type {
  AllRunSummary,
  DataFile,
  LangId,
  OutFile,
  PlaygroundStackParamList,
  RunResult,
  Snippet,
  TestCase,
  Verdict,
} from '../types';
import { isDirty, newCase, pgId, stdinFor, uniqueFileName, verdictOf } from '../utils';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;
type SheetName = 'input' | 'output' | 'lang' | 'save' | 'add';

/** Which CodeMirror parser each playground language maps to. */
/** Which CodeMirror parser each playground language uses. All four are parsers that page
 *  already loads, so the editor costs no extra CDN request. */
const CM_LANG: Record<LangId, CodeMirrorLanguage> = {
  python: 'python',
  c: 'c',
  cpp: 'cpp',
  java: 'java',
};

const EDITOR_THEME: CodeMirrorTheme = {
  background: ED.bg,
  text: ED.text,
  gutter: ED.gutBg,
  lineNumber: ED.gut,
  caret: TONE.solid,
  selection: `${TONE.solid}44`,
  // Loading / failure overlay inside the editor page.
  muted: ED.gut,
  accent: TONE.solid,
};

const EDITOR_FONTS = {
  mono: FONTS.mono,
  sans: FONTS.sans,
  sansSemiBold: FONTS.sansSemibold,
};

/**
 * Thin wrapper so the "no snippet" guard happens BEFORE any other hook runs. The body below
 * takes a non-null snippet and is free to use hooks throughout; putting the guard inside it
 * would mean hooks after an early return.
 */
export const EditorScreen = (): JSX.Element | null => {
  const snippet = useAppSelector(selectActiveSnippet);
  // Always present in practice — home only navigates here after creating or opening a snippet.
  // Bail rather than crash if a deep link ever lands here with an empty store.
  if (!snippet) return null;
  return <EditorBody snippet={snippet} />;
};

const EditorBody = ({ snippet }: { snippet: Snippet }): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { caseIdx, banner, results, allRun } = useAppSelector(selectPlaygroundState);

  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [edTab, setEdTab] = useState<string>('main');
  const [running, setRunning] = useState<{ label: string; phase: string } | null>(null);
  const [outTab, setOutTab] = useState<OutTab>('output');
  const [langConfirm, setLangConfirm] = useState<LangId | null>(null);
  const [saveName, setSaveName] = useState('');
  const [saveTags, setSaveTags] = useState<string[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const editorRef = useRef<CodeMirrorEditorHandle>(null);

  const L = langOf(snippet.lang);
  const ci = Math.min(caseIdx, Math.max(0, snippet.cases.length - 1));
  const cs: TestCase | undefined = snippet.cases[ci];
  const current = cs ? results[`${snippet.id}:${cs.id}`] : undefined;
  const summary: AllRunSummary | undefined = allRun[snippet.id];
  const dirty = isDirty(snippet);
  const openFile: DataFile | undefined =
    edTab === 'main' ? undefined : snippet.files.find((f) => f.id === edTab);
  const value = openFile ? openFile.content : snippet.code;
  const stdinNow = stdinFor(snippet, cs);

  const patch = useCallback(
    (p: Partial<Snippet>): void => {
      dispatch(patchSnippet({ id: snippet.id, patch: p }));
    },
    [dispatch, snippet.id],
  );

  const patchCase = (id: string, p: Partial<TestCase>): void =>
    patch({ cases: snippet.cases.map((c) => (c.id === id ? { ...c, ...p } : c)) });

  const setValue = useCallback(
    (v: string) => {
      if (openFile) {
        patch({
          files: snippet.files.map((f) => (f.id === openFile.id ? { ...f, content: v } : f)),
        });
      } else {
        patch({ code: v });
      }
    },
    [openFile, patch, snippet.files],
  );

  // ── run ──────────────────────────────────────────────────────────────────

  const exec = (s: Snippet, c: TestCase | undefined): Promise<RunResult> =>
    runCode(
      {
        lang: s.lang,
        code: s.code,
        stdin: stdinFor(s, c),
        files: s.files.map((f) => ({ name: f.name, content: f.content })),
        args: s.args.split(/\s+/).filter(Boolean),
        timeLimit: s.timeLimit,
        behavior: s.behavior,
      },
      (phase) => setRunning((r) => (r ? { ...r, phase } : r)),
    );

  const run = async (): Promise<void> => {
    if (running || !cs) return;
    const s = snippet;
    const c = cs;
    setRunning({ phase: 'running', label: c.label });
    try {
      const res = await exec(s, c);
      const v = verdictOf(res, c, true) ?? { key: 'ran', label: 'Ran' };
      dispatch(setCaseResult({ snippetId: s.id, caseId: c.id, result: { res, verdict: v } }));
      // A single-case run invalidates the Run-all summary, as in the prototype.
      dispatch(clearAllRun(s.id));
      dispatch(
        addHistory({
          id: pgId('h'),
          at: Date.now(),
          snippetId: s.id,
          name: s.name,
          lang: s.lang,
          code: s.code,
          stdin: stdinFor(s, c),
          caseLabel: c.label,
          res,
          verdict: v,
          kind: 'run',
          expected: c.checkOn ? c.expected : null,
        }),
      );
      setOutTab(
        res.status === 'ce' || res.status === 're'
          ? 'errors'
          : res.outFiles.length && !res.stdout
            ? 'files'
            : 'output',
      );
      setSheet('output');
    } catch (err) {
      // A service-level refusal (queue full, engine unreachable, 90 s timeout) says so in its
      // own words. Offline is already alerted at the api chokepoint, so it is swallowed here.
      if (err instanceof RunRejected) showAlert(err.message);
      else if (!isOfflineError(err))
        showAlert('That run could not be completed. Please try again.');
    } finally {
      setRunning(null);
    }
  };

  const runAll = async (): Promise<void> => {
    if (running || snippet.cases.length === 0) return;
    const s = snippet;
    const out: { c: TestCase; res: RunResult; v: Verdict }[] = [];
    try {
      for (let i = 0; i < s.cases.length; i++) {
        const c = s.cases[i];
        if (!c) continue;
        setRunning({ phase: 'running', label: `${c.label} of ${s.cases.length}` });
        // Sequential on purpose: the cases share one engine, and the design reports progress
        // case by case ("Case 2 of 4").
        // eslint-disable-next-line no-await-in-loop
        const res = await exec(s, c);
        const v = verdictOf(res, c, true) ?? { key: 'ran', label: 'Ran' };
        out.push({ c, res, v });
        dispatch(setCaseResult({ snippetId: s.id, caseId: c.id, result: { res, verdict: v } }));
      }

      const checked = out.filter((o) => o.c.checkOn);
      const passed = checked.filter((o) => o.v.key === 'match').length;
      const errs = out.filter((o) => ['ce', 're', 'tle'].includes(o.v.key)).length;
      const sum: Verdict = checked.length
        ? {
            key: passed === checked.length && !errs ? 'match' : 'mismatch',
            label: `${passed} / ${checked.length} matched`,
          }
        : { key: errs ? 're' : 'ran', label: `${out.length} cases ran` };
      const bad = out.findIndex((o) => !['match', 'ran'].includes(o.v.key));

      dispatch(
        setAllRun({
          snippetId: s.id,
          summary: {
            ...sum,
            verdicts: out.map((o) => ({ id: o.c.id, label: o.c.label, v: o.v })),
          },
        }),
      );
      // Land on the first case that needs attention, not on case 1.
      dispatch(setCaseIdx(bad >= 0 ? bad : 0));

      const first = out[0];
      if (first) {
        dispatch(
          addHistory({
            id: pgId('h'),
            at: Date.now(),
            snippetId: s.id,
            name: s.name,
            lang: s.lang,
            code: s.code,
            stdin: stdinFor(s, s.cases[0]),
            caseLabel: `${s.cases.length} cases`,
            res: first.res,
            verdict: sum,
            kind: 'all',
            expected: null,
          }),
        );
      }
      const shown = out[bad >= 0 ? bad : 0];
      setOutTab(
        shown && (shown.res.status === 'ce' || shown.res.status === 're') ? 'errors' : 'output',
      );
      setSheet('output');
    } catch (err) {
      if (err instanceof RunRejected) showAlert(err.message);
      else if (!isOfflineError(err))
        showAlert('That run could not be completed. Please try again.');
    } finally {
      setRunning(null);
    }
  };

  // ── save ─────────────────────────────────────────────────────────────────

  const doSave = (): void => {
    if (!snippet.saved) {
      setSaveName(snippet.name === 'Untitled' ? '' : snippet.name);
      setSaveTags(snippet.tags);
      setSheet('save');
      return;
    }
    if (dirty) {
      patch({
        savedCode: snippet.code,
        savedCases: JSON.stringify(snippet.cases),
        savedFiles: JSON.stringify(snippet.files),
      });
      showToast('Saved');
    }
  };

  const commitSave = (): void => {
    const name = saveName.trim();
    if (!name) return;
    patch({
      name,
      tags: saveTags,
      saved: true,
      savedCode: snippet.code,
      savedCases: JSON.stringify(snippet.cases),
      savedFiles: JSON.stringify(snippet.files),
    });
    setSheet(null);
    showToast('Saved');
  };

  // ── language ─────────────────────────────────────────────────────────────

  const applyLang = (id: LangId, useTemplate: boolean): void => {
    // Snapshot the code first unless this exact body is already in History, so switching can
    // never lose work.
    patch({
      lang: id,
      code: useTemplate ? PG_TEMPLATES[id] : snippet.code,
      behavior: useTemplate ? 'sum' : snippet.behavior,
    });
    if (useTemplate) editorRef.current?.setValue(PG_TEMPLATES[id]);
    setLangConfirm(null);
    setSheet(null);
    setEdTab('main');
  };

  const pickLang = (id: LangId): void => {
    if (id === snippet.lang) {
      setSheet(null);
      return;
    }
    const untouched = !snippet.code.trim() || snippet.code === PG_TEMPLATES[snippet.lang];
    if (untouched) {
      applyLang(id, true);
      return;
    }
    dispatch(
      addHistory({
        id: pgId('h'),
        at: Date.now(),
        snippetId: snippet.id,
        name: snippet.name,
        lang: snippet.lang,
        code: snippet.code,
        stdin: '',
        caseLabel: 'Snapshot',
        res: null,
        verdict: { key: 'snap', label: 'Before switch' },
        kind: 'snap',
        expected: null,
      }),
    );
    setLangConfirm(id);
  };

  // ── files ────────────────────────────────────────────────────────────────

  const addFile = (name: string, content: string, asStdin: boolean): void => {
    const file: DataFile = { id: pgId('f'), name: uniqueFileName(snippet.files, name), content };
    patch({
      files: [...snippet.files, file],
      cases:
        asStdin && cs
          ? snippet.cases.map((c) => (c.id === cs.id ? { ...c, src: file.id } : c))
          : snippet.cases,
    });
    if (!asStdin) {
      setEdTab(file.id);
      setSheet(null);
    }
  };

  const upload = async (asStdin: boolean): Promise<void> => {
    setFileError(null);
    const res = await pickTextFile();
    if (!res.ok) {
      if (!res.cancelled) setFileError(res.error);
      return;
    }
    addFile(res.file.name, res.file.content, asStdin);
  };

  const removeFile = (f: DataFile): void => {
    patch({
      files: snippet.files.filter((x) => x.id !== f.id),
      cases: snippet.cases.map((c) => (c.src === f.id ? { ...c, src: 'text' } : c)),
    });
    setEdTab('main');
    setSheet(null);
  };

  const keepOutFile = (f: OutFile, existing: boolean): void => {
    if (existing) {
      patch({
        files: snippet.files.map((x) => (x.name === f.name ? { ...x, content: f.content } : x)),
      });
      showToast(`${f.name} replaced`);
    } else {
      addFile(f.name, f.content, false);
      showToast(`${f.name} kept`);
    }
  };

  // ── derived labels ───────────────────────────────────────────────────────

  const saveState = !snippet.saved
    ? { text: 'DRAFT · AUTOSAVED', color: T.mutedSoft }
    : dirty
      ? { text: '● UNSAVED CHANGES', color: ST.warning }
      : { text: '✓ SAVED', color: ST.success };

  const inputPreview = useMemo(() => {
    if (cs && cs.src !== 'text') {
      return `from ${snippet.files.find((f) => f.id === cs.src)?.name ?? 'file'}`;
    }
    if (stdinNow.trim()) return stdinNow.trim().split('\n').join(' ⏎ ');
    return readsInput(snippet.lang, snippet.code)
      ? 'Empty: tap to add input'
      : 'None needed: this program reads no input';
  }, [cs, snippet.files, snippet.lang, snippet.code, stdinNow]);

  const tabs = [{ id: 'main', name: L.file }, ...snippet.files];

  return (
    <View style={styles.root}>
      {/* header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Touchable
          accessibilityLabel="Back to playground"
          onPress={() => navigation.goBack()}
          style={styles.headerBack}
        >
          <Icon.chevronLeft size={16} color={T.muted} />
        </Touchable>
        <View style={styles.flex1}>
          <Text style={styles.title} numberOfLines={1}>
            {snippet.name}
          </Text>
          <Text style={[styles.saveState, { color: saveState.color }]}>{saveState.text}</Text>
        </View>
        <Touchable
          accessibilityLabel="Save"
          onPress={doSave}
          style={[styles.saveBtn, dirty ? styles.saveBtnOn : null]}
        >
          <Icon.save size={14} color={dirty ? TONE.solid : T.muted} />
          <Text style={[styles.saveBtnText, dirty ? styles.saveBtnTextOn : null]}>Save</Text>
        </Touchable>
      </View>

      {/* "from GoCode" strip */}
      {banner ? (
        <View style={styles.banner}>
          <Icon.code size={13} color={TONE.solid} style={styles.bannerIcon} />
          <Text style={styles.bannerText}>
            From GoCode · <Text style={styles.bannerName}>{banner}</Text>. Free practice, no points.
          </Text>
          <Touchable accessibilityLabel="Dismiss" onPress={() => dispatch(dismissBanner())}>
            <Icon.x size={13} color={TONE.ink} />
          </Touchable>
        </View>
      ) : null}

      {/* language pill + file tabs */}
      <View style={styles.tabBar}>
        <Touchable
          accessibilityLabel={`Language: ${L.name}`}
          onPress={() => {
            setLangConfirm(null);
            setSheet('lang');
          }}
          style={styles.langPill}
        >
          <Text style={styles.langPillEmoji}>{L.e}</Text>
          <Text style={styles.langPillText}>{L.name}</Text>
          <Icon.chevronDown size={12} color={T.mutedSoft} />
        </Touchable>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.flex1}
          contentContainerStyle={styles.tabStrip}
        >
          {tabs.map((f) => {
            const on = f.id === edTab;
            return (
              <Touchable
                key={f.id}
                accessibilityLabel={f.name}
                onPress={() => setEdTab(f.id)}
                style={[styles.fileTab, on ? styles.fileTabOn : null]}
              >
                {f.id === 'main' ? (
                  <Icon.code size={12} color={on ? TONE.solid : T.mutedSoft} />
                ) : (
                  <Icon.file size={12} color={on ? TONE.solid : T.mutedSoft} />
                )}
                <Text style={[styles.fileTabText, on ? styles.fileTabTextOn : null]}>{f.name}</Text>
              </Touchable>
            );
          })}
          <Touchable
            accessibilityLabel="Add a data file"
            onPress={() => {
              setFileError(null);
              setSheet('add');
            }}
            style={styles.addTab}
          >
            <Icon.plus size={13} color={T.muted} />
          </Touchable>
        </ScrollView>
      </View>

      {/* the code surface */}
      <View style={styles.editorWrap}>
        <View style={styles.editor}>
          <CodeMirrorEditor
            // Remount per DOCUMENT (snippet or file tab), not per language: the four languages
            // are all parsers the page already loads, and `language` is reconfigured over the
            // bridge, which keeps the caret, scroll and undo history on a "keep my code" switch.
            key={`${snippet.id}:${edTab}`}
            ref={editorRef}
            initialValue={value}
            language={CM_LANG[snippet.lang]}
            theme={EDITOR_THEME}
            fonts={EDITOR_FONTS}
            fontSize={12.5}
            lineHeight={20}
            // A playground is not an exam — pasting a snippet in is the point.
            allowPaste
            onChange={setValue}
          />
        </View>
      </View>

      <SymbolStrip indent={L.indent} onInsert={(t) => editorRef.current?.insert(t)} />

      {/* input card */}
      <View style={styles.inputWrap}>
        <Touchable
          accessibilityLabel="Edit input"
          onPress={() => setSheet('input')}
          style={styles.inputCard}
        >
          <View style={styles.inputIcon}>
            {cs && cs.src !== 'text' ? (
              <Icon.file size={14} color={T.muted} />
            ) : (
              <Icon.edit size={14} color={T.muted} />
            )}
          </View>
          <View style={styles.flex1}>
            <View style={styles.inputHeadRow}>
              <Eyebrow style={styles.inputEyebrow} numberOfLines={1}>
                {`Input · ${cs ? cs.label : 'none'}${
                  snippet.cases.length > 1 ? ` of ${snippet.cases.length}` : ''
                }`}
              </Eyebrow>
              {cs?.checkOn ? <Text style={styles.expectedFlag}>✓ EXPECTED</Text> : null}
            </View>
            <Text
              style={[styles.inputPreview, stdinNow.trim() ? styles.inputPreviewOn : null]}
              numberOfLines={1}
            >
              {inputPreview}
            </Text>
          </View>
          {current ? <VerdictChip v={current.verdict} /> : null}
          <Icon.chevronDown size={14} color={T.mutedSoft} style={styles.flipped} />
        </Touchable>
        {readsInput(snippet.lang, snippet.code) && cs && !stdinNow.trim() ? (
          <View style={styles.warnRow}>
            <Icon.alert size={13} color={ST.warning} />
            <Text style={styles.warnText}>Your program reads input, but {cs.label} is empty.</Text>
          </View>
        ) : null}
      </View>

      {/* actions */}
      <View style={[styles.actions, { paddingBottom: 16 + insets.bottom }]}>
        {current ? (
          <GhostButton
            accessibilityLabel="Show last output"
            onPress={() => setSheet('output')}
            icon={Icon.terminal}
            style={styles.showOutput}
          />
        ) : null}
        <GhostButton
          label={`Run all · ${snippet.cases.length}`}
          icon={Icon.playAll}
          onPress={() => void runAll()}
          disabled={!!running}
          style={styles.runAll}
          textStyle={styles.runAllText}
        />
        <Touchable
          accessibilityLabel="Run"
          onPress={() => void run()}
          disabled={!!running}
          style={[styles.runBtn, running ? styles.dim : null]}
        >
          {running ? (
            <ActivityIndicator size="small" color={inkOn(TONE.solid)} />
          ) : (
            <Icon.play size={13} color={inkOn(TONE.solid)} />
          )}
          <Text style={styles.runBtnText}>
            {running ? (running.phase === 'loading' ? 'Starting…' : 'Running…') : 'Run'}
          </Text>
        </Touchable>
      </View>

      {/* sheets */}
      {sheet === 'input' && cs ? (
        <InputSheet
          snippet={snippet}
          caseIdx={ci}
          results={results}
          onClose={() => setSheet(null)}
          onPickCase={(i) => dispatch(setCaseIdx(i))}
          onAddCase={() => {
            patch({
              cases: [...snippet.cases, newCase(`Case ${snippet.cases.length + 1}`, '', '', false)],
            });
            dispatch(setCaseIdx(snippet.cases.length));
          }}
          onRemoveCase={(c) => {
            patch({
              cases: snippet.cases
                .filter((x) => x.id !== c.id)
                .map((x, i) => ({ ...x, label: `Case ${i + 1}` })),
            });
            dispatch(setCaseIdx(Math.max(0, ci - 1)));
          }}
          onPatchCase={patchCase}
          onUploadAsInput={() => void upload(true)}
          onRun={() => {
            setSheet(null);
            void run();
          }}
          fileError={fileError}
        />
      ) : null}

      {sheet === 'output' && current && cs ? (
        <OutputSheet
          snippet={snippet}
          testCase={cs}
          current={current}
          allRun={summary}
          tab={outTab}
          onTab={setOutTab}
          onClose={() => setSheet(null)}
          onEditInput={() => setSheet('input')}
          onRunAgain={() => {
            setSheet(null);
            void run();
          }}
          onJumpToLine={(n) => {
            setEdTab('main');
            setSheet(null);
            editorRef.current?.goToLine(n);
          }}
          onPickCase={(i) => dispatch(setCaseIdx(i))}
          onKeepFile={keepOutFile}
        />
      ) : null}

      {sheet === 'lang' ? (
        <LanguageSheet
          current={snippet.lang}
          confirming={langConfirm}
          onClose={() => {
            setSheet(null);
            setLangConfirm(null);
          }}
          onPick={pickLang}
          onApply={applyLang}
        />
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
        />
      ) : null}

      {sheet === 'add' ? (
        <AddFileSheet
          openFile={openFile}
          onClose={() => setSheet(null)}
          onNewTextFile={() => addFile('input.txt', '', false)}
          onUpload={() => void upload(false)}
          onRemove={removeFile}
          fileError={fileError}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  flipped: { transform: [{ rotate: '180deg' }] },

  // header — padding 12px 14px, bottom line, gap 9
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
  headerBack: {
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
  saveState: { fontFamily: FONTS.monoBold, fontSize: 11 },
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
  saveBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.muted },
  saveBtnTextOn: { color: TONE.ink },

  // banner — padding 8px 14px
  banner: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: TONE.soft,
  },
  bannerIcon: { marginTop: 2 },
  bannerText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: TONE.ink },
  bannerName: { fontFamily: FONTS.sansBold },

  // language + tabs — padding 10px 14px 8px, gap 7
  tabBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 10,
    paddingRight: 14,
    paddingBottom: 8,
    paddingLeft: 14,
  },
  langPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  langPillEmoji: { fontSize: 15 },
  langPillText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  tabStrip: { gap: 6, alignItems: 'center' },
  fileTab: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  fileTabOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  fileTabText: { fontFamily: FONTS.mono, fontSize: 12, color: T.muted },
  fileTabTextOn: { color: TONE.ink },
  addTab: {
    flexShrink: 0,
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // editor — flex 1 inside 14px side padding, radius 12, 1px ED.line border
  editorWrap: { flex: 1, minHeight: 0, paddingHorizontal: 14, flexDirection: 'row' },
  editor: {
    flex: 1,
    minHeight: 0,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: ED.line,
    backgroundColor: ED.bg,
  },

  // input card — padding 9px 14px 0
  inputWrap: { flexShrink: 0, paddingTop: 9, paddingHorizontal: 14 },
  inputCard: {
    ...card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  inputIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // This row shares the card's width with the verdict chip, so the eyebrow yields first and the
  // "✓ EXPECTED" flag keeps its size rather than the two overlapping.
  inputHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  inputEyebrow: { flexShrink: 1 },
  expectedFlag: { fontFamily: FONTS.monoBold, fontSize: 11, color: ST.success, flexShrink: 0 },
  inputPreview: { fontFamily: FONTS.mono, fontSize: 12, color: T.mutedSoft, marginTop: 3 },
  inputPreviewOn: { color: T.ink },
  warnRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  warnText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 12, color: ST.warning },

  // actions — padding 10px 14px 16px, gap 10
  actions: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
    paddingRight: 14,
    paddingBottom: 16,
    paddingLeft: 14,
  },
  showOutput: { width: 46, flexShrink: 0 },
  runAll: { flex: 1, borderColor: TONE.solid, backgroundColor: TONE.soft },
  runAllText: { fontFamily: FONTS.sansBold, color: TONE.ink },
  runBtn: {
    flex: 1.3,
    height: 46,
    borderRadius: 9,
    backgroundColor: TONE.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  runBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: inkOn(TONE.solid) },
});
