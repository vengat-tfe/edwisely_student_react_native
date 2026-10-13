// Submit a step — written response + real file attachments + rubric preview.
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TouchableWithoutFeedback, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Eyebrow, FileRow, SubHeader } from '../components';
import { prFmtDate, prRelDue, prStepBufferDays } from '../data/projects';
import { Icon } from '../Icons';
import { promptAttach } from '../pickers';
import { RichTextEditor, type RichTextEditorHandle } from '../RichTextEditor';
import { RichTextView } from '../RichTextView';
import { FONTS, inkOn, PT, ST, T } from '../theme';
import type { ProjFile, Project, Step } from '../types';

/** True when the rich-text response carries no actual content (an empty editor still
 *  emits markup like `<p></p>`). Embedded media IS content: stripping every tag used to
 *  treat an image-only response as empty, so Submit never enabled (#35). */
const isEmptyHtml = (html: string): boolean =>
  !/<(img|video|iframe|svg|table)\b/i.test(html) &&
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, '')
    .trim().length === 0;

/** Collapse insignificant whitespace so re-serialised-but-identical markup compares equal. */
const normHtml = (html: string): string => html.replace(/\s+/g, ' ').trim();

/** Attachment fingerprint — name + uri, in order. The uri is what distinguishes a file
 *  restored from the previous submission (remote https URL) from the same file re-picked
 *  off the device (local file://), so replacing a file with an edited version of the same
 *  name still counts as a change. */
const fileSig = (fs: ProjFile[]): string =>
  fs.map((f) => `${f.name.trim().toLowerCase()}|${f.uri ?? ''}`).join('\u0000');

