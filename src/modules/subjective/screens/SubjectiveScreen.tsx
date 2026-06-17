// Subjective assessment — full student flow (1:1 with the prototype):
// instructions → mode → test (per-question / bulk) → receipt → results → detail.
// Whole-test timer (auto-submit at 0). Phase-1 proctoring via useProctoring
// (full screen, tab-switch/focus-loss warn+blur, network banner). No API — fake data.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { buildExam, DEFAULT_CONFIG, stripTags } from '../data/exam';
import { useProctoring } from '../hooks/useProctoring';
import { promptAttach, type PickedFile } from '../pickers';
import { Icon } from '../Icons';
import { FONTS, HERO_GRADIENT, LAV, PRIMARY, ST, T, TEAL, scoreColor, sevColor } from '../theme';
import type { AnswerMode, IntegrityEvent, SubjectiveScreenName } from '../types';

const CFG = DEFAULT_CONFIG;
const fmt = (s: number): string =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const hexPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

const HeroBg = ({ width, height }: { width: number; height: number }): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="sj-hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="0.55" stopColor={HERO_GRADIENT[1]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#sj-hero)" />
      <Polygon points={hexPoints(width - 148, -28, 180, 180)} fill="rgba(255,255,255,0.09)" />
    </Svg>
  );
};

