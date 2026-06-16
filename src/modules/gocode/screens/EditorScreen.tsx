// Editor — write code + Run (submission_type 1) / Submit (2) against the judge.
// Also serves read-only "My code" (a past submission's source). The
// language_id/compiler_id trap (both = se_language_id) is encoded in buildBody.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { BottomSheet } from '../BottomSheet';
import { Chip, Diff, PrimaryButton } from '../components';
import { CodeToolbar, DarkCodeEditor, type Selection } from '../DarkCode';
import { Icon } from '../Icons';
import { ASSIGNMENT_TYPE_ID, SUBMISSION_TYPE, langMeta } from '../constants';
import { useQuestionDetails, useSubmitQuestion } from '../hooks/useGoCode';
import { markEditorStarted, selectGoCodeState, setDraft, setLanguage } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeLanguage, GoCodeStackParamList, SubmissionTypeValue } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Editor'>;

const PAIRS: Record<string, number> = { '{}': 1, '[]': 1, '()': 1 };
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
  const [pending, setPending] = useState<'run' | 'submit' | null>(null);
  const [showLang, setShowLang] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const initialized = useRef(false);

  const d = details.data;
  const language: GoCodeLanguage | undefined =
    d?.languages.find((l) => l.se_language_id === selectedSe) ?? d?.languages[0];

  // Seed the editor draft + start timer once details load (editable mode only).
  useEffect(() => {
    if (readOnly || !d || initialized.current) return;
    initialized.current = true;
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

  const buildBody = (submissionType: SubmissionTypeValue, inputData: string) => ({
    time_spent: startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : elapsed,
    source: code,
    submission_type: submissionType,
    compiler_id: language?.se_language_id ?? 0, // se_language_id (NOT platform language_id)
    input_data: inputData,
    sphere_engine_problem_id: d.sphere_engine_problem_id,
    question_id: params.questionId,
    assignment_type_id: ASSIGNMENT_TYPE_ID,
    language_id: language?.se_language_id ?? 0, // also se_language_id (the trap)
    category_level_id: params.categoryLevelId,
  });

  const run = (): void => {
    setPending('run');
    submit.mutate(buildBody(SUBMISSION_TYPE.Run, d.sample_input ?? ''), {
      onSuccess: () =>
        navigation.navigate('RunOutput', {
          categoryLevelId: params.categoryLevelId,
          questionId: params.questionId,
        }),
      onSettled: () => setPending(null),
    });
  };
  const doSubmit = (): void => {
    setPending('submit');
    submit.mutate(buildBody(SUBMISSION_TYPE.Submit, ''), {
      onSuccess: () =>
        navigation.navigate('SubmitSuccess', {
          categoryLevelId: params.categoryLevelId,
          questionId: params.questionId,
        }),
      onSettled: () => setPending(null),
    });
  };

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
          <Chip bg={ST.successSoft} color={ST.success} mono>
            Accepted
          </Chip>
        ) : (
          <View style={styles.editIcon}>
            <Icon.edit size={15} color={T.muted} />
          </View>
        )}
      </View>

      <View style={styles.langRow}>
        <Touchable
          accessibilityLabel="Choose language"
          disabled={readOnly}
          onPress={() => setShowLang(true)}
          style={styles.langPill}
        >
          <Text style={styles.langEmoji}>{meta.emoji}</Text>
          <Text style={styles.langName}>
            {language?.language ?? 'Language'}
            {meta.version ? ` ${meta.version}` : ''}
          </Text>
          {!readOnly ? <Icon.chevronDown size={12} color={T.mutedSoft} /> : null}
        </Touchable>
        <View style={styles.langRight}>
          <Diff d={d.difficulty} />
          <Text style={styles.timer}>{readOnly ? 'READ-ONLY' : fmtTime(elapsed)}</Text>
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
        <View style={{ height: insets.bottom + 16 }} />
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
          subtitle="Same problem, your syntax."
          onClose={() => setShowLang(false)}
          bottomInset={insets.bottom}
        >
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18, gap: 8 }}
            showsVerticalScrollIndicator={false}
          >
            {d.languages.map((l) => {
              const lm = langMeta(l.language);
              const on = (selectedSe ?? d.languages[0]?.se_language_id) === l.se_language_id;
              return (
                <Touchable
                  key={l.question_language_id}
                  accessibilityLabel={l.language}
                  onPress={() => {
                    dispatch(
                      setLanguage({
                        questionId: params.questionId,
                        seLanguageId: l.se_language_id,
                      }),
                    );
                    setShowLang(false);
                  }}
                  style={[
                    styles.langOpt,
                    {
                      borderColor: on ? TONE.solid : T.line,
                      backgroundColor: on ? TONE.soft : T.surface,
                    },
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
            })}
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
  editIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
});