export const SubmitView = ({
  p,
  step,
  stepNo,
  stepTotal,
  onBack,
  onSubmit,
  readOnly = false,
  readOnlyReason = 'closed',
  onViewFeedback,
  onViewFile,
}: {
  p: Project;
  step: Step;
  stepNo: number;
  stepTotal: number;
  onBack: () => void;
  onSubmit: (out: { files: ProjFile[]; text: string; late: boolean }) => void;
  /** View-only mode: the checkpoint's submission window has closed, so the student can
   *  read what they submitted but can no longer edit or re-submit it. */
  readOnly?: boolean;
  /** Why it's view-only: the window/project CLOSED, or faculty already GRADED it — a graded
   *  checkpoint is final even while its window is still open. */
  readOnlyReason?: 'closed' | 'graded';
  /** Graded → offer a shortcut to the feedback. */
  onViewFeedback?: () => void;
  onViewFile?: (f: ProjFile) => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [files, setFiles] = useState<ProjFile[]>(step.sub?.files ?? []);
  // Written response is now rich text (HTML). `text` holds that HTML.
  const [text, setText] = useState(step.sub?.text ?? '');
  // The rich-text editor is a WebView (TenTap). A tap outside a WebView doesn't blur it
  // the way it blurs a native TextInput, so we hold a ref and blur it explicitly to
  // dismiss the keyboard on an outside tap (iOS + Android).
  const editorRef = useRef<RichTextEditorHandle>(null);
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    editorRef.current?.blur();
  };

  // Buffer days for THIS checkpoint — 0 unless it's the last one, so an earlier checkpoint
  // never advertises a late window it doesn't have.
  const stepBuffer = prStepBufferDays(p, p.steps, stepNo - 1);
  const late = prRelDue(step.dueISO).includes('ago');
  const lateDays = late
    ? Math.max(1, Math.abs(Math.round((new Date(step.dueISO).getTime() - Date.now()) / 864e5)))
    : 0;
  const penalty = late ? Math.min(100, lateDays * (p.timeline.penaltyPctPerDay || 0)) : 0;
  // Strip tags/entities to tell whether the rich response actually has content (an empty
  // editor still emits markup like `<p></p>`), so we don't enable submit on empty HTML.
  const responseEmpty = isEmptyHtml(text);

  // ── change tracking ──
  // What the student had when this screen opened. Captured once (a ref, not state) so a
  // background refetch of get_project_details can't reset the baseline mid-edit. The
  // screen unmounts on a successful submit, so it never goes stale.
  const initial = useRef({ text: step.sub?.text ?? '', files: step.sub?.files ?? [] });
  // Two empty editors are equal even when their markup differs — TenTap re-emits an empty
  // document as `<p></p>`, which would otherwise read as an edit the moment it loads.
  const textChanged =
    isEmptyHtml(text) && isEmptyHtml(initial.current.text)
      ? false
      : normHtml(text) !== normHtml(initial.current.text);
  const filesChanged = fileSig(files) !== fileSig(initial.current.files);
  const changed = textChanged || filesChanged;

  const hasContent = files.length > 0 || !responseEmpty;
  // More files than the checkpoint allows — possible when a prior submission predates a
  // tighter faculty limit (max_files). Block submit until the extras are removed.
  const overBy = Math.max(0, files.length - step.maxFiles);
  // A first submission only needs content. A RE-submission additionally needs an actual
  // change, so tapping Submit on an untouched submission can't re-upload the same payload.
  const canSubmit = hasContent && (!step.sub || changed) && overBy === 0;

  // Duplicate = same file NAME (case-insensitive). Name is the reliable signal for both
  // freshly-picked files AND files restored from a prior submission: their size strings
  // are formatted differently (backend "210.65 KB" vs the picker's rounded "211 KB"), so
  // a name+size check would miss a file that was already submitted. `files` is seeded
  // from the previous submission, so this also blocks re-attaching an already-submitted
  // file (unless the user first removes it from the list).
  const sameName = (a: string, b: string): boolean =>
    a.trim().toLowerCase() === b.trim().toLowerCase();

  const addFile = (): void => {
    const room = step.maxFiles - files.length;
    if (room <= 0) return;
    promptAttach(
      (picked) => {
        // Several files can arrive at once (#21). Skip any already attached — or picked
        // twice in this same batch — by name, with a clear notice, and fit the rest into
        // the free slots. (The picker is modal, so `files` can't change underneath us.)
        const next = [...files];
        const dupes: string[] = [];
        picked.forEach((f) => {
          if (next.some((x) => sameName(x.name, f.name))) dupes.push(f.name);
          else if (next.length < step.maxFiles) next.push(f);
        });
        setFiles(next);
        if (dupes.length === 1) showToast(`“${dupes[0]}” is already attached.`);
        else if (dupes.length > 1) showToast(`${dupes.length} files were already attached.`);
      },
      { formats: step.formats, maxMB: step.maxMB, maxCount: room },
    );
  };

  return (
    <View style={styles.screen}>
      {/* White fills the status-bar inset so the transparent (edge-to-edge) bar shows the
          header's own white, not a cream T.bg seam above it. */}
      <View style={{ paddingTop: insets.top, backgroundColor: T.surface }}>
        <SubHeader
          title={`Submit · ${step.title}`}
          sub={`Step ${stepNo} of ${stepTotal} · ${step.maxMarks} marks · due ${prFmtDate(step.dueISO)}`}
          stepNo={stepNo}
          stepTotal={stepTotal}
          onBack={onBack}
        />
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 22 }}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        // NO onScrollBeginDrag={dismissKeyboard} here: when the keyboard opens,
        // KeyboardAwareScrollView programmatically scrolls to reveal the editor, and that
        // reveal-scroll fired this handler — dismissing the keyboard the instant it opened.
        // Whether it fired depended on how far down the editor sat, which is exactly why
        // typing felt inconsistent (#018). Tapping any non-editor area still dismisses.
      >
        {/* The editor is a WebView, so it must sit OUTSIDE the dismiss layers — wrapping it
            would swallow the tap that focuses it (focus → immediate blur = the keyboard
            never opens). Every OTHER area (and a scroll drag) dismisses via editorRef.blur(). */}
        <View style={{ gap: 15 }}>
          <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
            <View style={{ gap: 15 }}>
              <View style={styles.card}>
                {step.description?.trim() ? (
                  <Text style={styles.cardBody}>{step.description}</Text>
                ) : (
                  <Text style={styles.cardHint}>
                    No description was added for this step. Write a short response and attach your
                    file
                    {step.maxFiles > 1 ? 's' : ''} below
                    {step.formats.length > 0
                      ? ` (${step.formats.map((f) => '.' + f).join(', ')})`
                      : ''}
                    , then submit.
                  </Text>
                )}
              </View>

              {readOnly ? (
                <View style={styles.viewOnlyBox}>
                  <Icon.shield size={16} color={T.muted} style={{ marginTop: 1 }} />
                  <Text style={styles.viewOnlyText}>
                    <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>
                      {readOnlyReason === 'graded' ? 'Graded. ' : 'View only. '}
                    </Text>
                    {readOnlyReason === 'graded'
                      ? 'Your faculty has graded this checkpoint — you can review what you submitted, but it can no longer be edited or re-submitted.'
                      : 'The submission window for this checkpoint has closed — you can review what you submitted, but it can no longer be edited or re-submitted.'}
                  </Text>
                </View>
              ) : late ? (
                <View style={styles.lateBox}>
                  <Icon.clock size={16} color={ST.danger} style={{ marginTop: 1 }} />
                  <Text style={styles.lateText}>
                    <Text style={{ fontFamily: FONTS.sansBold, color: ST.danger }}>
                      Past its due date.{' '}
                    </Text>
                    {stepBuffer > 0
                      ? `You're in the ${stepBuffer}-day buffer — submitting now applies a −${penalty}% late penalty.`
                      : 'The submission window has closed.'}
                  </Text>
                </View>
              ) : null}
            </View>
          </TouchableWithoutFeedback>

          {/* written response — editor OUTSIDE the dismiss layers so a tap focuses it */}
          <View>
            {/* The label row is NOT the editor, so tapping it should dismiss like any other
                non-editor area — previously it was a dead zone (tap did nothing) right above
                the field. Only the editor itself must stay unwrapped. */}
            <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
              <View style={styles.labelRow}>
                <Eyebrow>Written response</Eyebrow>
                {readOnly ? null : <Text style={styles.optional}>optional</Text>}
              </View>
            </TouchableWithoutFeedback>
            {readOnly ? (
              step.sub?.text ? (
                <View style={styles.responseCard}>
                  <RichTextView html={step.sub.text} />
                </View>
              ) : (
                <Text style={styles.emptyHint}>No written response was submitted.</Text>
              )
            ) : (
              <RichTextEditor ref={editorRef} initialHtml={step.sub?.text} onChange={setText} />
            )}
          </View>

          <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
            <View style={{ gap: 15 }}>
              {/* attachments — editable picker, or a read-only list of the submitted files */}
              <View>
                {readOnly ? (
                  <>
                    <Eyebrow style={{ marginBottom: 8 }}>Attached files</Eyebrow>
                    {/* What was actually SUBMITTED — not the local edit list, which can differ
                        if the screen turned view-only mid-edit (graded / closed meanwhile). */}
                    {(step.sub?.files ?? []).length > 0 ? (
                      (step.sub?.files ?? []).map((f, i) => (
                        <FileRow key={i} f={f} onView={(x) => onViewFile?.(x)} />
                      ))
                    ) : (
                      <Text style={styles.emptyHint}>No files were attached.</Text>
                    )}
                  </>
                ) : (
                  <>
                    <Eyebrow style={{ marginBottom: 8 }}>
                      Attachments · up to {step.maxFiles} file{step.maxFiles > 1 ? 's' : ''} ·{' '}
                      {step.maxMB} MB each
                    </Eyebrow>
                    <View style={styles.formatRow}>
                      {step.formats.map((f) => (
                        <View key={f} style={styles.formatChip}>
                          <Text style={styles.formatChipText}>.{f}</Text>
                        </View>
                      ))}
                    </View>
                    {files.map((f, i) => (
                      <View key={`${f.name}|${f.uri ?? i}`} style={styles.fileItem}>
                        {/* Tap the file to preview it — both just-picked and previously
                            submitted files (#34). */}
                        <Touchable
                          accessibilityLabel={`View ${f.name}`}
                          onPress={() => onViewFile?.(f)}
                          style={styles.fileMain}
                        >
                          <View style={styles.fileIcon}>
                            <Icon.docs size={14} color={PT.solid} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.fileName} numberOfLines={1}>
                              {f.name}
                            </Text>
                            {f.size ? <Text style={styles.fileSize}>{f.size}</Text> : null}
                          </View>
                          <Icon.eye size={14} color={PT.solid} />
                        </Touchable>
                        <Touchable
                          accessibilityLabel={`Remove ${f.name}`}
                          onPress={() => setFiles((arr) => arr.filter((_, k) => k !== i))}
                          style={styles.fileRemove}
                        >
                          <Icon.x size={14} color={T.mutedSoft} />
                        </Touchable>
                      </View>
                    ))}
                    {files.length < step.maxFiles ? (
                      <Touchable
                        accessibilityLabel="Attach a file"
                        onPress={addFile}
                        style={styles.attachBtn}
                      >
                        <Icon.plus size={16} color={PT.solid} />
                        <Text style={styles.attachText}>Attach a file</Text>
                      </Touchable>
                    ) : null}
                    {overBy > 0 ? (
                      <Text style={styles.overLimit}>
                        This checkpoint allows up to {step.maxFiles} file
                        {step.maxFiles === 1 ? '' : 's'} — remove {overBy} to submit.
                      </Text>
                    ) : null}
                  </>
                )}
              </View>

              {/* rubric preview */}
              {step.rubric.length > 0 ? (
                <View>
                  <Eyebrow style={{ marginBottom: 9 }}>How this is graded</Eyebrow>
                  <View style={styles.rubricCard}>
                    {step.rubric.map((r, i) => (
                      <View key={r.id} style={[styles.rubricRow, i ? styles.rubricDivider : null]}>
                        <Text style={styles.rubricCriterion}>{r.criterion}</Text>
                        <Text style={styles.rubricWeight}>{r.weight}%</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </KeyboardAwareScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {readOnly ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={onBack}
              style={[styles.cancelBtn, onViewFeedback ? null : { flex: 1 }]}
            >
              <Text style={styles.cancelText}>Close</Text>
            </Touchable>
            {onViewFeedback ? (
              <Touchable
                accessibilityLabel="View feedback"
                onPress={onViewFeedback}
                style={styles.submitBtn}
              >
                <Text style={[styles.submitText, { color: inkOn(PT.solid) }]}>View feedback</Text>
              </Touchable>
            ) : null}
          </>
        ) : (
          <>
            <Touchable accessibilityLabel="Cancel" onPress={onBack} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Submit step"
              disabled={!canSubmit}
              onPress={() => onSubmit({ files, text, late })}
              style={[styles.submitBtn, { opacity: canSubmit ? 1 : 0.5 }]}
            >
              <Icon.check size={16} color={inkOn(PT.solid)} />
              <Text style={[styles.submitText, { color: inkOn(PT.solid) }]}>
                {late ? `Submit late (−${penalty}%)` : 'Submit step'}
              </Text>
            </Touchable>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  cardBody: { fontSize: 13.5, color: T.ink, lineHeight: 22 },
  cardHint: { fontSize: 13, color: T.muted, lineHeight: 20 },
  lateBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: `${ST.danger}10`,
    borderWidth: 1,
    borderColor: `${ST.danger}44`,
    borderRadius: 12,
    padding: 13,
  },
  lateText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  viewOnlyBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
  },
  viewOnlyText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  responseCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 14,
  },
  emptyHint: { fontSize: 12.5, color: T.mutedSoft, fontStyle: 'italic' },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 8 },
  optional: { fontSize: 11, color: T.mutedSoft },
  formatRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap', marginBottom: 10 },
  formatChip: {
    backgroundColor: PT.soft,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  formatChipText: { fontSize: 11, fontFamily: FONTS.monoBold, color: PT.ink },
  fileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    marginBottom: 8,
  },
  fileMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  fileRemove: { padding: 4 },
  overLimit: { marginTop: 4, fontSize: 12, lineHeight: 18, color: ST.danger },
  fileIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: PT.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  fileSize: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    height: 58,
    borderWidth: 1.5,
    borderColor: T.line,
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
  },
  attachText: { color: T.muted, fontSize: 13, fontFamily: FONTS.sansSemibold },
  rubricCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  rubricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  rubricDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  rubricCriterion: { flex: 1, fontSize: 13, color: T.ink, fontFamily: FONTS.sansSemibold },
  rubricWeight: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  footer: {
    flexDirection: 'row',
    gap: 11,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  cancelBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: T.muted, fontSize: 14, fontFamily: FONTS.sansSemibold },
  submitBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: PT.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitText: { fontSize: 14.5, fontFamily: FONTS.sansSemibold },
});
