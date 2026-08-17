// Personality (Big Five / OCEAN) flow — wired to the personality APIs.
// Modes: overview → 44-question quiz (answers submit per-tap) → report (current or an archived
// semester). Scoring is SERVER-side: after the last answer the report is generated async, so the
// report view polls until it's ready. Neuroticism is shown RAW (high = more reactive).
import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import {
  downloadToDevice,
  ensureOnline,
  hideLoader,
  showAlert,
  showLoader,
  showToast,
} from '@core/utils';

import {
  Avatar,
  Bar,
  GradientHero,
  PageHeader,
  Ring,
  SecHead,
  TraitBar,
  TraitRadar,
} from '../components';
import { BIG_FIVE, PERSONALITY_TYPES, SCALE, TRAIT_KEYS } from '../data/personality';
import {
  useCurrentSemester,
  useQuestions,
  useReport,
  useReportHistory,
  useSubmitAnswer,
} from '../hooks/usePersonality';
import { peerMatchPct, personalityApi, type PersonalityReport } from '../services/personalityApi';
import { bandLabel, deriveType, parseInline, parseMarkdown, type MdBlock } from '../utils';
import { Icon } from '../Icons';
import { FONTS, inkOn, ST, T, TEAL, type Tone } from '../theme';
import type { PersonalityType, Scores } from '../types';

// PER-007 — the "Around You" (Peer Activity) entry point is built but hidden for now (product
// decision; the `around` module is also still on placeholder data). Flip to true to show it.
const SHOW_AROUND = false;

const typeByName = (name?: string): PersonalityType =>
  Object.values(PERSONALITY_TYPES).find((t) => t.name === name) ?? PERSONALITY_TYPES.Explorer!;

// "YYYY-MM-DD HH:MM:SS" → "Mon YYYY" (no Intl — Hermes-safe).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (d: string): string => {
  const m = /^(\d{4})-(\d{2})/.exec(d ?? '');
  if (!m) return '';
  return `${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`;
};

const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

// Archetype for a report: prefer the API's profile_type, else derive from raw scores.
const reportType = (r: PersonalityReport): PersonalityType => {
  if (r.profileType) {
    const known = Object.values(PERSONALITY_TYPES).find((t) => t.name === r.profileType);
    return known ?? { name: r.profileType, desc: r.tagline ?? '', tone: TEAL };
  }
  return deriveType(r.scores);
};

// ── tiny markdown renderer (blocks → <Text>) ──
const Markdown = ({ md }: { md: string | null | undefined }): JSX.Element | null => {
  const blocks: MdBlock[] = parseMarkdown(md);
  if (!blocks.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {blocks.map((b, i) => {
        const spans = b.spans.map((s, j) => (
          <Text key={j} style={s.bold ? styles.mdBold : undefined}>
            {s.text}
          </Text>
        ));
        if (b.kind === 'heading')
          return (
            <Text key={i} style={styles.mdHeading}>
              {spans}
            </Text>
          );
        if (b.kind === 'listItem')
          return (
            <View key={i} style={styles.mdListRow}>
              <Text style={styles.mdBullet}>•</Text>
              <Text style={[styles.mdText, { flex: 1 }]}>{spans}</Text>
            </View>
          );
        return (
          <Text key={i} style={styles.mdText}>
            {spans}
          </Text>
        );
      })}
    </View>
  );
};

