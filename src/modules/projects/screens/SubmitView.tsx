// Submit a step — written response + real file attachments + rubric preview.
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TouchableWithoutFeedback, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Eyebrow, FileRow, SubHeader } from '../components';
import { prFmtDate, prRelDue } from '../data/projects';
import { Icon } from '../Icons';
import { promptAttach } from '../pickers';
import { RichTextEditor, type RichTextEditorHandle } from '../RichTextEditor';
import { RichTextView } from '../RichTextView';
import { FONTS, inkOn, PT, ST, T } from '../theme';
import type { ProjFile, Project, Step } from '../types';

export const SubmitView = ({
  p,
  step,
  stepNo,
  stepTotal,
  onBack,
  onSubmit,
  readOnly = false,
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

  const late = prRelDue(step.dueISO).includes('ago');
  const lateDays = late
    ? Math.max(1, Math.abs(Math.round((new Date(step.dueISO).getTime() - Date.now()) / 864e5)))
    : 0;
  const penalty = late ? Math.min(100, lateDays * (p.timeline.penaltyPctPerDay || 0)) : 0;
  // Strip tags/entities to tell whether the rich response actually has content (an empty
  // editor still emits markup like `<p></p>`), so we don't enable submit on empty HTML.
  const responseEmpty =
    text
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, '')
      .trim().length === 0;
  const canSubmit = files.length > 0 || !responseEmpty;

  // Duplicate = same file NAME (case-insensitive). Name is the reliable signal for both
  // freshly-picked files AND files restored from a prior submission: their size strings
  // are formatted differently (backend "210.65 KB" vs the picker's rounded "211 KB"), so
  // a name+size check would miss a file that was already submitted. `files` is seeded
  // from the previous submission, so this also blocks re-attaching an already-submitted
  // file (unless the user first removes it from the list).
  const sameName = (a: string, b: string): boolean =>
    a.trim().toLowerCase() === b.trim().toLowerCase();

  const addFile = (): void => {
    if (files.length >= step.maxFiles) return;
    promptAttach(
      (f) => {
        // Reject a duplicate before it's added, with a clear notice — previously the
        // same file could be attached any number of times with no validation.
        if (files.some((x) => sameName(x.name, f.name))) {
          showToast(`“${f.name}” is already attached.`);
          return;
        }
        setFiles((arr) =>
          arr.length >= step.maxFiles || arr.some((x) => sameName(x.name, f.name))
            ? arr
            : [...arr, f],
        );
      },
      { formats: step.formats, maxMB: step.maxMB },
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
        onScrollBeginDrag={dismissKeyboard}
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
                    <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>View only. </Text>
                    The submission window for this checkpoint has closed — you can review what you
                    submitted, but it can no longer be edited or re-submitted.
                  </Text>
                </View>
              ) : late ? (
                <View style={styles.lateBox}>
                  <Icon.clock size={16} color={ST.danger} style={{ marginTop: 1 }} />
                  <Text style={styles.lateText}>
                    <Text style={{ fontFamily: FONTS.sansBold, color: ST.danger }}>
                      Past its due date.{' '}
                    </Text>
                    {p.timeline.bufferDays > 0
                      ? `You're in the ${p.timeline.bufferDays}-day buffer — submitting now applies a −${penalty}% late penalty.`
                      : 'The submission window has closed.'}
                  </Text>
                </View>
              ) : null}
            </View>
          </TouchableWithoutFeedback>

          {/* written response — editor OUTSIDE the dismiss layers so a tap focuses it */}
          <View>
            <View style={styles.labelRow}>
              <Eyebrow>Written response</Eyebrow>
              {readOnly ? null : <Text style={styles.optional}>optional</Text>}
            </View>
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
                    {files.length > 0 ? (
                      files.map((f, i) => <FileRow key={i} f={f} onView={(x) => onViewFile?.(x)} />)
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
                      <View key={i} style={styles.fileItem}>
                        <View style={styles.fileIcon}>
                          <Icon.docs size={14} color={PT.solid} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.fileName} numberOfLines={1}>
                            {f.name}
                          </Text>
                          {f.size ? <Text style={styles.fileSize}>{f.size}</Text> : null}
                        </View>
                        <Touchable
                          accessibilityLabel={`Remove ${f.name}`}
                          onPress={() => setFiles((arr) => arr.filter((_, k) => k !== i))}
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
          <Touchable
            accessibilityLabel="Close"
            onPress={onBack}
            style={[styles.cancelBtn, { flex: 1 }]}
          >
            <Text style={styles.cancelText}>Close</Text>
          </Touchable>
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
