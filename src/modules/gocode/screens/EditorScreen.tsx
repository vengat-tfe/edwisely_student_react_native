// Editor — write code + Run (submission_type 1) / Submit (2) against the judge.
// Also serves read-only "My code" (a past submission's source). The
// language_id/compiler_id trap (both = se_language_id) is encoded in buildBody.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showConfirm, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { BottomSheet } from '../BottomSheet';
import { Chip, Diff, Eyebrow, PrimaryButton, SearchBox } from '../components';
import { CodeToolbar, DarkCodeEditor, type Selection } from '../DarkCode';
import { Icon } from '../Icons';
import { SUBMISSION_TYPE, langMeta } from '../constants';
import { useQuestionDetails, useSubmitQuestion } from '../hooks/useGoCode';
import { markEditorStarted, selectGoCodeState, setDraft, setLanguage } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeLanguage, GoCodeStackParamList } from '../types';
import { buildSubmitBody, timeAgo } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Editor'>;

const PAIRS: Record<string, number> = { '{}': 1, '[]': 1, '()': 1 };
// Wait for the language sheet's native Modal to finish its fade-out before showing a
// JS dialog on top of it (JS overlays render below a native Modal). Covers RN's fade.
const SHEET_DISMISS_MS = 300;
const fileExt = (lang: string): string => {
  const map: Record<string, string> = {
    Python: 'py',
    JavaScript: 'js',
    TypeScript: 'ts',
    Java: 'java',
    'C++': 'cpp',
    C: 'c',
    Go: 'go',
    Rust: 'rs',
  };
  return map[lang] ?? 'txt';
};
const fmtTime = (sec: number): string =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export const EditorScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const dispatch = useAppDispatch();
  const readOnly = Boolean(params.readOnly);

  const details = useQuestionDetails(params.categoryLevelId, params.questionId);
  const draft = useAppSelector(selectGoCodeState).draftByQuestion[params.questionId];
  const selectedSe = useAppSelector(selectGoCodeState).languageByQuestion[params.questionId];
  const startedAt = useAppSelector(selectGoCodeState).editorStartedAt[params.questionId];
  const submit = useSubmitQuestion(params.categoryLevelId, params.questionId);

  const [selection, setSelection] = useState<Selection>({ start: 0, end: 0 });
  // Bumped when a paste is rejected (#13) to force the controlled editor to
  // restore the previous, un-pasted code even though `draft` didn't change.
  const [, setPasteTick] = useState(0);
  const [pending, setPending] = useState<'run' | 'submit' | null>(null);
  const [showLang, setShowLang] = useState(false);
  const [langQuery, setLangQuery] = useState('');
  const [elapsed, setElapsed] = useState(0);
  // Tracks which question we last seeded, so a NEW question always re-seeds even
  // if this screen instance is reused (#21 — previous challenge code persisting).
  const seededFor = useRef<number | null>(null);

  const d = details.data;
  const language: GoCodeLanguage | undefined =
    d?.languages.find((l) => l.se_language_id === selectedSe) ?? d?.languages[0];

  // Seed the editor draft + start timer once details load (editable mode only).
  useEffect(() => {
    if (readOnly || !d || seededFor.current === params.questionId) return;
    seededFor.current = params.questionId;
    dispatch(markEditorStarted({ questionId: params.questionId, at: Date.now() }));
    if (draft === undefined) {
      const seed = d.last_submitted_source ?? language?.boiler_plate ?? '';
      dispatch(setDraft({ questionId: params.questionId, source: seed }));
    }
  }, [readOnly, d, draft, language, dispatch, params.questionId]);

  useEffect(() => {
    if (readOnly) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [readOnly]);

  if (details.isLoading || !d) {
    return (
      <View style={styles.fill}>
        <Loader color={TONE.solid} />
      </View>
    );
  }

  const code = readOnly
    ? (params.source ?? d.last_submitted_source ?? '')
    : (draft ?? d.last_submitted_source ?? language?.boiler_plate ?? '');

  const onChangeCode = (v: string): void => {
    // #13 anti-cheat: block paste. `contextMenuHidden` is unreliable on Android
    // multiline inputs (long-press / the "paste" bubble still fire), so also reject
    // a paste here. A pasted code snippet is multi-line, or a long run of characters
    // inserted at once; real typing arrives a few chars at a time on one line — and
    // Android's IME composing region legitimately reports multi-char deltas per
    // keystroke, so a plain "grew by >1" check wrongly blocks normal typing. Gate on
    // "added a newline" or "added a long run" instead. Toolbar tokens go through
    // `insert()` (setDraft directly), so they're unaffected. Bumping `setPasteTick`
    // forces the controlled TextInput to restore the previous code on a reject.
    const added = v.length - code.length;
    const addsLine = (v.match(/\n/g)?.length ?? 0) > (code.match(/\n/g)?.length ?? 0);
    if (added > 1 && (addsLine || added >= 12)) {
      showToast('Pasting is disabled — type your code');
      setPasteTick((n) => n + 1);
      return;
    }
    dispatch(setDraft({ questionId: params.questionId, source: v }));
  };

  const insert = (token: string): void => {
    const before = code.slice(0, selection.start);
    const after = code.slice(selection.end);
    const next = before + token + after;
    dispatch(setDraft({ questionId: params.questionId, source: next }));
    const caret = selection.start + (PAIRS[token] ?? token.length);
    setSelection({ start: caret, end: caret });
  };

  const timeSpent = (): number =>
    startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : elapsed;

  const run = (): void => {
    setPending('run');
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Run,
        inputData: d.sample_input ?? '',
        source: code,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: () =>
          navigation.navigate('RunOutput', {
            categoryLevelId: params.categoryLevelId,
            questionId: params.questionId,
          }),
        onSettled: () => setPending(null),
      },
    );
  };
  const doSubmit = (): void => {
    setPending('submit');
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Submit,
        inputData: '',
        source: code,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: () =>
          navigation.navigate('SubmitSuccess', {
            categoryLevelId: params.categoryLevelId,
            questionId: params.questionId,
          }),
        onSettled: () => setPending(null),
      },
    );
  };

  // Switching language reloads that language's starter code (#16); confirm first
  // if the user has unsaved edits so we don't silently discard their work.
  const switchLanguage = (l: GoCodeLanguage): void => {
    const currentSe = selectedSe ?? d.languages[0]?.se_language_id;
    if (l.se_language_id === currentSe) {
      setShowLang(false);
      return;
    }
    const apply = (): void => {
      dispatch(setLanguage({ questionId: params.questionId, seLanguageId: l.se_language_id }));
      dispatch(setDraft({ questionId: params.questionId, source: l.boiler_plate ?? '' }));
    };
    const hasEdits =
      (draft ?? '').trim().length > 0 && (draft ?? '') !== (language?.boiler_plate ?? '');
    // Close the language sheet FIRST. It's a native Modal, and `showConfirm` renders a
    // JS overlay (DialogHost) that would otherwise appear *behind* the still-open sheet.
    // Defer the confirm until the Modal has animated out so it lands on top.
    setShowLang(false);
    if (!hasEdits) {
      apply();
      return;
    }
    // The new language may ship no starter code (empty boiler_plate) — don't promise
    // starter code we won't deliver; say plainly that the editor will be cleared.
    const hasStarter = (l.boiler_plate ?? '').trim().length > 0;
    setTimeout(() => {
      showConfirm({
        title: 'Switch language?',
        message: hasStarter
          ? 'Switching language replaces your current code with the starter code for the new language.'
          : `Switching language clears your current code so you can start fresh in ${l.language}.`,
        confirmText: 'Switch',
        cancelText: 'Cancel',
        destructive: true,
        onConfirm: apply,
      });
    }, SHEET_DISMISS_MS);
  };

  const renderLangOption = (l: GoCodeLanguage): JSX.Element => {
    const lm = langMeta(l.language);
    const on = (selectedSe ?? d.languages[0]?.se_language_id) === l.se_language_id;
    return (
      <Touchable
        key={l.question_language_id}
        accessibilityLabel={l.language}
        onPress={() => switchLanguage(l)}
        style={[
          styles.langOpt,
          { borderColor: on ? TONE.solid : T.line, backgroundColor: on ? TONE.soft : T.surface },
        ]}
      >
        <Text style={styles.langOptEmoji}>{lm.emoji}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.langOptName}>{l.language}</Text>
          {lm.version ? <Text style={styles.langOptVer}>{lm.version}</Text> : null}
        </View>
        {on ? (
          <View style={styles.langCheck}>
            <Icon.check size={12} color="#fff" />
          </View>
        ) : (
          <Icon.chevronRight size={16} color={T.mutedSoft} />
        )}
      </Touchable>
    );
  };

  // Language picker search + Popular/All split (#10). The API returns only the
  // question's enabled languages, so grouping only kicks in when there are many.
  const langNorm = langQuery.trim().toLowerCase();
  const langList = d.languages.filter((l) => l.language.toLowerCase().includes(langNorm));
  const langGrouped = !langNorm && langList.length > 5;
  const multiLang = d.languages.length > 1;

  // #6 — a By-language entry fixes the language; hide the switcher even if the
  // question happens to expose more than one.
  const canSwitch = multiLang && !params.lockLanguage;
  const meta = langMeta(language?.language ?? '');
  const fileName = `solution.${fileExt(language?.language ?? '')}`;

  return (
    <View style={[styles.fill, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Icon.chevronLeft size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {readOnly ? 'My code' : d.title}
          </Text>
          <Text style={styles.topSub}>
            {d.difficulty} · {language?.language ?? 'Code'}
          </Text>
        </View>
        {readOnly ? (
          <Chip
            bg={params.accepted === false ? ST.dangerSoft : ST.successSoft}
            color={params.accepted === false ? ST.danger : ST.success}
            mono
          >
            {params.accepted === false ? 'Attempted' : 'Accepted'}
          </Chip>
        ) : null}
      </View>

      <View style={styles.langRow}>
        <Touchable
          accessibilityLabel="Choose language"
          disabled={readOnly || !canSwitch}
          onPress={() => {
            setLangQuery('');
            setShowLang(true);
          }}
          style={styles.langPill}
        >
          <Text style={styles.langEmoji}>{meta.emoji}</Text>
          <Text style={styles.langName}>
            {language?.language ?? 'Language'}
            {meta.version ? ` ${meta.version}` : ''}
          </Text>
          {!readOnly && canSwitch ? <Icon.chevronDown size={12} color={T.mutedSoft} /> : null}
        </Touchable>
        <View style={styles.langRight}>
          <Diff d={d.difficulty} />
          <Text style={styles.timer}>
            {readOnly
              ? params.submittedAt
                ? timeAgo(params.submittedAt)
                : 'READ-ONLY'
              : fmtTime(elapsed)}
          </Text>
        </View>
      </View>

      <View style={styles.editorWrap}>
        <DarkCodeEditor
          code={code}
          readOnly={readOnly}
          fileName={fileName}
          footer={readOnly ? 'READ-ONLY' : 'SAVED'}
          selection={selection}
          onChangeCode={onChangeCode}
          onSelectionChange={setSelection}
        />
      </View>

      {!readOnly ? (
        <View style={styles.toolbarWrap}>
          <CodeToolbar onInsert={insert} />
        </View>
      ) : null}

      {!readOnly ? (
        <View style={styles.consoleWrap}>
          <View style={styles.consoleCard}>
            <View style={styles.consoleLeft}>
              <Icon.docs size={14} color={T.muted} />
              <Text style={styles.consoleLabel}>CONSOLE</Text>
            </View>
            <Text style={styles.consoleStatus}>{pending === 'run' ? 'RUNNING…' : 'READY'}</Text>
          </View>
        </View>
      ) : null}

      {readOnly ? (
        <>
          {params.totalTests != null && params.totalTests > 0 ? (
            <View style={styles.consoleWrap}>
              <View style={styles.resultCard}>
                <View style={styles.resultLeft}>
                  {params.accepted !== false ? (
                    <Icon.check size={14} color={ST.success} />
                  ) : (
                    <Icon.x size={13} color={ST.danger} />
                  )}
                  <Text
                    style={[
                      styles.resultLabel,
                      { color: params.accepted !== false ? ST.success : ST.danger },
                    ]}
                  >
                    {params.accepted !== false ? 'ACCEPTED' : 'NOT ACCEPTED'} ·{' '}
                    {params.passedTests ?? 0} / {params.totalTests} TESTS PASSED
                  </Text>
                </View>
                <Text style={styles.resultMetrics}>
                  {params.runtimeMs ?? 0}MS · {params.memoryKb ?? 0}KB
                </Text>
              </View>
            </View>
          ) : null}
          <View style={{ height: insets.bottom + 16 }} />
        </>
      ) : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <Touchable
            accessibilityLabel="Run"
            onPress={run}
            disabled={pending !== null}
            style={[styles.runBtn, { opacity: pending ? 0.6 : 1 }]}
          >
            <Icon.play size={13} color={TONE.solid} />
            <Text style={styles.runText}>{pending === 'run' ? 'Running…' : 'Run'}</Text>
          </Touchable>
          <PrimaryButton
            label={pending === 'submit' ? 'Submitting…' : 'Submit'}
            leftIcon="check"
            onPress={doSubmit}
            disabled={pending !== null}
            loading={pending === 'submit'}
            height={46}
            style={{ flex: 1.4 }}
          />
        </View>
      )}

      {showLang ? (
        <BottomSheet
          title="Choose language"
          subtitle="Search and pick — same problem, your syntax."
          onClose={() => setShowLang(false)}
          bottomInset={insets.bottom}
        >
          <View style={styles.langSearch}>
            <SearchBox value={langQuery} onChange={setLangQuery} placeholder="Search languages…" />
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18, gap: 8 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {langList.length === 0 ? (
              <Text style={styles.langEmpty}>No languages match “{langQuery}”.</Text>
            ) : langGrouped ? (
              <>
                <Eyebrow style={styles.langGroupHead}>Popular</Eyebrow>
                {langList.slice(0, 5).map(renderLangOption)}
                <Eyebrow style={styles.langGroupHead}>All languages</Eyebrow>
                {langList.slice(5).map(renderLangOption)}
              </>
            ) : (
              langList.map(renderLangOption)
            )}
          </ScrollView>
        </BottomSheet>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  langEmoji: { fontSize: 15 },
  langName: { fontFamily: FONTS.serif, fontSize: 13.5, color: T.ink },
  langRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timer: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  editorWrap: { flex: 1, paddingHorizontal: 14 },
  toolbarWrap: { paddingHorizontal: 14, paddingTop: 10 },
  consoleWrap: { paddingHorizontal: 14, paddingTop: 10 },
  consoleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  consoleLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  consoleLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted, letterSpacing: 0.5 },
  consoleStatus: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 12 },
  runBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: TONE.soft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  runText: { fontFamily: FONTS.sansBold, fontSize: 14, color: TONE.ink },
  langOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  langOptEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  langOptName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  langOptVer: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  langCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langSearch: { paddingHorizontal: 18, paddingBottom: 8 },
  langGroupHead: { marginTop: 8, marginBottom: 2 },
  langEmpty: { fontSize: 13, color: T.muted, paddingVertical: 16, textAlign: 'center' },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  resultLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  resultLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, letterSpacing: 0.4 },
  resultMetrics: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