export const PersonalityScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const currentSem = useCurrentSemester();
  const questionsQ = useQuestions();
  const submit = useSubmitAnswer();
  const history = useReportHistory(currentSem);

  const [mode, setMode] = useState<'overview' | 'quiz' | 'report'>('overview');
  const [qi, setQi] = useState(0);
  // null = the current semester; a number = an archived semester's report.
  const [selectedSem, setSelectedSem] = useState<number | null>(null);
  // Set when the student finishes the quiz → the report view polls for async generation.
  const [justCompleted, setJustCompleted] = useState(false);

  const reportSem = selectedSem ?? currentSem;
  const reportQ = useReport(reportSem, mode === 'report' && justCompleted && selectedSem === null);

  // Back handling for the internal overview→quiz→report modes on this single native-stack screen.
  // A native back (iOS swipe / Android hardware / programmatic goBack) pops the WHOLE screen to
  // home — but in a sub-mode we want it to return to the OVERVIEW instead. On native-stack
  // `preventDefault` can't stop the iOS swipe, so we DISABLE the gesture in sub-modes (the custom
  // header Back handles those) and re-enable it in overview so a swipe there leaves to home.
  // `beforeRemove` covers Android hardware back (+ any programmatic goBack) on both platforms.
  useEffect(() => {
    // GC_015 — iOS swipe-back is disabled app-wide, so never re-enable it for overview;
    // the custom header Back + beforeRemove still handle sub-mode → overview → home.
    navigation.setOptions({ gestureEnabled: false });
    const sub = navigation.addListener('beforeRemove', (e) => {
      if (mode === 'overview') return; // leaving from overview → home is correct
      e.preventDefault();
      setSelectedSem(null);
      setJustCompleted(false);
      setMode('overview');
    });
    return sub;
  }, [navigation, mode]);

  // Ordered question list (stable by id) with the resumed answer inlined.
  const questions = useMemo(() => {
    const q = questionsQ.data;
    if (!q) return [];
    return [...q.done, ...q.toBeDone].sort((a, b) => a.id - b.id);
  }, [questionsQ.data]);
  const total = questionsQ.data?.total ?? 0;
  const answered = questionsQ.data?.done.length ?? 0;
  const allDone = total > 0 && answered === total;

  const Header = ({
    title = 'Personality',
    subtitle,
    onBack,
    right,
  }: {
    title?: string;
    subtitle: string;
    onBack: () => void;
    right?: JSX.Element;
  }): JSX.Element => (
    <View style={{ paddingTop: insets.top }}>
      <PageHeader title={title} subtitle={subtitle} onBack={onBack} right={right} />
    </View>
  );

  // Save the tapped answer, THEN advance — never before. A blocking loader covers the request,
  // and `onSaved` (move to the next question / report) runs ONLY on a successful save. On failure
  // or offline the loader clears and we stay put (offline shows the global alert; other errors get
  // the hook's "couldn't save" toast), so a failed save can't skip the question.
  const selectAnswer = (questionId: number, optionId: number, onSaved: () => void): void => {
    if (!ensureOnline()) return; // offline → alert + abort before the loader (no flash, no advance)
    showLoader('Saving…');
    submit.mutate(
      { questionId, optionId },
      {
        onSuccess: () => onSaved(),
        onSettled: () => hideLoader(),
      },
    );
  };

  // ───────── OVERVIEW ─────────
  if (mode === 'overview') {
    if (questionsQ.isPending) {
      return (
        <View style={styles.screen}>
          <Header
            subtitle={`A ${total || 44}-question Big Five check-in you can take and refine each semester`}
            onBack={() => navigation.goBack()}
          />
          <Loader />
        </View>
      );
    }
    const ctaLabel = answered === 0 ? 'Start assessment' : allDone ? 'View report' : 'Continue';
    const startQuiz = (): void => {
      if (allDone) {
        setSelectedSem(null);
        setMode('report');
        return;
      }
      const f = questions.findIndex((q) => q.optionId == null);
      setQi(f === -1 ? 0 : f);
      setMode('quiz');
    };
    // "Your result" preview card (prototype): shown once every answer is in AND this semester's
    // report is generated (already fetched by useReportHistory). Links into the full report.
    const currentReport = history.entries.find((e) => e.sem === currentSem)?.report;
    const rt = currentReport ? reportType(currentReport) : null;
    // "Previous reports" = archived semesters ONLY — the current semester is shown above (hero +
    // "Your result"), so exclude it here (with current sem 1 there are none → the section hides).
    const previousReports = history.entries.filter((e) => e.sem !== currentSem);
    return (
      <View style={styles.screen}>
        <Header
          subtitle={`A ${total || 44}-question Big Five check-in you can take and refine each semester`}
          onBack={() => navigation.goBack()}
        />
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
        >
          <GradientHero from={TEAL.solid} to={TEAL.ink}>
            <View style={styles.heroIcon}>
              <Icon.sparkles size={24} color="#fff" />
            </View>
            <Text style={styles.heroTitle}>Know how you tick</Text>
            <Text style={styles.heroBlurb}>
              The Big Five measures five core traits. Answer {total || 44} quick statements — there
              are no right answers.
            </Text>
            <Touchable accessibilityLabel={ctaLabel} onPress={startQuiz} style={styles.heroCta}>
              <Text style={[styles.heroCtaText, { color: TEAL.ink }]}>{ctaLabel}</Text>
              <Icon.arrowRight size={15} color={TEAL.ink} />
            </Touchable>
          </GradientHero>

          <View style={styles.progressCard}>
            {/* Completed state gets a semester-progress header (matches the report card look). */}
            {allDone ? <Text style={styles.cardEyebrow}>{"THIS SEMESTER'S PROGRESS"}</Text> : null}
            <View style={styles.progRow}>
              <Ring
                value={total ? Math.round((answered / total) * 100) : 0}
                size={56}
                stroke={6}
                color={TEAL.solid}
              >
                <Text style={styles.ringText}>
                  {answered}/{total || 44}
                </Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Text style={styles.progTitle}>
                  {allDone ? 'Complete' : `${(total || 44) - answered} questions left`}
                </Text>
                <Text style={styles.progSub}>
                  {allDone ? 'Assessment complete' : 'Take it in one go or across days'}
                </Text>
              </View>
            </View>
          </View>

          {allDone && rt ? (
            <Touchable
              accessibilityLabel="View full report"
              onPress={() => {
                setSelectedSem(null);
                setMode('report');
              }}
              style={[styles.resultCard, { borderColor: `${rt.tone.solid}44` }]}
            >
              <View style={[styles.resultIcon, { backgroundColor: rt.tone.soft }]}>
                <Icon.trophy size={21} color={rt.tone.solid} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.resultEyebrow}>Your result</Text>
                <Text style={styles.resultType}>{rt.name}</Text>
                <Text style={[styles.resultLink, { color: rt.tone.ink }]}>View full report →</Text>
              </View>
            </Touchable>
          ) : null}

          <View>
            <SecHead label="What it measures" eyebrow="5 traits" />
            <View style={{ gap: 9 }}>
              {BIG_FIVE.map((t) => (
                <View key={t.key} style={styles.measureCard}>
                  <View style={styles.measureTop}>
                    <View style={[styles.keyBox, { backgroundColor: t.tone.soft }]}>
                      <Text style={[styles.keyBoxText, { color: t.tone.ink }]}>{t.key}</Text>
                    </View>
                    <Text style={styles.measureName}>{t.name}</Text>
                  </View>
                  <Text style={styles.measureBlurb}>{t.blurb}</Text>
                </View>
              ))}
            </View>
          </View>

          {previousReports.length > 0 ? (
            <View>
              <SecHead label="Previous reports" eyebrow={`${previousReports.length} archived`} />
              <View style={styles.historyCard}>
                {previousReports
                  .slice()
                  .reverse()
                  .map((h, i, arr) => {
                    const t = reportType(h.report);
                    const typeName = h.report.profileType ?? t.name;
                    return (
                      <Touchable
                        key={h.sem}
                        accessibilityLabel={`Semester ${h.sem} report`}
                        onPress={() => {
                          setSelectedSem(h.sem);
                          setJustCompleted(false);
                          setMode('report');
                        }}
                        style={[
                          styles.historyRow,
                          i < arr.length - 1 ? styles.historyDivider : null,
                        ]}
                      >
                        <View style={[styles.historyIcon, { backgroundColor: t.tone.soft }]}>
                          <Icon.sparkles size={16} color={t.tone.solid} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.row1}>
                            <Text style={styles.historySem}>Sem {h.sem}</Text>
                            <Text style={styles.historyWhen}>
                              {monthYear(h.report.completedDate)}
                            </Text>
                          </View>
                          <Text style={[styles.historyType, { color: t.tone.ink }]}>
                            {typeName}
                          </Text>
                        </View>
                        <View style={styles.scoreChips}>
                          {TRAIT_KEYS.map((k) => (
                            <Text key={k} style={styles.scoreChip}>
                              {k}
                              {h.report.scores[k]}
                            </Text>
                          ))}
                        </View>
                        <Icon.chevronRight size={16} color={T.muted} />
                      </Touchable>
                    );
                  })}
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // ───────── QUIZ ─────────
  if (mode === 'quiz') {
    const it = questions[qi];
    if (!it) {
      setMode('overview');
      return <View style={styles.screen} />;
    }
    const cur = it.optionId;
    const n = total || questions.length;
    const pct = Math.round(((qi + 1) / n) * 100);
    const goNext = (): void => {
      if (qi < questions.length - 1) setQi(qi + 1);
      else if (allDone) {
        setSelectedSem(null);
        setJustCompleted(true);
        setMode('report');
      } else setMode('overview');
    };
    return (
      <View style={styles.screen}>
        <Header subtitle={`Question ${qi + 1} of ${n}`} onBack={() => setMode('overview')} />
        <View style={{ paddingTop: 12, paddingHorizontal: 16 }}>
          <Bar value={pct} color={TEAL.solid} height={6} />
        </View>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: insets.bottom + 24 }}
        >
          <View style={styles.qHead}>
            <Text style={styles.qEyebrow}>HOW MUCH DO YOU AGREE?</Text>
            <Text style={styles.qText}>{it.name}</Text>
          </View>
          <View style={{ gap: 9 }}>
            {SCALE.map((sc) => {
              const on = cur === sc.v;
              // Already answered → the non-selected options render DISABLED (dimmed).
              const dim = cur != null && !on;
              return (
                <Touchable
                  key={sc.v}
                  accessibilityLabel={sc.l}
                  // Answers are final: once this question has an answer (cur != null) the options
                  // are VIEW-ONLY — you can navigate back to see it, but not change it.
                  disabled={cur != null}
                  onPress={() =>
                    selectAnswer(it.id, sc.v, () => {
                      // Runs only after the answer is saved.
                      if (qi < questions.length - 1) setQi(qi + 1);
                      else if (
                        questions.every((q) => (q.id === it.id ? true : q.optionId != null))
                      ) {
                        setSelectedSem(null);
                        setJustCompleted(true);
                        setMode('report');
                      } else setMode('overview');
                    })
                  }
                  style={[
                    styles.scaleBtn,
                    {
                      borderColor: on ? TEAL.solid : T.line,
                      backgroundColor: on ? TEAL.soft : T.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.scaleDot,
                      {
                        borderWidth: on ? 0 : 2,
                        borderColor: dim ? T.lineSoft : T.line,
                        backgroundColor: on ? TEAL.solid : 'transparent',
                      },
                    ]}
                  >
                    {on ? <Icon.check size={13} color={inkOn(TEAL.solid)} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.scaleLabel,
                      {
                        fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium,
                        color: dim ? T.mutedSoft : T.ink,
                      },
                    ]}
                  >
                    {sc.l}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <View style={styles.quizNav}>
            <Touchable
              accessibilityLabel="Back"
              disabled={qi === 0}
              onPress={() => qi > 0 && setQi(qi - 1)}
              style={[styles.navBtn, { opacity: qi === 0 ? 0.4 : 1 }]}
            >
              <Icon.chevronLeft size={15} color={T.muted} />
              <Text style={[styles.navBtnText, { color: T.muted }]}>Back</Text>
            </Touchable>
            <Text style={styles.savedText}>
              {answered}/{n} · saved
            </Text>
            <Touchable
              // PER-005 — "Submit" only when every question is answered; if any remain (the student
              // skipped some) show "Skip" so the label doesn't imply the assessment is complete when
              // it can still be continued.
              accessibilityLabel={qi === questions.length - 1 && allDone ? 'Submit' : 'Skip'}
              onPress={goNext}
              style={styles.navBtn}
            >
              <Text style={[styles.navBtnText, { color: T.ink }]}>
                {qi === questions.length - 1 && allDone ? 'Submit' : 'Skip'}
              </Text>
              <Icon.chevronRight size={15} color={T.ink} />
            </Touchable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ───────── REPORT ─────────
  // Explicit annotation: the useQuery<PersonalityReport> generic doesn't propagate through
  // `.data` here (same as the adaptive results screen), so pin it or everything infers `any`.
  const report: PersonalityReport | undefined = reportQ.data;
  const generating = justCompleted && selectedSem === null && (!report || !report.generated);

  if (reportQ.isPending || generating) {
    return (
      <View style={styles.screen}>
        <Header
          subtitle="Big Five · this semester"
          onBack={() => {
            setJustCompleted(false);
            setSelectedSem(null);
            setMode('overview');
          }}
        />
        <View style={styles.centerFill}>
          <Loader />
          {generating ? (
            <Text style={styles.generatingText}>Generating your report — this takes a moment…</Text>
          ) : null}
        </View>
      </View>
    );
  }

  if (!report || reportQ.isError) {
    return (
      <View style={styles.screen}>
        <Header
          subtitle="Big Five"
          onBack={() => {
            setSelectedSem(null);
            setMode('overview');
          }}
        />
        <View style={styles.centerFill}>
          <Text style={styles.emptyText}>
            Your report isn&apos;t ready yet. Finish the assessment, then check back shortly.
          </Text>
        </View>
      </View>
    );
  }

  const isHist = selectedSem !== null;
  const rScores: Scores = report.scores;
  const rType = reportType(report);
  // PER-010 — the most recent GENERATED report BEFORE the one shown, for the per-trait increase/
  // decrease indicator (matches web). null when this is the student's first report.
  const prevScores: Scores | null =
    history.entries.filter((e) => e.sem < reportSem).sort((a, b) => b.sem - a.sem)[0]?.report
      .scores ?? null;
  const traitData = BIG_FIVE.map((t) => ({
    ...t,
    score: rScores[t.key],
    band: bandLabel(rScores[t.key]),
    insight: report.insights?.[t.key],
    delta: prevScores ? rScores[t.key] - prevScores[t.key] : null,
  }));
  const dominant = traitData.slice().sort((a, b) => b.score - a.score)[0]!;

  // Timeline from generated history (+ mark the shown semester). PER-004 — only the viewed report's
  // semester and EARLIER ones: viewing Sem 1 shows just Sem 1 (no prior → section hides); viewing
  // Sem 3 shows Sems 1–3 where data exists. Never a semester AFTER the one being viewed.
  const timeline = history.entries
    .filter((h) => h.sem <= reportSem)
    .slice()
    .sort((a, b) => a.sem - b.sem)
    .map((h) => ({
      sem: `Sem ${h.sem}`,
      scores: h.report.scores,
      type: h.report.profileType ?? reportType(h.report).name,
      current: h.sem === reportSem,
    }));

  // Similar peers: API list, else compute from all_students_score via the peer-match formula.
  // PER-009 — never show a peer whose personality report isn't generated: in the API branch drop
  // 0%-match rows, and in the fallback drop peers whose five scores are all zero. (BE should also
  // exclude ungenerated students from similar_students/all_students_score — this is the safety net.)
  const peers =
    report.similar.length > 0
      ? report.similar
          .filter((p) => p.matchPct > 0)
          .map((p) => ({
            name: p.name,
            match: p.matchPct,
            type: p.profileType ?? '',
            tone: typeByName(p.profileType).tone,
          }))
      : report.allScores
          .filter((p) => TRAIT_KEYS.some((k) => p.scores[k] > 0))
          .map((p) => ({
            name: p.name,
            match: peerMatchPct(rScores, p.scores),
            type: '',
            tone: TEAL,
          }))
          .sort((a, b) => b.match - a.match)
          .slice(0, 3);

  // PER-007 — "Around You" (parity with web): jump to the Peer Activity flow, which is its own
  // root-level module (`around`), so navigate via the parent navigator.
  const openAround = (): void => {
    const parent = navigation.getParent() as { navigate: (n: string) => void } | undefined;
    (parent ?? (navigation as unknown as { navigate: (n: string) => void })).navigate('around');
  };

  const onDownload = (): void => {
    if (!ensureOnline()) return;
    showLoader('Preparing PDF…');
    void personalityApi
      // PER-006 — pass the accent tint so the server renders a finished, coloured PDF instead of the
      // default washed-out/greyed template. (BE to confirm it applies this to accents, not opacity.)
      .downloadReport(reportSem, TEAL.solid)
      .then((url) => {
        if (!url) {
          showAlert('The report PDF isn’t available yet. Please try again shortly.');
          return undefined;
        }
        // Download the presigned PDF straight to the device instead of opening the webapp URL:
        // Android → public Downloads + system notification; iOS → the Save-to-Files share sheet.
        return downloadToDevice({
          url,
          filename: `personality-report-sem-${reportSem}.pdf`,
          mimeType: 'application/pdf',
        }).then(() => {
          // iOS shows its own share sheet; on Android confirm the silent save with a toast.
          if (Platform.OS === 'android') showToast('Report saved to Downloads');
        });
      })
      .catch(() => showAlert('Could not download the report.'))
      .finally(() => hideLoader());
  };

  return (
    <View style={styles.screen}>
      <Header
        title={isHist ? `Sem ${reportSem} report` : 'Your report'}
        subtitle={
          isHist ? `Big Five · ${monthYear(report.completedDate)}` : 'Big Five · this semester'
        }
        onBack={() => {
          setSelectedSem(null);
          setJustCompleted(false);
          setMode('overview');
        }}
        right={
          <View style={styles.finalPill}>
            <Icon.check size={11} color={ST.success} />
            <Text style={styles.finalPillText}>{isHist ? 'ARCHIVED' : 'FINAL'}</Text>
          </View>
        }
      />
      <ScrollView
        // PER-001 — key per shown report so switching overview → a report (or between semesters)
        // REMOUNTS the ScrollView at the top instead of reusing the overview's scroll offset (which
        // left the report opening scrolled to the middle).
        key={`report-${reportSem}`}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
      >
        <GradientHero from={rType.tone.solid} to={rType.tone.ink} padding={22}>
          <Text style={styles.archEyebrow}>YOUR ARCHETYPE</Text>
          <Text style={styles.archName}>{rType.name}</Text>
          <Text style={styles.archDesc}>
            {report.tagline || rType.desc} Your strongest trait is{' '}
            <Text style={{ fontFamily: FONTS.sansBold }}>{dominant.name}</Text> ({dominant.score}).
          </Text>
        </GradientHero>

        <View style={styles.card}>
          <View style={{ alignItems: 'center' }}>
            <TraitRadar traits={traitData} tone={rType.tone} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>YOUR FIVE TRAITS</Text>
          <View style={{ gap: 14 }}>
            {traitData.map((t) => (
              <TraitBar key={t.key} trait={t} score={t.score} band={t.band} delta={t.delta} />
            ))}
          </View>
        </View>

        <View>
          <SecHead label="What this means" />
          <View style={{ gap: 10 }}>
            {traitData.map((t) => {
              const tone: Tone = t.tone;
              const text = t.insight?.text || (t.score >= 50 ? t.high : t.low);
              const facets = t.insight?.facets?.length ? t.insight.facets : t.facets;
              return (
                <View key={t.key} style={styles.detailCard}>
                  <View style={styles.detailTop}>
                    <View style={[styles.keyBox, { backgroundColor: tone.soft }]}>
                      <Text style={[styles.keyBoxText, { color: tone.ink }]}>{t.key}</Text>
                    </View>
                    <Text style={styles.detailName}>{t.name}</Text>
                    <Text style={[styles.detailBand, { color: tone.ink }]}>{t.band}</Text>
                  </View>
                  <Text style={styles.detailText}>{text}</Text>
                  {/* PER-011 — the `insight` line gets a tinted highlight panel (parity with web,
                      where this sentence sits in an emphasised box), instead of plain body text. */}
                  {t.insight?.insight ? (
                    <View style={[styles.insightBox, { backgroundColor: tone.soft }]}>
                      <Text style={styles.insightBoxText}>{t.insight.insight}</Text>
                    </View>
                  ) : null}
                  <View style={styles.facetRow}>
                    {facets.map((f, i) => (
                      <Text
                        key={i}
                        style={[styles.facet, { color: tone.ink, backgroundColor: tone.soft }]}
                      >
                        {f}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {report.strengthsMd ? (
          <View style={styles.card}>
            <View style={styles.insightHead}>
              <Icon.trend size={15} color={ST.success} strokeWidth={2} />
              <Text style={styles.insightHeadText}>YOUR STRENGTHS</Text>
            </View>
            <Markdown md={report.strengthsMd} />
          </View>
        ) : null}

        {report.growthMd ? (
          <View style={styles.card}>
            <View style={styles.insightHead}>
              <Icon.flag size={15} color={ST.warning} strokeWidth={2} />
              <Text style={styles.insightHeadText}>AREAS TO GROW</Text>
            </View>
            <Markdown md={report.growthMd} />
          </View>
        ) : null}

        {report.studyBlocks && report.studyBlocks.length > 0 ? (
          <View>
            <SecHead label="How to study & work" />
            <View style={{ gap: 10 }}>
              {report.studyBlocks.map((b, i) => (
                <View key={i} style={styles.detailCard}>
                  <Text style={styles.studyTitle}>{b.title}</Text>
                  <View style={{ gap: 8, marginTop: 8 }}>
                    {b.items.map((item, j) => (
                      <View key={j} style={styles.mdListRow}>
                        <View style={styles.studyDot} />
                        <Text style={[styles.mdText, { flex: 1 }]}>
                          {/* Bold the API's `highlights` phrases within the action-item text
                            (they arrive as a separate list, not **markdown**). */}
                          {parseInline(item.text, item.highlights).map((s, k) => (
                            <Text key={k} style={s.bold ? styles.mdBold : undefined}>
                              {s.text}
                            </Text>
                          ))}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {timeline.length > 1 ? (
          <View style={styles.card}>
            <Text style={styles.cardEyebrow}>CHANGE OVER TIME</Text>
            <View style={{ gap: 11 }}>
              {timeline.map((h, i) => {
                const ht = typeByName(h.type);
                return (
                  <View key={i} style={styles.timelineRow}>
                    <View style={styles.timelineLabel}>
                      <Text
                        style={[styles.timelineSem, { color: h.current ? ht.tone.ink : T.muted }]}
                      >
                        {h.sem}
                      </Text>
                      {/* Current semester marker — BELOW the "Sem N" text (in the label column) so
                        it doesn't sit beside the bars and shrink them; bars stay aligned everywhere. */}
                      {h.current ? (
                        <View style={[styles.nowPill, { backgroundColor: ht.tone.solid }]}>
                          <Text style={[styles.nowPillText, { color: inkOn(ht.tone.solid) }]}>
                            NOW
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.timelineBars}>
                      {TRAIT_KEYS.map((k) => (
                        <View key={k} style={styles.timelineCell}>
                          <View
                            style={{
                              position: 'absolute',
                              bottom: 0,
                              left: 0,
                              right: 0,
                              height: `${h.scores[k]}%`,
                              backgroundColor: h.current ? ht.tone.solid : `${ht.tone.solid}66`,
                            }}
                          />
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={styles.timelineAxis}>
              {TRAIT_KEYS.map((k) => (
                <Text key={k} style={styles.axisLabel}>
                  {k}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {peers.length > 0 ? (
          <View>
            <SecHead label="Similar personalities" eyebrow="in your section" />
            {/* PER-007 — "Around You" entry point (parity with web) → the Peer Activity flow.
                HIDDEN for now (product decision); flip SHOW_AROUND to re-enable. Handler + styles
                are kept in place so it's a one-line switch. */}
            {SHOW_AROUND ? (
              <Touchable
                accessibilityLabel="See who's around you"
                onPress={openAround}
                style={styles.aroundBtn}
              >
                <Text style={styles.aroundBtnText}>Around you</Text>
                <Icon.arrowRight size={14} color={TEAL.ink} />
              </Touchable>
            ) : null}
            <View style={{ gap: 9 }}>
              {peers.map((p, i) => (
                <View key={i} style={styles.peerRow}>
                  <Avatar initials={initialsOf(p.name)} size={38} color={p.tone.solid} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.peerName}>{p.name}</Text>
                    {p.type ? (
                      <Text style={[styles.peerType, { color: p.tone.ink }]}>{p.type}</Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.peerMatch, { color: p.tone.ink }]}>{p.match}%</Text>
                    <Text style={styles.peerMatchLabel}>MATCH</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Touchable
          accessibilityLabel="Download report PDF"
          onPress={onDownload}
          style={styles.dlBtn}
        >
          <Icon.arrowRight size={15} color="#fff" />
          <Text style={styles.dlBtnText}>Download PDF report</Text>
        </Touchable>

        {report.completedDate ? (
          <Text style={styles.lastTaken}>Completed {monthYear(report.completedDate)}</Text>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  generatingText: { fontSize: 12.5, color: T.muted, textAlign: 'center', fontFamily: FONTS.mono },
  emptyText: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  // hero
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    color: '#fff',
    letterSpacing: -0.3,
    marginTop: 12,
  },
  heroBlurb: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.95)',
    marginTop: 5,
    lineHeight: 19,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    height: 42,
    paddingHorizontal: 20,
    borderRadius: 9,
    marginTop: 15,
  },
  heroCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 14 },
  // progress
  progressCard: {
    flexDirection: 'column',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: T.ink },
  progTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  progSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2 },
  // "Your result" preview card (borderColor set inline from the result tone at 0x44 alpha).
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  resultIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  resultEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  resultType: { fontSize: 16, fontFamily: FONTS.sansBold, color: T.ink },
  resultLink: { fontSize: 12, fontFamily: FONTS.sansSemibold, marginTop: 1 },
  // measure
  measureCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
  },
  measureTop: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 5 },
  keyBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBoxText: { fontFamily: FONTS.monoBold, fontSize: 12 },
  measureName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  measureBlurb: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 18 },
  // history
  historyCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  historyDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  historyIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySem: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  historyWhen: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  historyType: { fontSize: 12, fontFamily: FONTS.sansSemibold, marginTop: 1 },
  scoreChips: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    maxWidth: 96,
  },
  scoreChip: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  // quiz
  qHead: { alignItems: 'center', marginBottom: 22 },
  qEyebrow: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  qText: {
    fontSize: 24,
    fontFamily: FONTS.serif,
    color: T.ink,
    lineHeight: 31,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  scaleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  scaleDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleLabel: { fontSize: 14.5, color: T.ink },
  quizNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 9,
  },
  navBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold },
  savedText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  // report
  finalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  finalPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
  },
  archEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.6,
  },
  archName: {
    fontSize: 27,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  archDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: 'rgba(255,255,255,0.95)',
    marginTop: 6,
    lineHeight: 20,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  cardEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  // Strengths / Areas-to-grow header: icon + a BOLD, ink-coloured label so it stands out from the
  // muted body text (the plain cardEyebrow was blending in).
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12 },
  insightHeadText: {
    fontSize: 11.5,
    fontFamily: FONTS.monoBold,
    color: T.ink,
    letterSpacing: 0.5,
  },
  detailCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
  },
  detailTop: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 6 },
  detailName: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  detailBand: { fontSize: 10, fontFamily: FONTS.monoBold },
  detailText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  // PER-011 — highlighted "insight" panel (parity with web's emphasised box). Background is the
  // trait's soft tone; text is ink so it reads as the emphasised takeaway.
  insightBox: { marginTop: 10, borderRadius: 9, paddingVertical: 10, paddingHorizontal: 12 },
  insightBoxText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  facetRow: { flexDirection: 'row', gap: 6, marginTop: 9, flexWrap: 'wrap' },
  facet: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  // markdown
  mdHeading: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  mdText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  mdBold: { fontFamily: FONTS.sansBold, color: T.ink },
  mdListRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  mdBullet: { fontFamily: FONTS.sans, fontSize: 12.5, color: TEAL.solid, lineHeight: 19 },
  // study blocks
  studyTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  studyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: TEAL.solid,
    marginTop: 7, // align the dot with the first text line
  },
  // timeline
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  // Left column: "Sem N" text with the current-semester "NOW" chip stacked beneath it.
  timelineLabel: { width: 54, gap: 3, alignItems: 'flex-start' },
  timelineSem: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  nowPill: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 999, alignSelf: 'flex-start' },
  nowPillText: { fontSize: 8.5, fontFamily: FONTS.monoBold, letterSpacing: 0.3 },
  timelineBars: { flex: 1, flexDirection: 'row', gap: 4 },
  timelineCell: {
    flex: 1,
    height: 30,
    borderRadius: 5,
    backgroundColor: T.surfaceAlt,
    overflow: 'hidden',
  },
  timelineAxis: { flexDirection: 'row', gap: 4, marginTop: 8, paddingLeft: 65 },
  axisLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
  },
  // peers
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  // "Around you" entry point (PER-007) — subtle tinted pill above the peer list.
  aroundBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: TEAL.soft,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 9,
    marginBottom: 10,
  },
  aroundBtnText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: TEAL.ink },
  peerName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  peerType: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  peerMatch: { fontSize: 15, fontFamily: FONTS.monoBold },
  peerMatchLabel: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  // download
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TEAL.solid,
    height: 48,
    borderRadius: 12,
  },
  dlBtnText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
  lastTaken: { fontSize: 11.5, color: T.mutedSoft, textAlign: 'center', fontFamily: FONTS.mono },
});