export const SubjectiveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const exam = useMemo(() => buildExam(CFG.count), []);
  const detailed = CFG.feedback === 'detailed';

  const [screen, setScreen] = useState<SubjectiveScreenName>('instructions');
  const [agreed, setAgreed] = useState(false);
  const [mode, setMode] = useState<AnswerMode>('perq');
  const [qi, setQi] = useState(0);
  const [answered, setAnswered] = useState<boolean[]>(() => exam.questions.map(() => true));
  const [attachments, setAttachments] = useState<(PickedFile | null)[]>(() =>
    exam.questions.map(() => null),
  );
  const [bulkAttachments, setBulkAttachments] = useState<PickedFile[]>([]);
  const [secs, setSecs] = useState(exam.durationMin * 60);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [detailQ, setDetailQ] = useState(0);
  const [ansOpen, setAnsOpen] = useState(false);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const startEpoch = useRef(Date.now());

  const proctor = useProctoring(screen === 'test', startEpoch.current);

  // Whole-test countdown; auto-submit at 0.
  useEffect(() => {
    if (screen !== 'test') return;
    if (secs <= 0) {
      goReceipt();
      return;
    }
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, secs]);

  const backHome = (): void => navigation.goBack();
  const startTest = (m: AnswerMode): void => {
    setMode(m);
    setQi(0);
    setSecs(exam.durationMin * 60);
    startEpoch.current = Date.now();
    setScreen('test');
  };
  const goReceipt = (): void => {
    setSubmitOpen(false);
    setPaletteOpen(false);
    setScreen('receipt');
  };

  const ansCount = answered.filter(Boolean).length;
  const fileCount = attachments.filter(Boolean).length;

  // ── shared bits ──
  const networkBanner =
    screen === 'test' && (!proctor.online || proctor.justReconnected) ? (
      <View
        style={[
          styles.netBanner,
          { backgroundColor: proctor.online ? ST.successSoft : ST.dangerSoft },
        ]}
      >
        {proctor.online ? (
          <Icon.wifi size={14} color={ST.success} />
        ) : (
          <Icon.wifiOff size={14} color={ST.danger} />
        )}
        <Text style={[styles.netText, { color: proctor.online ? ST.successInk : ST.danger }]}>
          {proctor.online
            ? 'Back online'
            : 'No internet connection — your answers are saved locally'}
        </Text>
      </View>
    ) : null;

  const blurOverlay = proctor.blurred ? (
    <View style={styles.blur}>
      <View style={styles.blurCard}>
        <View style={styles.blurIcon}>
          <Icon.shield size={26} color={ST.warning} />
        </View>
        <Text style={styles.blurTitle}>Return to your test</Text>
        <Text style={styles.blurBody}>
          Leaving the test is monitored and logged. Close any other app or end any ongoing call,
          then resume to continue.
        </Text>
        <Touchable accessibilityLabel="Resume test" onPress={proctor.resume} style={styles.blurBtn}>
          <Text style={styles.blurBtnText}>Resume test</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  const examTop = (sub: string, withPalette: boolean): JSX.Element => {
    const low = secs <= 120;
    // Purple bar = time remaining (decreases as the whole-test timer runs down).
    const progress = Math.max(0, Math.round((secs / (exam.durationMin * 60)) * 100));
    return (
      <View style={[styles.examTop, { paddingTop: insets.top + 10 }]}>
        <View style={styles.etRow1}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.etTitle} numberOfLines={1}>
              {exam.title}
            </Text>
            <Text style={styles.etSub} numberOfLines={1}>
              {sub}
            </Text>
          </View>
          <View style={[styles.timer, low ? { backgroundColor: ST.dangerSoft } : null]}>
            <Icon.clock size={13} color={low ? ST.danger : T.muted} />
            <Text style={[styles.timerText, { color: low ? ST.danger : T.ink }]}>{fmt(secs)}</Text>
          </View>
        </View>
        <View style={styles.etRow2}>
          <Text style={styles.etQn}>
            {withPalette ? `Q ${qi + 1} / ${exam.qCount}` : 'Single-file submission'}
          </Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${progress}%` }]} />
          </View>
          {withPalette ? (
            <Touchable
              accessibilityLabel="Question palette"
              onPress={() => setPaletteOpen(true)}
              style={styles.paletteBtn}
            >
              <Icon.grid size={15} color={T.muted} />
            </Touchable>
          ) : null}
        </View>
      </View>
    );
  };

  // ════════ INSTRUCTIONS ════════
  if (screen === 'instructions') {
    const stats = [
      { I: Icon.docs, l: 'Questions', v: String(exam.qCount) },
      { I: Icon.clock, l: 'Duration', v: `${exam.durationMin} min` },
      { I: Icon.target, l: 'Total marks', v: String(exam.totalMarks) },
      { I: Icon.zap, l: 'Type', v: 'Subjective' },
    ];
    return (
      <View style={styles.root}>
        <ScrollView>
          <View
            style={[styles.gradHead, { paddingTop: insets.top + 14 }]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setHeroSize((pp) =>
                pp.w === width && pp.h === height ? pp : { w: width, h: height },
              );
            }}
          >
            <HeroBg width={heroSize.w} height={heroSize.h} />
            <View style={styles.headRow}>
              <Touchable accessibilityLabel="Back" onPress={backHome} style={styles.gradBack}>
                <Icon.back size={18} color="#fff" />
              </Touchable>
              <View>
                <Text style={styles.eyebrow}>Subjective Test</Text>
                <Text style={styles.eyebrowSub}>
                  {exam.course} · {exam.code}
                </Text>
              </View>
            </View>
            <Text style={styles.gradEyebrow}>ASSESSMENT</Text>
            <Text style={styles.gradTitle}>{exam.title}</Text>
          </View>
          <View style={styles.pad}>
            <View style={styles.statGrid}>
              {stats.map((st) => (
                <View key={st.l} style={styles.stat}>
                  <View style={styles.row1}>
                    <st.I size={14} color={PRIMARY.solid} />
                    <Text style={styles.statL}>{st.l.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.statV}>{st.v}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.card, { marginTop: 12 }]}>
              <Text style={styles.cardEyebrow}>UPLOAD REQUIREMENTS</Text>
              <View style={styles.pillRow}>
                {exam.upload.formats.map((f) => (
                  <View key={f} style={styles.pillOrange}>
                    <Text style={styles.pillOrangeText}>{f}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.cardNote}>
                Up to {exam.upload.maxFiles} files · max {exam.upload.maxSizeMB} MB each
              </Text>
            </View>
            <View style={[styles.card, { marginTop: 12 }]}>
              <Text style={styles.cardEyebrow}>SECTIONS</Text>
              {exam.sections.map((sec, i) => (
                <View
                  key={sec.n}
                  style={[styles.secRow, i < exam.sections.length - 1 ? styles.secRowBorder : null]}
                >
                  <View style={styles.num}>
                    <Text style={styles.numText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.secT}>{sec.n}</Text>
                  <Text style={styles.secR}>{sec.range}</Text>
                </View>
              ))}
            </View>
            <View style={styles.insHead}>
              <Text style={styles.insH2}>Instructions</Text>
              <Text style={styles.insEb}>· read before you start</Text>
            </View>
            {exam.instructions.map((t, i) => (
              <View key={i} style={styles.insCard}>
                <View style={styles.numSm}>
                  <Text style={styles.numSmText}>{i + 1}</Text>
                </View>
                <Text style={styles.insTx}>{t}</Text>
              </View>
            ))}
            <View style={styles.warnBanner}>
              <Icon.shield size={18} color={ST.warning} />
              <Text style={styles.warnTx}>
                This is a monitored, full-screen exam. Tab switches, focus loss and network drops
                are logged. Repeated violations flag your attempt for review.
              </Text>
            </View>
            <Touchable
              accessibilityLabel="Agree"
              onPress={() => setAgreed((v) => !v)}
              style={styles.agree}
            >
              <View
                style={[
                  styles.checkbox,
                  agreed ? { backgroundColor: PRIMARY.solid, borderWidth: 0 } : null,
                ]}
              >
                {agreed ? <Icon.check size={13} color="#fff" strokeWidth={2.4} /> : null}
              </View>
              <Text style={styles.agreeTx}>
                I&apos;ve read the instructions and agree to take this exam in full-screen,
                monitored mode.
              </Text>
            </Touchable>
          </View>
        </ScrollView>
        <View style={[styles.stickyCta, { paddingBottom: insets.bottom + 13 }]}>
          <Touchable
            accessibilityLabel="Start assessment"
            disabled={!agreed}
            onPress={() => agreed && setScreen('mode')}
            style={[styles.startBtn, { opacity: agreed ? 1 : 0.55 }]}
          >
            <Icon.play size={15} color="#fff" />
            <Text style={styles.startText}>Start assessment</Text>
          </Touchable>
        </View>
      </View>
    );
  }

  // ════════ MODE PICKER ════════
  if (screen === 'mode') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => setScreen('instructions')}
            style={styles.headBack}
          >
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle}>How do you want to answer?</Text>
            <Text style={styles.headSub}>{exam.title}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <Touchable
            accessibilityLabel="Upload one combined file"
            onPress={() => startTest('bulk')}
            style={styles.modeCard}
          >
            <View style={[styles.modeIcon, { backgroundColor: PRIMARY.soft }]}>
              <Icon.upload size={20} color={PRIMARY.solid} />
            </View>
            <Text style={styles.modeTitle}>Upload one combined file</Text>
            <Text style={styles.modeDesc}>
              See all {exam.qCount} questions on one page and submit a single answer file (or up to{' '}
              {exam.upload.maxFiles}) covering the whole paper at the end.
            </Text>
            <View style={styles.row1}>
              <Text style={[styles.chooseText, { color: PRIMARY.ink }]}>Choose this</Text>
              <Icon.arrowR size={13} color={PRIMARY.solid} />
            </View>
          </Touchable>
          <Touchable
            accessibilityLabel="Answer question by question"
            onPress={() => startTest('perq')}
            style={styles.modeCard}
          >
            <View style={[styles.modeIcon, { backgroundColor: TEAL.soft }]}>
              <Icon.edit size={20} color={TEAL.solid} />
            </View>
            <Text style={styles.modeTitle}>Answer question by question</Text>
            <Text style={styles.modeDesc}>
              Work through one question at a time, typing your answer and/or attaching a photo of
              your handwritten working for each.
            </Text>
            <View style={styles.row1}>
              <Text style={[styles.chooseText, { color: TEAL.ink }]}>Choose this</Text>
              <Icon.arrowR size={13} color={TEAL.solid} />
            </View>
          </Touchable>
          <View
            style={[
              styles.warnBanner,
              { backgroundColor: ST.successSoft, borderColor: '#1A946233' },
            ]}
          >
            <Icon.photo size={16} color={ST.successInk} />
            <Text style={[styles.warnTx, { color: ST.successInk }]}>
              Upload directly from this phone&apos;s camera or files. Scanning to another device
              isn&apos;t needed here.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ════════ TEST ════════
  if (screen === 'test') {
    const q = exam.questions[qi];
    const last = qi === exam.qCount - 1;
    return (
      <View style={styles.root}>
        {mode === 'perq' && q ? (
          <>
            {examTop(`Question ${qi + 1} of ${exam.qCount} · per-question`, true)}
            {networkBanner}
            <KeyboardAwareScrollView
              contentContainerStyle={styles.pad}
              bottomOffset={24}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.qmeta}>
                <View style={styles.num}>
                  <Text style={styles.numText}>{qi + 1}</Text>
                </View>
                <Text style={styles.label}>{q.topic.toUpperCase()}</Text>
                <Text style={styles.marks}>{q.marks} marks</Text>
              </View>
              <Text style={styles.qText}>{stripTags(q.q)}</Text>
              <Text style={[styles.label, { marginBottom: 8 }]}>YOUR ANSWER</Text>
              <TextInput
                value={answered[qi] ? q.answer : ''}
                onChangeText={(v) =>
                  setAnswered((a) => a.map((x, i) => (i === qi ? v.trim().length > 0 : x)))
                }
                multiline
                placeholder="Type your answer here…"
                placeholderTextColor={T.mutedSoft}
                style={styles.textarea}
              />
              <Text style={[styles.label, { marginTop: 15, marginBottom: 8 }]}>
                ATTACH HANDWRITTEN SCAN <Text style={styles.optional}>· optional</Text>
              </Text>
              {attachments[qi] ? (
                <View style={styles.fileChip}>
                  <Icon.file size={16} color={ST.successInk} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.fileName} numberOfLines={1}>
                      {attachments[qi]?.name}
                    </Text>
                    <Text style={styles.fileMeta}>{attachments[qi]?.sizeMB} MB · uploaded</Text>
                  </View>
                  <Touchable
                    accessibilityLabel="Remove file"
                    onPress={() => setAttachments((f) => f.map((x, i) => (i === qi ? null : x)))}
                  >
                    <Icon.x size={14} color={ST.successInk} />
                  </Touchable>
                </View>
              ) : (
                <Touchable
                  accessibilityLabel="Attach a scan"
                  onPress={() =>
                    promptAttach(
                      (file) => setAttachments((f) => f.map((x, i) => (i === qi ? file : x))),
                      proctor.runTrusted,
                    )
                  }
                  style={styles.dropzone}
                >
                  <Icon.camera size={22} color={T.mutedSoft} />
                  <Text style={styles.dzText}>Take a photo or browse files</Text>
                  <Text style={styles.dzSub}>PDF, PNG, JPG · max {exam.upload.maxSizeMB} MB</Text>
                </Touchable>
              )}
            </KeyboardAwareScrollView>
            <View style={[styles.examFoot, { paddingBottom: insets.bottom + 11 }]}>
              <Touchable
                accessibilityLabel="Submit"
                onPress={() => setSubmitOpen(true)}
                style={styles.footGhostSm}
              >
                <Text style={styles.footGhostText}>Submit</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Previous"
                disabled={qi === 0}
                onPress={() => setQi((i) => Math.max(0, i - 1))}
                style={[styles.footArrow, { opacity: qi === 0 ? 0.4 : 1 }]}
              >
                <Icon.chevL size={16} color={T.ink} />
              </Touchable>
              {last ? (
                <Touchable
                  accessibilityLabel="Review and submit"
                  onPress={() => setSubmitOpen(true)}
                  style={styles.footPrimary}
                >
                  <Text style={styles.footPrimaryText}>Review &amp; submit</Text>
                  <Icon.check size={14} color="#fff" />
                </Touchable>
              ) : (
                <Touchable
                  accessibilityLabel="Save and next"
                  onPress={() => setQi((i) => Math.min(exam.qCount - 1, i + 1))}
                  style={styles.footPrimary}
                >
                  <Text style={styles.footPrimaryText}>Save &amp; next</Text>
                  <Icon.chevR size={15} color="#fff" />
                </Touchable>
              )}
            </View>
          </>
        ) : (
          <>
            {examTop('Single-file submission', false)}
            {networkBanner}
            <ScrollView contentContainerStyle={styles.pad}>
              <Text style={[styles.label, { marginBottom: 11 }]}>
                ALL QUESTIONS · {exam.totalMarks} MARKS
              </Text>
              <View style={{ gap: 10 }}>
                {exam.questions.map((qq, i) => (
                  <View key={i} style={[styles.card, { padding: 13 }]}>
                    <View style={styles.qmetaSm}>
                      <View style={styles.numSm}>
                        <Text style={styles.numSmText}>{i + 1}</Text>
                      </View>
                      <Text style={styles.label}>{qq.topic.toUpperCase()}</Text>
                      <Text style={styles.marks}>{qq.marks} marks</Text>
                    </View>
                    <Text style={styles.qCardText}>{stripTags(qq.q)}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.uploadBox}>
                <Text style={styles.uploadTitle}>Upload your answer file</Text>
                <Text style={styles.uploadDesc}>
                  Combine all answers into one document (handwritten scans are fine). Up to{' '}
                  {exam.upload.maxFiles} files · max {exam.upload.maxSizeMB} MB each.
                </Text>
                {bulkAttachments.map((file, i) => (
                  <View key={`${file.uri}-${i}`} style={styles.fileChip}>
                    <Icon.file size={16} color={ST.successInk} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.fileName} numberOfLines={1}>
                        {file.name}
                      </Text>
                      <Text style={styles.fileMeta}>{file.sizeMB} MB · uploaded</Text>
                    </View>
                    <Touchable
                      accessibilityLabel="Remove file"
                      onPress={() => setBulkAttachments((b) => b.filter((_, k) => k !== i))}
                    >
                      <Icon.x size={14} color={ST.successInk} />
                    </Touchable>
                  </View>
                ))}
                {bulkAttachments.length < exam.upload.maxFiles ? (
                  <Touchable
                    accessibilityLabel="Add a file"
                    onPress={() =>
                      promptAttach(
                        (file) => setBulkAttachments((b) => [...b, file]),
                        proctor.runTrusted,
                      )
                    }
                    style={styles.dropzone}
                  >
                    <Icon.camera size={22} color={T.mutedSoft} />
                    <Text style={styles.dzText}>Take a photo or browse files</Text>
                    <Text style={styles.dzSub}>
                      {exam.upload.formats.join(', ')} · max {exam.upload.maxSizeMB} MB
                    </Text>
                  </Touchable>
                ) : (
                  <Text style={styles.maxNote}>Maximum {exam.upload.maxFiles} files reached</Text>
                )}
              </View>
            </ScrollView>
            <View style={[styles.examFoot, { paddingBottom: insets.bottom + 11 }]}>
              <Touchable
                accessibilityLabel="Submit assignment"
                onPress={() => setSubmitOpen(true)}
                style={[styles.footPrimary, { flex: 1 }]}
              >
                <Icon.check size={15} color="#fff" />
                <Text style={styles.footPrimaryText}>Submit assignment</Text>
              </Touchable>
            </View>
          </>
        )}

        {/* Palette sheet */}
        {paletteOpen ? (
          <View style={styles.overlay}>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setPaletteOpen(false)}
              style={StyleSheet.absoluteFill}
            >
              <View />
            </Touchable>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
              <View style={styles.grab} />
              <Text style={styles.sheetTitle}>Question palette</Text>
              <Text style={styles.sheetSub}>Tap any question to jump to it.</Text>
              <View style={styles.palGrid}>
                {exam.questions.map((_, i) => {
                  const done = answered[i];
                  const cur = i === qi;
                  return (
                    <Touchable
                      key={i}
                      accessibilityLabel={`Question ${i + 1}`}
                      onPress={() => {
                        setQi(i);
                        setPaletteOpen(false);
                      }}
                      style={[
                        styles.palCell,
                        cur
                          ? {
                              borderColor: PRIMARY.solid,
                              borderWidth: 2,
                              backgroundColor: PRIMARY.soft,
                            }
                          : done
                            ? { backgroundColor: PRIMARY.solid, borderColor: PRIMARY.solid }
                            : null,
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: FONTS.monoBold,
                          fontSize: 13,
                          color: cur ? PRIMARY.ink : done ? '#fff' : T.muted,
                        }}
                      >
                        {i + 1}
                      </Text>
                    </Touchable>
                  );
                })}
              </View>
              <Touchable
                accessibilityLabel="Submit test"
                onPress={() => {
                  setPaletteOpen(false);
                  setSubmitOpen(true);
                }}
                style={[styles.sheetPrimary, { marginTop: 15 }]}
              >
                <Icon.check size={14} color="#fff" />
                <Text style={styles.sheetPrimaryText}>Submit test</Text>
              </Touchable>
            </View>
          </View>
        ) : null}

        {/* Submit sheet */}
        {submitOpen ? (
          <View style={styles.overlay}>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSubmitOpen(false)}
              style={StyleSheet.absoluteFill}
            >
              <View />
            </Touchable>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
              <View style={styles.grab} />
              <Text style={styles.sheetTitle}>Submit your answers?</Text>
              <Text style={styles.sheetSub}>
                Once submitted you can&apos;t upload or edit further.
              </Text>
              <View style={styles.summaryCard}>
                {mode === 'bulk' ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryL}>Files attached</Text>
                    <Text style={styles.summaryV}>
                      {bulkAttachments.length} of {exam.upload.maxFiles}
                    </Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryL}>Questions answered</Text>
                      <Text style={styles.summaryV}>
                        {ansCount} of {exam.qCount}
                      </Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryL}>Photos attached</Text>
                      <Text style={styles.summaryV}>{fileCount} files</Text>
                    </View>
                  </>
                )}
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryL}>Time remaining</Text>
                  <Text style={styles.summaryV}>{fmt(secs)}</Text>
                </View>
              </View>
              <View style={styles.row9}>
                <Touchable
                  accessibilityLabel="Keep working"
                  onPress={() => setSubmitOpen(false)}
                  style={[styles.sheetGhost, { flex: 1 }]}
                >
                  <Text style={styles.sheetGhostText}>Keep working</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Submit now"
                  onPress={goReceipt}
                  style={[styles.sheetPrimary, { flex: 1 }]}
                >
                  <Text style={styles.sheetPrimaryText}>Submit now</Text>
                </Touchable>
              </View>
            </View>
          </View>
        ) : null}

        {blurOverlay}
      </View>
    );
  }

  // ════════ RECEIPT ════════
  if (screen === 'receipt') {
    const summary =
      mode === 'bulk'
        ? `${bulkAttachments.length} file${bulkAttachments.length !== 1 ? 's' : ''} uploaded · combined submission`
        : `${ansCount} of ${exam.qCount} answered · ${fileCount} photos attached`;
    const log: IntegrityEvent[] = proctor.events.slice(-4);
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Touchable accessibilityLabel="Back" onPress={backHome} style={styles.headBack}>
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle}>Submission received</Text>
            <Text style={styles.headSub}>
              {exam.title} · {exam.code}
            </Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 15 }}>
          <View
            style={[styles.card, styles.row, { borderColor: '#1A946266', padding: 17, gap: 14 }]}
          >
            <View style={styles.successIcon}>
              <Icon.check size={25} color={ST.success} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.receiptTitle}>Answers submitted</Text>
              <Text style={styles.receiptSub}>{summary}</Text>
            </View>
          </View>
          <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
            <View style={styles.logHead}>
              <Icon.shield size={15} color={T.muted} />
              <Text style={styles.label}>PROCTORING LOG</Text>
              <Text style={styles.logCount}>{proctor.events.length} events</Text>
            </View>
            {log.length === 0 ? (
              <Text style={styles.logEmpty}>No integrity events were recorded.</Text>
            ) : (
              log.map((e, i) => (
                <View key={i} style={styles.integRow}>
                  <View style={[styles.sevDot, { backgroundColor: sevColor(e.sev) }]} />
                  <Text style={styles.integMsg}>{e.msg}</Text>
                  <Text style={styles.integAt}>{e.at}</Text>
                </View>
              ))
            )}
          </View>
          <Text style={styles.centerNote}>
            Results will be released by your faculty. You&apos;ll get a notification when grades are
            published.
          </Text>
          <Touchable
            accessibilityLabel="Back to dashboard"
            onPress={backHome}
            style={styles.lgGhost}
          >
            <Text style={styles.lgGhostText}>Back to dashboard</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Preview graded results"
            onPress={() => setScreen('results')}
            style={[styles.lgPrimary, { backgroundColor: TEAL.solid }]}
          >
            <Text style={styles.lgPrimaryText}>Preview graded results (demo)</Text>
            <Icon.arrowR size={15} color="#fff" />
          </Touchable>
        </ScrollView>
      </View>
    );
  }

  // ════════ RESULTS ════════
  if (screen === 'results') {
    const g = exam.graded;
    const pct = Math.round((exam.scored / exam.totalMarks) * 100);
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Touchable accessibilityLabel="Back" onPress={backHome} style={styles.headBack}>
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle} numberOfLines={1}>
              {exam.title}
            </Text>
            <Text style={styles.headSub}>
              Graded by {g.by} · {g.on}
            </Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
          <View style={styles.hero}>
            <ResultRing pct={pct} />
            <View>
              <Text style={styles.heroScore}>
                {exam.scored}
                <Text style={styles.heroScoreSmall}>/{exam.totalMarks}</Text>
              </Text>
              <Text style={styles.heroCourse}>{exam.course}</Text>
              <View style={styles.gradePill}>
                <Text style={styles.gradePillText}>Grade {g.grade}</Text>
              </View>
            </View>
          </View>
          <View style={styles.card}>
            <View style={styles.row}>
              <Icon.chat size={16} color={PRIMARY.solid} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={[styles.cardEyebrow, { marginBottom: 6 }]}>OVERALL FEEDBACK</Text>
                <Text style={styles.feedbackText}>{g.overall}</Text>
              </View>
            </View>
          </View>
          <View>
            <View style={styles.byqHead}>
              <Text style={styles.byqTitle}>By question</Text>
              <Text style={styles.byqHint}>tap a cell</Text>
            </View>
            <View style={styles.qGrid}>
              {exam.questions.map((q, i) => {
                const p = Math.round((q.score / q.marks) * 100);
                const col = scoreColor(p);
                return (
                  <Touchable
                    key={i}
                    accessibilityLabel={`Question ${i + 1}`}
                    onPress={() => {
                      setDetailQ(i);
                      setAnsOpen(false);
                      setScreen('detail');
                    }}
                    style={[styles.qCell, { borderColor: `${col}55` }]}
                  >
                    <Text style={styles.qCellN}>{i + 1}</Text>
                    <Text style={[styles.qCellS, { color: col }]}>
                      {q.score}/{q.marks}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
          </View>
          {CFG.integ === 'on' ? (
            <TestIntegrity events={g.integrity.events} warnings={g.integrity.warnings} />
          ) : null}
          <Touchable
            accessibilityLabel="Back to dashboard"
            onPress={backHome}
            style={styles.lgPrimary}
          >
            <Text style={styles.lgPrimaryText}>Back to dashboard</Text>
          </Touchable>
        </ScrollView>
      </View>
    );
  }

  // ════════ DETAIL ════════
  if (screen === 'detail') {
    const q = exam.questions[detailQ];
    if (!q) return <View style={styles.root} />;
    const p = Math.round((q.score / q.marks) * 100);
    const col = scoreColor(p);
    const band = p >= 80 ? 'Excellent performance' : p >= 60 ? 'Room to improve' : 'Needs work';
    const bg = p >= 80 ? ST.successSoft : p >= 60 ? ST.warningSoft : ST.dangerSoft;
    const last = detailQ === exam.qCount - 1;
    const first = detailQ === 0;
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => setScreen('results')}
            style={styles.headBack}
          >
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle}>Question {detailQ + 1}</Text>
            <Text style={styles.headSub}>
              {q.topic} · {q.score} / {q.marks} marks
            </Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 13 }}>
          <View style={[styles.scoreBand, { backgroundColor: bg }]}>
            <View style={[styles.scoreBox, { backgroundColor: col }]}>
              <Text style={styles.scoreBoxText}>{q.score}</Text>
            </View>
            <View>
              <Text style={styles.scoreTitle}>
                Score: {q.score} of {q.marks}
              </Text>
              <Text style={styles.scoreBand2}>{band}</Text>
            </View>
          </View>
          <View style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
            <Touchable
              accessibilityLabel="Toggle your answer"
              onPress={() => setAnsOpen((v) => !v)}
              style={styles.ansToggle}
            >
              <Icon.edit size={14} color={T.muted} />
              <Text style={styles.label}>YOUR ANSWER</Text>
              {q.file ? (
                <View style={styles.fileTag}>
                  <Icon.file size={11} color={T.mutedSoft} />
                  <Text style={styles.fileTagText}>1 file</Text>
                </View>
              ) : null}
              <View style={{ marginLeft: 'auto' }}>
                <Icon.chevD size={15} color={T.mutedSoft} />
              </View>
            </Touchable>
            {ansOpen ? (
              <View style={styles.ansOpen}>
                <Text style={styles.ansText}>{q.answer}</Text>
                {q.file ? (
                  <View
                    style={[
                      styles.fileChip,
                      { backgroundColor: TEAL.soft, marginTop: 11, marginBottom: 0 },
                    ]}
                  >
                    <Icon.file size={16} color={TEAL.ink} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.fileName, { color: TEAL.ink }]} numberOfLines={1}>
                        {q.file}
                      </Text>
                      <Text style={[styles.fileMeta, { color: TEAL.ink }]}>{q.fsize} MB</Text>
                    </View>
                    <Icon.ext size={14} color={TEAL.ink} />
                  </View>
                ) : null}
              </View>
            ) : (
              <Text style={styles.ansClamp} numberOfLines={2}>
                {q.answer}
              </Text>
            )}
          </View>
          {detailed ? (
            <>
              <View style={[styles.panel, { backgroundColor: ST.successSoft }]}>
                <View style={styles.row1}>
                  <Icon.check size={13} color={ST.successInk} strokeWidth={2.2} />
                  <Text style={[styles.panelLabel, { color: ST.successInk }]}>STRENGTHS</Text>
                </View>
                {q.strengths.map((t, i) => (
                  <View key={i} style={styles.li}>
                    <View style={[styles.dot, { backgroundColor: ST.success }]} />
                    <Text style={[styles.liText, { color: ST.successInk }]}>{t}</Text>
                  </View>
                ))}
              </View>
              <View style={[styles.panel, { backgroundColor: PRIMARY.soft }]}>
                <View style={styles.row1}>
                  <Icon.upRight size={13} color={PRIMARY.solid} />
                  <Text style={[styles.panelLabel, { color: PRIMARY.ink }]}>
                    AREAS FOR IMPROVEMENT
                  </Text>
                </View>
                {q.improve.map((t, i) => (
                  <View key={i} style={styles.li}>
                    <View style={[styles.dot, { backgroundColor: PRIMARY.solid }]} />
                    <Text style={[styles.liText, { color: PRIMARY.ink }]}>{t}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
          <View style={[styles.panel, { backgroundColor: T.surfaceAlt }]}>
            <View style={styles.row1}>
              <Icon.chat size={13} color={T.muted} />
              <Text style={[styles.panelLabel, { color: T.muted }]}>FACULTY COMMENT</Text>
            </View>
            <Text style={styles.facComment}>{q.feedback}</Text>
          </View>
          {!detailed ? (
            <View
              style={[styles.warnBanner, { backgroundColor: T.surfaceAlt, borderColor: T.line }]}
            >
              <Icon.info size={15} color={T.mutedSoft} />
              <Text style={[styles.warnTx, { color: T.muted }]}>
                This question was graded with a faculty comment only. With detailed grading,
                strengths and areas for improvement also appear here.
              </Text>
            </View>
          ) : null}
          <View style={styles.row9}>
            <Touchable
              accessibilityLabel="Previous"
              disabled={first}
              onPress={() => {
                setDetailQ((i) => Math.max(0, i - 1));
                setAnsOpen(false);
              }}
              style={[styles.detailBtn, { opacity: first ? 0.4 : 1 }]}
            >
              <Icon.chevL size={15} color={T.ink} />
              <Text style={styles.detailBtnText}>Previous</Text>
            </Touchable>
            {last ? (
              <Touchable
                accessibilityLabel="All scores"
                onPress={() => setScreen('results')}
                style={[styles.detailBtn, styles.detailBtnPrimary]}
              >
                <Icon.grid size={14} color="#fff" />
                <Text style={[styles.detailBtnText, { color: '#fff' }]}>All scores</Text>
              </Touchable>
            ) : (
              <Touchable
                accessibilityLabel="Next"
                onPress={() => {
                  setDetailQ((i) => Math.min(exam.qCount - 1, i + 1));
                  setAnsOpen(false);
                }}
                style={[styles.detailBtn, styles.detailBtnPrimary]}
              >
                <Text style={[styles.detailBtnText, { color: '#fff' }]}>Next</Text>
                <Icon.chevR size={15} color="#fff" />
              </Touchable>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return <View style={styles.root} />;
};

// ── small svg ring for the results hero ──
const ResultRing = ({ pct }: { pct: number }): JSX.Element => {
  const size = 64;
  const r = 22;
  const stroke = 5;
  const circ = 2 * Math.PI * r;
  const off = circ - (Math.min(100, pct) / 100) * circ;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={stroke}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#fff"
            strokeWidth={stroke}
            strokeDasharray={`${circ}`}
            strokeDashoffset={off}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' }}>{pct}%</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  row9: { flexDirection: 'row', gap: 9 },
  pad: { padding: 16 },
  // instructions gradient head
  gradHead: { overflow: 'hidden', paddingHorizontal: 18, paddingBottom: 22 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  gradBack: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontFamily: FONTS.sansBold, fontSize: 15, color: '#fff' },
  eyebrowSub: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  gradEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 1,
    marginTop: 15,
  },
  gradTitle: { fontFamily: FONTS.serif, fontSize: 25, color: '#fff', marginTop: 4, lineHeight: 28 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  stat: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 13,
  },
  statL: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.5 },
  statV: { fontFamily: FONTS.monoBold, fontSize: 19, color: T.ink, marginTop: 7 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
  cardEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  cardNote: { fontSize: 12, color: T.muted, marginTop: 9 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pillOrange: {
    backgroundColor: PRIMARY.soft,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pillOrangeText: { fontFamily: FONTS.sansSemibold, fontSize: 11, color: PRIMARY.ink },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  secRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  num: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontFamily: FONTS.monoBold, fontSize: 12.5, color: PRIMARY.ink },
  numSm: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numSmText: { fontFamily: FONTS.monoBold, fontSize: 11, color: PRIMARY.ink },
  secT: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  secR: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  insHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 20,
    marginBottom: 11,
    marginHorizontal: 2,
  },
  insH2: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  insEb: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  insCard: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'flex-start',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 12,
    marginBottom: 9,
  },
  insTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  warnBanner: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: '#C2810C1A',
    borderWidth: 1,
    borderColor: '#C2810C52',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
  },
  warnTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  agree: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 6,
    marginTop: 13,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  agreeTx: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 19 },
  stickyCta: {
    paddingHorizontal: 16,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 13,
    backgroundColor: LAV,
  },
  startText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
  // generic head
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink, lineHeight: 25 },
  headSub: { fontSize: 11, color: T.muted, marginTop: 2 },
  // mode
  modeCard: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 16,
    padding: 17,
  },
  modeIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modeTitle: { fontFamily: FONTS.sansBold, fontSize: 15.5, color: T.ink },
  modeDesc: { fontSize: 12.5, color: T.muted, marginTop: 6, lineHeight: 19 },
  chooseText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, marginTop: 12 },
  // exam top
  examTop: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  etRow1: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9 },
  etTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  etSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 14 },
  etRow2: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  etQn: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  barTrack: {
    flex: 1,
    height: 5,
    backgroundColor: T.surfaceAlt,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: PRIMARY.solid },
  paletteBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  netBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  netText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 12 },
  // perq
  qmeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  qmetaSm: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  label: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.4 },
  optional: { fontFamily: FONTS.sansMedium, color: T.mutedSoft },
  marks: { marginLeft: 'auto', fontFamily: FONTS.monoBold, fontSize: 11.5, color: PRIMARY.ink },
  qText: { fontSize: 14.5, color: T.ink, lineHeight: 22, marginBottom: 16 },
  qCardText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  textarea: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.surface,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: ST.successSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  fileName: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: ST.successInk },
  fileMeta: { fontSize: 11, color: ST.success },
  dropzone: {
    borderWidth: 1.5,
    borderColor: T.line,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  dzText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.muted },
  dzSub: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  examFoot: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footGhostSm: {
    height: 34,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
  },
  footGhostText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },
  footArrow: {
    width: 46,
    height: 46,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
  },
  footPrimary: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  footPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  // bulk
  uploadBox: {
    marginTop: 16,
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: '#7E4A8E47',
    borderRadius: 16,
    padding: 16,
  },
  uploadTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, marginBottom: 4 },
  uploadDesc: { fontSize: 12, color: T.muted, marginBottom: 12, lineHeight: 18 },
  maxNote: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    paddingVertical: 6,
  },
  // sheets
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 30,
    backgroundColor: 'rgba(18,16,14,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  grab: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  sheetSub: { fontSize: 12.5, color: T.muted, marginTop: 5, marginBottom: 13 },
  palGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  palCell: {
    width: '14.5%',
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPrimary: {
    flexDirection: 'row',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  sheetPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  sheetGhost: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  sheetGhostText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  summaryCard: { backgroundColor: T.surfaceAlt, borderRadius: 12, padding: 12, marginVertical: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  summaryL: { fontSize: 13, color: T.muted },
  summaryV: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  // blur
  blur: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    backgroundColor: 'rgba(20,18,16,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  blurCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: T.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
  },
  blurIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  blurTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, marginBottom: 6 },
  blurBody: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  blurBtn: {
    height: 46,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY.solid,
    borderRadius: 12,
  },
  blurBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: '#fff' },
  // receipt
  successIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  receiptSub: { fontSize: 12.5, color: T.muted, marginTop: 3 },
  logHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  logCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  logEmpty: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 18 },
  integRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  sevDot: { width: 7, height: 7, borderRadius: 4 },
  integMsg: { flex: 1, fontSize: 12, color: T.muted },
  integAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  centerNote: {
    fontSize: 12,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 8,
  },
  lgGhost: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    backgroundColor: T.surface,
  },
  lgGhostText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: T.ink },
  lgPrimary: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY.solid,
    borderRadius: 13,
  },
  lgPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
  // results
  hero: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: PRIMARY.solid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroScore: { fontFamily: FONTS.monoBold, fontSize: 26, color: '#fff' },
  heroScoreSmall: { fontFamily: FONTS.sansMedium, fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  heroCourse: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3 },
  gradePill: {
    alignSelf: 'flex-start',
    marginTop: 7,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  gradePillText: { fontFamily: FONTS.sansSemibold, fontSize: 11, color: '#fff' },
  feedbackText: { fontSize: 13, color: T.muted, lineHeight: 20 },
  byqHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  byqTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  byqHint: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  qGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qCell: {
    width: '18%',
    flexGrow: 1,
    height: 50,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  qCellN: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  qCellS: { fontFamily: FONTS.monoBold, fontSize: 9 },
  // detail
  scoreBand: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 12 },
  scoreBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBoxText: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  scoreTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  scoreBand2: { fontSize: 12, color: T.muted, marginTop: 1 },
  ansToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 13 },
  fileTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 6,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  fileTagText: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  ansOpen: { paddingHorizontal: 15, paddingBottom: 13 },
  ansText: {
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingTop: 11,
  },
  ansClamp: {
    paddingHorizontal: 15,
    paddingBottom: 13,
    fontSize: 13,
    color: T.muted,
    lineHeight: 21,
  },
  panel: { borderRadius: 11, padding: 12 },
  panelLabel: { fontFamily: FONTS.monoBold, fontSize: 10.5, letterSpacing: 0.4 },
  li: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  liText: { flex: 1, fontSize: 13, lineHeight: 20 },
  facComment: { fontSize: 13, color: T.ink, lineHeight: 20, marginTop: 6 },
  detailBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  detailBtnPrimary: { backgroundColor: PRIMARY.solid, borderColor: PRIMARY.solid },
  detailBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});

const TestIntegrity = ({
  events,
  warnings,
}: {
  events: IntegrityEvent[];
  warnings: number;
}): JSX.Element => {
  const flagged = events.some((e) => e.sev === 'danger');
  const col = flagged ? ST.danger : warnings > 0 ? ST.warning : ST.success;
  const bg = flagged ? ST.dangerSoft : warnings > 0 ? ST.warningSoft : ST.successSoft;
  return (
    <View>
      <Text style={ti.title}>
        Test integrity <Text style={ti.titleSub}>· whole test</Text>
      </Text>
      <View style={[ti.card, { borderColor: flagged ? '#D83A2A66' : T.line }]}>
        <View style={[ti.banner, { backgroundColor: bg }]}>
          <View style={ti.bannerIcon}>
            <Icon.shield size={19} color={col} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[ti.bannerTitle, { color: col }]}>
              {flagged
                ? 'Integrity flags reviewed'
                : warnings > 0
                  ? `${warnings} warnings logged`
                  : 'No integrity issues'}
            </Text>
            <Text style={ti.bannerSub}>Reviewed by faculty before marks were released</Text>
          </View>
        </View>
        <View style={{ paddingVertical: 8 }}>
          <Text style={ti.logLabel}>PROCTORING LOG · TIMESTAMPED</Text>
          {events.map((e, i) => (
            <View key={i} style={ti.row}>
              <View style={[ti.dot, { backgroundColor: sevColor(e.sev) }]} />
              <Text style={ti.msg}>{e.msg}</Text>
              <Text style={[ti.sev, { color: sevColor(e.sev) }]}>{e.sev.toUpperCase()}</Text>
              <Text style={ti.at}>{e.at}</Text>
            </View>
          ))}
        </View>
        <View style={ti.footer}>
          <Icon.info size={13} color={T.mutedSoft} />
          <Text style={ti.footerText}>
            These flags were reviewed before your marks were released, so no further action is
            needed.
          </Text>
        </View>
      </View>
    </View>
  );
};

const ti = StyleSheet.create({
  title: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, marginBottom: 11 },
  titleSub: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  card: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  bannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontFamily: FONTS.sansBold, fontSize: 13 },
  bannerSub: { fontSize: 11, color: T.muted, marginTop: 1 },
  logLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.muted,
    letterSpacing: 0.4,
    paddingHorizontal: 15,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  msg: { flex: 1, fontSize: 12, color: T.ink },
  sev: { fontFamily: FONTS.monoBold, fontSize: 9 },
  at: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: T.mutedSoft,
    minWidth: 50,
    textAlign: 'right',
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  footerText: { flex: 1, fontSize: 11, color: T.muted, lineHeight: 17 },
});
