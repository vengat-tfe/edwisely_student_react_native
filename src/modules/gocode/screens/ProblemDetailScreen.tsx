// Problem detail — tabbed Description / Hints / Submissions
// (getGoCodeQuestionDetails + getQuestionSubmissionHistory). Solved state is
// derived from the details + history, not a separate route.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import {
  Chip,
  Diff,
  Eyebrow,
  HexIcon,
  PageHeader,
  PrimaryButton,
  Segmented,
  cardStyle,
} from '../components';
import { ProblemDetailSkeleton } from '../skeletons';
import { MathOrText } from '../MathText';
import { Icon } from '../Icons';
import { useCategoryQuestions, useQuestionDetails, useSubmissionHistory } from '../hooks/useGoCode';
import { STATUS_ACCEPTED, SUBMISSION_TYPE } from '../constants';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { GoCodeStackParamList, SubmissionHistoryItem } from '../types';
import { formatSubmissionDate, verdictMeta } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'ProblemDetail'>;

export const ProblemDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();

  const details = useQuestionDetails(params.categoryLevelId, params.questionId);
  const history = useSubmissionHistory(params.categoryLevelId, params.questionId);
  const questions = useCategoryQuestions(params.categoryLevelId);
  const [tab, setTab] = useState<'desc' | 'hints' | 'subs'>(params.tab ?? 'desc');
  // #8 — "Start coding" opens the prototype's "best on a larger screen" notice
  // (matches the prototype's DesktopRequired popup), not a generic confirm.
  const [showDesktopNote, setShowDesktopNote] = useState(false);

  if (details.isLoading) {
    return (
      <View style={styles.fill}>
        <PageHeader topInset={insets.top} title="Problem" onBack={() => navigation.goBack()} />
        <ProblemDetailSkeleton />
      </View>
    );
  }

  const d = details.data;
  const subs = history.data ?? [];
  // ISS_020 — the count reflects graded SUBMITS only; a Run is recorded server-side but is
  // not a submission, so it must not inflate this number. The list below still shows runs
  // (each row labelled "run"), so nothing recorded disappears.
  const submitCount = subs.filter((s) => s.submission_type === SUBMISSION_TYPE.Submit).length;
  const solved = (d?.student_status ?? -1) > 0 || subs.some((s) => s.marked_completed === 1);
  // GC_013 — hints come from the API `hint` field ONLY (newline-separated), never fabricated
  // "sample" placeholders. Empty → the Hints tab shows an empty state.
  const hints = (d?.hint ?? '')
    .split(/\r?\n/)
    .map((h) => h.trim())
    .filter(Boolean);
  const summary = questions.data?.questions.find((x) => x.question_id === params.questionId);
  // Prefer an accepted graded *submit* (type 2) — only those carry the per-test
  // breakdown (`testcases`) and the real submitted source; a *run* (type 1) has
  // `testcases: []`. Fall back to any accepted, then the latest submission.
  const best =
    subs.find(
      (s) => s.submission_type === SUBMISSION_TYPE.Submit && s.status_code === STATUS_ACCEPTED,
    ) ??
    subs.find((s) => s.status_code === STATUS_ACCEPTED) ??
    subs[0];
  const subtitle =
    params.categoryName && params.levelName
      ? `${params.categoryName} · ${params.levelName}`
      : (params.categoryName ?? d?.topics?.[0]);

  const openEditor = (readOnly: boolean, sub?: SubmissionHistoryItem): void =>
    navigation.navigate('Editor', {
      categoryLevelId: params.categoryLevelId,
      questionId: params.questionId,
      readOnly,
      // GC_007 — an editable entry (Start coding / Try again) always opens a BLANK
      // editor: no boilerplate, no last-submitted code, no leftover draft.
      fresh: !readOnly,
      lockLanguage: params.lockLanguage,
      source: sub?.source,
      // GC_015 — show the code in the language it was submitted in (compiler_id).
      sourceCompilerId: sub?.compiler_id,
      // Read-only "My code" gets the submission's test breakdown (#28).
      passedTests: sub?.testcases.filter((t) => t.status_code === STATUS_ACCEPTED).length,
      totalTests: sub?.testcases.length,
      accepted: sub ? sub.status_code === STATUS_ACCEPTED : undefined,
      runtimeMs: sub?.execution_time,
      memoryKb: sub?.execution_memory,
      submittedAt: sub?.submission_timestamp,
    });

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title={
          <Text style={styles.titleRow}>
            <Text style={styles.titleNum}>
              {summary ? String(summary.order_index).padStart(2, '0') : '—'} /{' '}
            </Text>
            {d?.title ?? 'Problem'}
          </Text>
        }
        subtitle={subtitle ?? undefined}
        onBack={() => navigation.goBack()}
        right={
          solved ? (
            <Chip bg={ST.successSoft} color={ST.success} mono>
              Solved
            </Chip>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
      >
        {d ? (
          <>
            <View style={styles.tagRow}>
              <Diff d={d.difficulty} />
              {d.topics.map((t) => (
                <Chip key={t} bg={T.surfaceAlt} color={T.muted} mono>
                  {t}
                </Chip>
              ))}
            </View>

            <Segmented
              options={[
                { id: 'desc', label: 'Description' },
                { id: 'hints', label: `Hints · ${hints.length}` },
                { id: 'subs', label: `Submissions · ${submitCount}` },
              ]}
              value={tab}
              onChange={(id) => setTab(id as typeof tab)}
            />

            {tab === 'desc' ? (
              <View style={{ marginTop: 16 }}>
                {solved ? (
                  <View style={styles.solvedBanner}>
                    <View style={styles.solvedIcon}>
                      <Icon.check size={18} color="#fff" strokeWidth={2.6} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.solvedTitle}>You solved this problem</Text>
                      {best ? (
                        <Text style={styles.solvedMeta}>
                          {best.compiler_name.toUpperCase()} · {best.execution_time} MS ·{' '}
                          {best.execution_memory} KB
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}
                <Eyebrow>Problem</Eyebrow>
                {/* BUG_008 — typeset LaTeX (e.g. $10^2$) with KaTeX; plain text when there's none. */}
                <MathOrText
                  value={d.description}
                  style={styles.body}
                  color={T.ink}
                  fontSize={14.5}
                />

                {d.examples ? (
                  <>
                    <Eyebrow style={{ marginTop: 20 }}>Examples</Eyebrow>
                    <View style={styles.codeBlock}>
                      <Text style={styles.codeMono}>{d.examples}</Text>
                    </View>
                  </>
                ) : null}

                {d.input_format1 || d.output_format1 ? (
                  <>
                    <Eyebrow style={{ marginTop: 20 }}>Format</Eyebrow>
                    {d.input_format1 ? <FormatLine label="Input" value={d.input_format1} /> : null}
                    {d.output_format1 ? (
                      <FormatLine label="Output" value={d.output_format1} />
                    ) : null}
                    {d.input_format2 ? (
                      <FormatLine label="Input 2" value={d.input_format2} />
                    ) : null}
                    {d.output_format2 ? (
                      <FormatLine label="Output 2" value={d.output_format2} />
                    ) : null}
                  </>
                ) : null}

                <Eyebrow style={{ marginTop: 20 }}>Constraints</Eyebrow>
                {/* BUG_008 — constraints are where powers/inequalities ($10^9$) usually live. */}
                <MathOrText
                  value={d.constraints_for_input}
                  style={styles.constraint}
                  color={T.muted}
                  fontSize={12}
                />
                {d.constraints_for_output ? (
                  <MathOrText
                    value={d.constraints_for_output}
                    style={styles.constraint}
                    color={T.muted}
                    fontSize={12}
                  />
                ) : null}

                {d.sample_input || d.sample_output ? (
                  <>
                    <Eyebrow style={{ marginTop: 20 }}>Sample</Eyebrow>
                    <View style={styles.sampleCard}>
                      <Text style={styles.sampleLabel}>Input</Text>
                      <Text style={styles.sampleValue}>{d.sample_input || '—'}</Text>
                      <Text style={[styles.sampleLabel, { marginTop: 8 }]}>Output</Text>
                      <Text style={[styles.sampleValue, styles.sampleOut]}>
                        {d.sample_output || '—'}
                      </Text>
                    </View>
                  </>
                ) : null}
              </View>
            ) : null}

            {tab === 'hints' ? (
              <View style={{ marginTop: 16, gap: 10 }}>
                <Eyebrow>Hints — peek when stuck</Eyebrow>
                {hints.length === 0 ? (
                  <Text style={styles.emptyLine}>No hints available</Text>
                ) : (
                  // ISS_003 — hints are ALWAYS shown (no tap-to-reveal). The card is
                  // non-interactive; the hint text is visible as soon as the Hints tab opens.
                  hints.map((text, i) => (
                    <View
                      key={i}
                      style={[
                        cardStyle,
                        { backgroundColor: TONE.soft, borderColor: `${TONE.solid}33` },
                      ]}
                    >
                      <View style={styles.hintRow}>
                        <Icon.bulb size={18} color={TONE.solid} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Eyebrow color={TONE.ink}>
                            Hint {i + 1} / {hints.length}
                          </Eyebrow>
                          <Text style={[styles.hintText, { color: T.ink }]}>{text}</Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'subs' ? (
              <View style={{ marginTop: 16 }}>
                <Eyebrow>Your submissions</Eyebrow>
                {history.isLoading ? (
                  <Loader fullscreen={false} color={TONE.solid} />
                ) : subs.length === 0 ? (
                  <Text style={styles.emptyLine}>
                    No submissions yet — start coding to see them here.
                  </Text>
                ) : (
                  <View style={{ gap: 9, marginTop: 10 }}>
                    {subs.map((s) => (
                      <SubmissionRow
                        key={s.student_submission_id}
                        item={s}
                        onPress={() => openEditor(true, s)}
                      />
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {solved ? (
          <>
            <Touchable
              accessibilityLabel="View my code"
              onPress={() => openEditor(true, best)}
              style={styles.outlineFooterBtn}
            >
              <Icon.code size={14} color={T.muted} />
              <Text style={styles.outlineFooterText}>View my code</Text>
            </Touchable>
            <PrimaryButton
              label="Try again"
              rightIcon="arrowRight"
              onPress={() => openEditor(false)}
              height={44}
              style={{ flex: 1 }}
            />
          </>
        ) : (
          // GC_010 — the language + "· earn points" line was static/misleading, so it's
          // dropped and "Start coding" fills the full footer width.
          <PrimaryButton
            label="Start coding"
            leftIcon="code"
            onPress={() => setShowDesktopNote(true)}
            height={46}
            style={{ flex: 1 }}
          />
        )}
      </View>

      {showDesktopNote ? (
        <View style={styles.noteOverlay}>
          <Touchable
            accessibilityLabel="Dismiss"
            onPress={() => setShowDesktopNote(false)}
            style={StyleSheet.absoluteFill}
          >
            <View style={styles.noteScrim} />
          </Touchable>
          <View style={styles.noteCard}>
            <HexIcon size={64} from={TONE2.solid} to={TONE2.ink}>
              <Icon.grid size={28} color="#fff" />
            </HexIcon>
            <Eyebrow color={TONE2.ink} style={{ marginTop: 14 }}>
              Best on a larger screen
            </Eyebrow>
            <Text style={styles.noteTitle}>
              The editor opens on <Text style={styles.noteTitleItalic}>tablet &amp; desktop</Text>
            </Text>
            <Text style={styles.noteBody}>
              Writing and testing code needs more room. Switch to a tablet or laptop to start
              solving.
            </Text>
            <View style={styles.noteList}>
              <Eyebrow>On mobile you can</Eyebrow>
              <View style={{ marginTop: 8, gap: 6 }}>
                {[
                  'Read problem descriptions',
                  'View examples and constraints',
                  'Check hints and solutions',
                  'Browse other problems',
                ].map((x) => (
                  <View key={x} style={styles.noteListRow}>
                    <Icon.check size={13} color={ST.success} />
                    <Text style={styles.noteListText}>{x}</Text>
                  </View>
                ))}
              </View>
            </View>
            <PrimaryButton
              label="Got it"
              onPress={() => setShowDesktopNote(false)}
              height={46}
              style={{ width: '100%', marginTop: 16 }}
            />
            <Touchable
              accessibilityLabel="Open editor anyway"
              onPress={() => {
                setShowDesktopNote(false);
                openEditor(false);
              }}
              style={styles.noteGhostBtn}
            >
              <Text style={styles.noteGhostText}>Open editor anyway</Text>
            </Touchable>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const FormatLine = ({ label, value }: { label: string; value: string }): JSX.Element => (
  <View style={{ marginTop: 8 }}>
    <Text style={styles.formatLabel}>{label.toUpperCase()}</Text>
    <Text style={styles.constraint}>{value}</Text>
  </View>
);

const SubmissionRow = ({
  item,
  onPress,
}: {
  item: SubmissionHistoryItem;
  onPress: () => void;
}): JSX.Element => {
  const m = verdictMeta(item.status_name, item.status_code === STATUS_ACCEPTED);
  return (
    <Touchable
      accessibilityLabel={`Submission ${item.student_submission_id}`}
      onPress={onPress}
      style={cardStyle}
    >
      <View style={styles.subHead}>
        <Chip bg={m.bg} color={m.fg} mono>
          {m.label}
        </Chip>
        <Text style={styles.subWhen}>{formatSubmissionDate(item.submission_timestamp)}</Text>
      </View>
      <View style={styles.subMetaRow}>
        <Text style={styles.subMeta}>{item.compiler_name}</Text>
        <View style={styles.dot} />
        <Text style={styles.subMeta}>
          {item.submission_type === 2 ? `score ${item.score}` : 'run'}
        </Text>
        <View style={styles.dot} />
        <Text style={styles.subMeta}>{item.execution_memory}KB</Text>
        <Icon.chevronRight size={14} color={T.mutedSoft} style={{ marginLeft: 'auto' }} />
      </View>
    </Touchable>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  titleRow: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink },
  titleNum: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  tagRow: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 14,
  },
  solvedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: ST.successSoft,
    borderWidth: 1,
    borderColor: `${ST.success}40`,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  solvedIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ST.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solvedTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: ST.success },
  solvedMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted, marginTop: 2 },
  body: { marginTop: 8, fontSize: 14.5, lineHeight: 24, color: T.ink, fontFamily: FONTS.sans },
  codeBlock: { backgroundColor: T.surfaceAlt, borderRadius: 9, padding: 12, marginTop: 8 },
  codeMono: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink, lineHeight: 20 },
  sampleCard: { backgroundColor: T.surfaceAlt, borderRadius: 9, padding: 12, marginTop: 8 },
  sampleLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sampleValue: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink, lineHeight: 20, marginTop: 2 },
  sampleOut: { fontFamily: FONTS.monoBold },
  constraint: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.muted,
    marginTop: 4,
    lineHeight: 18,
  },
  formatLabel: { fontSize: 9, fontFamily: FONTS.monoBold, color: T.mutedSoft, letterSpacing: 0.4 },
  hintRow: { flexDirection: 'row', gap: 11, alignItems: 'flex-start' },
  hintText: { fontSize: 13.5, marginTop: 6, lineHeight: 20, fontFamily: FONTS.sans },
  emptyLine: { fontSize: 13, color: T.muted, marginTop: 10 },
  subHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subWhen: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  subMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  subMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: T.mutedSoft },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  outlineFooterBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineFooterText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },

  // "Best on a larger screen" notice (#8) — 1:1 with the prototype's DesktopRequired popup.
  noteOverlay: { ...StyleSheet.absoluteFillObject },
  noteScrim: { flex: 1, backgroundColor: 'rgba(18,16,14,0.45)' },
  noteCard: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: '18%',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 24 },
    elevation: 12,
  },
  noteTitle: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    lineHeight: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 6,
    textAlign: 'center',
  },
  noteTitleItalic: { fontFamily: FONTS.serifItalic },
  noteBody: { fontSize: 13, lineHeight: 20, color: T.muted, marginTop: 8, textAlign: 'center' },
  noteList: {
    alignSelf: 'stretch',
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginTop: 14,
  },
  noteListRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  noteListText: { fontSize: 13, color: T.ink },
  noteGhostBtn: {
    width: '100%',
    marginTop: 4,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteGhostText: { color: TONE.solid, fontSize: 13.5, fontFamily: FONTS.sansSemibold },
});
