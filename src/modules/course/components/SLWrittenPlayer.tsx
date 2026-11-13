// Self-learning WRITTEN-ANSWER player — subjective blocks (handoff §11.3). Per question: a
// rich-text answer saved as `{text: "<html>"}` (800 ms debounce, the web's format so faculty /
// AI grading and the web review render it), and file uploads (photo, gallery, PDF) through the
// presigned multipart flow. Limits come from `question.submission`; the server enforces them and
// also rejects duplicates (`duplicate_file`) and other students' files (`plagiarism`). Uploaded
// pages must be the student's own handwriting — typed PDFs and screenshots are marked 0.
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { EdgeInsets } from 'react-native-safe-area-context';

import {
  RichTextEditor,
  Touchable,
  type RichTextEditorHandle,
  type RichTextEditorTokens,
} from '@core/components';
import { showAlert } from '@core/utils';

import { Icon } from '../Icons';
import { useSLAttempt } from '../hooks/useSLAttempt';
import type { SLFileView, SLQuestion } from '../selflearn/types';
import { selfLearnApi, slErrorMessage } from '../services/selfLearnApi';
import { slUpload } from '../services/slUpload';
import { FONTS, ORANGE, ST, T, type Tone } from '../theme';
import { SLAttemptFrame, SLSubmitSheet } from './SLAttemptFrame';
import { mBody, mk, SLButton, SLGhost, SLSheet } from './SLAtoms';
import { SLRich } from './SLRich';

const RTE_TOKENS: RichTextEditorTokens = {
  colors: {
    surface: T.surface,
    surfaceAlt: T.surfaceAlt,
    ink: T.ink,
    ink2: T.ink,
    muted: T.muted,
    mutedSoft: T.mutedSoft,
    line: T.line,
    chip: T.chip,
    primary: ORANGE.solid,
    primarySoft: ORANGE.soft,
    primaryBorder: `${ORANGE.solid}61`,
  },
  boxRadius: 12,
  fontSizePx: 14,
};
const RTE_HIDDEN = ['sheet:video', 'codeView'];
const TEXT_DEBOUNCE_MS = 800;
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

interface Local {
  key: string;
  name: string;
  status: 'uploading' | 'failed';
  error?: string;
  /** Paused until the connection is back. */
  waiting?: boolean;
}

const extOf = (name: string): string => (name.split('.').pop() ?? '').toLowerCase();
const isEmptyHtml = (h: string | undefined): boolean =>
  !h ||
  (!/<img/i.test(h) &&
    !h
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, '')
      .trim());

export const SLWrittenPlayer = ({
  blockId,
  graded,
  tone,
  insets,
  kicker,
  title,
  onSubmitted,
  onClose,
  onSkipped,
}: {
  blockId: number;
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  onSubmitted: (attemptId: number) => void;
  onClose: () => void;
  /** Catch-up practice with no questions (`no_questions`): it counts as done — go on. */
  onSkipped?: () => void;
}): JSX.Element => {
  const A = useSLAttempt(blockId, onSubmitted);
  const questions = useMemo<SLQuestion[]>(() => A.payload?.questions ?? [], [A.payload]);
  const [i, setI] = useState(0);
  const q = questions[i];
  const [filesOf, setFilesOf] = useState<Record<number, SLFileView[]>>({});
  const [local, setLocal] = useState<Record<number, Local[]>>({});
  const [picker, setPicker] = useState(false);
  const [sheet, setSheet] = useState(false);
  const rteRef = useRef<RichTextEditorHandle>(null);
  /** Both are needed: the caret lives in the editor's WebView, which Keyboard.dismiss can't reach
   *  (ISS_049, ISS_054). */
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    rteRef.current?.blur();
  };

  /** The editor's image tool — one picture per tap, as many as the student wants (ISS_050). */
  const pickEditorImage = async (): Promise<string | null> => {
    const r = await A.ignoreAway(() =>
      ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }),
    );
    return r.canceled ? null : (r.assets[0]?.uri ?? null);
  };

  const filesFor = (qq: SLQuestion): SLFileView[] =>
    filesOf[qq.id] ??
    (A.payload?.answers.find((a) => a.pl_question_id === qq.id)?.files ?? []).filter(
      (f) => f.kind === 'upload' || f.kind === 'sheet',
    );
  const rules = q?.submission ?? {};
  const allowText = rules.allow_text !== false;
  const allowFiles = rules.allow_files !== false;
  const types = (rules.file_types?.length ? rules.file_types : ['pdf', 'jpg', 'jpeg', 'png']).map(
    (t) => t.toLowerCase(),
  );
  const maxFiles = rules.max_files ?? 3;
  const maxMb = rules.max_mb ?? 10;
  const files = q ? filesFor(q) : [];
  const pending = q ? (local[q.id] ?? []) : [];
  const used = files.length + pending.filter((l) => l.status === 'uploading').length;
  const left = Math.max(0, maxFiles - used);

  const answeredQ = (qq: SLQuestion): boolean =>
    !isEmptyHtml(A.answers[qq.id]?.response?.text) || filesFor(qq).length > 0;
  const failedCount = Object.values(local)
    .flat()
    .filter((l) => l.status === 'failed').length;

  const upload = async (uri: string, name: string, size?: number): Promise<void> => {
    const ref = A.getRef();
    if (!ref || !q) return;
    const ext = extOf(name);
    if (!types.includes(ext)) {
      A.setError(`Allowed file types: ${types.join(', ')}`);
      return;
    }
    if (size && size > maxMb * 1024 * 1024) {
      A.setError(`File is larger than ${maxMb} MB`);
      return;
    }
    if (files.some((f) => f.name === name && (!size || f.size_bytes === size))) {
      A.setError('This file is already attached');
      return;
    }
    const key = `${Date.now()}-${name}`;
    const qid = q.id;
    setLocal((m) => ({ ...m, [qid]: [...(m[qid] ?? []), { key, name, status: 'uploading' }] }));
    try {
      const fv = await slUpload(ref, {
        plQuestionId: qid,
        kind: 'upload',
        uri,
        name,
        mime: MIME[ext] ?? 'application/octet-stream',
        ...(size ? { sizeBytes: size } : {}),
        onWaiting: (waiting) =>
          setLocal((m) => ({
            ...m,
            [qid]: (m[qid] ?? []).map((l) => (l.key === key ? { ...l, waiting } : l)),
          })),
      });
      setFilesOf((m) => ({ ...m, [qid]: [...(m[qid] ?? filesFor(q)), fv] }));
      setLocal((m) => ({ ...m, [qid]: (m[qid] ?? []).filter((l) => l.key !== key) }));
    } catch (e) {
      if (A.guard(e)) return;
      const msg = slErrorMessage(e, 'Upload failed. Check your connection and try again.');
      setLocal((m) => ({
        ...m,
        [qid]: (m[qid] ?? []).map((l) =>
          l.key === key ? { ...l, status: 'failed', error: msg } : l,
        ),
      }));
    }
  };

  const pick = async (from: 'camera' | 'library' | 'file'): Promise<void> => {
    setPicker(false);
    try {
      if (from === 'file') {
        // Pickers and permission prompts background the app on Android — not "leaving".
        const r = await A.ignoreAway(() =>
          DocumentPicker.getDocumentAsync({
            type: types.map((t) => MIME[t] ?? '*/*'),
            copyToCacheDirectory: true,
          }),
        );
        const a = r.canceled ? null : r.assets[0];
        if (a) await upload(a.uri, a.name, a.size ?? undefined);
        return;
      }
      if (from === 'camera') {
        const perm = await A.ignoreAway(() => ImagePicker.requestCameraPermissionsAsync());
        if (!perm.granted) {
          showAlert(
            'Allow camera access to photograph your answer.',
            undefined,
            'Camera permission needed',
          );
          return;
        }
      }
      const r = await A.ignoreAway(() =>
        from === 'camera'
          ? ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
          : ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }),
      );
      const a = r.canceled ? null : r.assets[0];
      if (a) {
        // A camera photo has no name of its own: "Q2_page_3.jpg", not random characters
        // (ISS_068). A gallery pick keeps its file name.
        const page = (q ? filesFor(q).length : 0) + 1;
        const name =
          from === 'library' && a.fileName && extOf(a.fileName)
            ? a.fileName
            : `Q${i + 1}_page_${page}.${extOf(a.fileName ?? '') || 'jpg'}`;
        await upload(a.uri, name, a.fileSize ?? undefined);
      }
    } catch (e) {
      A.setError(slErrorMessage(e, 'Couldn’t open the picker.'));
    }
  };

  const remove = async (f: SLFileView): Promise<void> => {
    if (!q) return;
    try {
      await selfLearnApi.uploadRemove(f.file_id);
      setFilesOf((m) => ({ ...m, [q.id]: filesFor(q).filter((x) => x.file_id !== f.file_id) }));
    } catch (e) {
      if (!A.guard(e)) A.setError(slErrorMessage(e));
    }
  };

  const body = q ? (
    <View style={{ flex: 1 }}>
      {questions.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsWrap}
          contentContainerStyle={styles.tabs}
        >
          {questions.map((qq, k) => (
            <Touchable
              key={qq.id}
              accessibilityLabel={`Question ${k + 1}`}
              onPress={() => {
                dismissKeyboard();
                A.showQuestion(qq.id);
                setI(k);
              }}
              style={[
                styles.tab,
                k === i ? { borderColor: tone.solid, backgroundColor: tone.soft } : null,
              ]}
            >
              <Text style={[styles.tabText, k === i ? { color: tone.ink } : null]}>
                Q{k + 1}
                {answeredQ(qq) ? ' ✓' : ''}
              </Text>
            </Touchable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Pressable accessible={false} onPress={dismissKeyboard} style={{ gap: 12 }}>
          <Text style={mk(T.mutedSoft)}>
            Question {i + 1} of {questions.length} · {q.marks} mark{q.marks === 1 ? '' : 's'}
          </Text>
          <SLRich html={q.text} style={styles.q} background={T.bg} />
        </Pressable>
        {allowText ? (
          <RichTextEditor
            key={q.id}
            ref={rteRef}
            onRequestImage={pickEditorImage}
            value={A.answers[q.id]?.response?.text ?? ''}
            onChange={(html) => A.setResponse(q.id, { text: html }, TEXT_DEBOUNCE_MS)}
            placeholder="Write your answer — use the toolbar for headings, lists, code and equations."
            tokens={RTE_TOKENS}
            hiddenTools={RTE_HIDDEN}
            height={300}
            onFocus={() => A.showQuestion(q.id)}
          />
        ) : null}
        {allowFiles ? (
          <Pressable accessible={false} onPress={dismissKeyboard} style={styles.files}>
            <Text style={mk(T.muted)}>
              Your handwritten pages · {files.length}/{maxFiles}
            </Text>
            <Text style={mBody(11.5)}>
              Upload photos or a scan of your own handwriting ({types.join(', ')}, up to {maxMb} MB
              each). Typed pages and screenshots aren’t marked.
            </Text>
            {files.map((f) => (
              <View key={f.file_id} style={styles.fileRow}>
                <Icon.docs size={15} color={T.muted} />
                <Text style={styles.fileName} numberOfLines={1}>
                  {f.name}
                </Text>
                <Touchable
                  accessibilityLabel={`Remove ${f.name}`}
                  onPress={() => void remove(f)}
                  style={styles.fileX}
                >
                  <Icon.x size={13} color={T.muted} />
                </Touchable>
              </View>
            ))}
            {pending.map((l) => (
              <View key={l.key} style={styles.fileRow}>
                {l.status === 'uploading' ? (
                  <ActivityIndicator size="small" color={tone.solid} />
                ) : (
                  <Icon.info size={15} color={ST.danger} />
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {l.name}
                  </Text>
                  {l.error ? (
                    <Text style={[mBody(11), { color: ST.danger }]}>{l.error}</Text>
                  ) : l.waiting ? (
                    <Text style={mBody(11)}>Offline · uploads when you reconnect</Text>
                  ) : null}
                </View>
                {l.status === 'failed' ? (
                  <Touchable
                    accessibilityLabel="Dismiss"
                    onPress={() =>
                      setLocal((m) => ({
                        ...m,
                        [q.id]: (m[q.id] ?? []).filter((x) => x.key !== l.key),
                      }))
                    }
                    style={styles.fileX}
                  >
                    <Icon.x size={13} color={T.muted} />
                  </Touchable>
                ) : null}
              </View>
            ))}
            {left > 0 ? (
              <SLGhost
                label={`Add a file (${left} left)`}
                h={38}
                fs={12.5}
                leading={Icon.plus}
                onPress={() => {
                  dismissKeyboard();
                  setPicker(true);
                }}
              />
            ) : (
              <Text style={mBody(11.5)}>File limit reached. Remove one to add another.</Text>
            )}
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  ) : (
    <View style={{ padding: 16 }}>
      <Text style={mBody()}>No questions in this set.</Text>
    </View>
  );

  const nAnswered = questions.filter(answeredQ).length;
  const foot = (
    <>
      <SLGhost
        label="Previous"
        fs={14}
        leading={Icon.chevronLeft}
        leadingSize={15}
        disabled={i === 0}
        onPress={() => {
          dismissKeyboard();
          setI(Math.max(0, i - 1));
        }}
      />
      {i < questions.length - 1 ? (
        <SLButton
          label="Next"
          color={tone.solid}
          arrow
          onPress={() => {
            dismissKeyboard();
            setI(i + 1);
          }}
          style={{ flex: 1 }}
        />
      ) : (
        <SLButton
          label={`Submit · ${nAnswered}/${questions.length}`}
          color={tone.solid}
          disabled={Object.values(local)
            .flat()
            .some((l) => l.status === 'uploading')}
          onPress={() => setSheet(true)}
          style={{ flex: 1 }}
        />
      )}
    </>
  );

  return (
    <SLAttemptFrame
      A={A}
      onSkipped={onSkipped}
      tone={tone}
      insets={insets}
      kicker={kicker}
      title={title}
      graded={graded}
      onClose={onClose}
      body={body}
      foot={foot}
      sheets={
        <>
          {picker ? (
            <SLSheet
              title="Add your answer pages"
              bottomInset={insets.bottom}
              onClose={() => setPicker(false)}
            >
              <View style={{ gap: 8, paddingTop: 10 }}>
                <SLGhost
                  label="Take a photo"
                  leading={Icon.video}
                  onPress={() => void pick('camera')}
                />
                <SLGhost
                  label="Choose from photos"
                  leading={Icon.docs}
                  onPress={() => void pick('library')}
                />
                <SLGhost
                  label="Choose a file (PDF)"
                  leading={Icon.docs}
                  onPress={() => void pick('file')}
                />
              </View>
            </SLSheet>
          ) : null}
          {sheet ? (
            <SLSubmitSheet
              title="Submit your answers?"
              sub="You can’t change your answers after submitting."
              insets={insets}
              tone={tone}
              onCancel={() => setSheet(false)}
              onSubmit={() => {
                setSheet(false);
                void A.submit();
              }}
            >
              <Text style={mBody()}>
                Answered {nAnswered} of {questions.length}.
                {failedCount
                  ? ` ${failedCount} upload${failedCount === 1 ? '' : 's'} failed and won’t be included.`
                  : ''}
              </Text>
            </SLSubmitSheet>
          ) : null}
        </>
      }
    />
  );
};

const styles = StyleSheet.create({
  tabsWrap: {
    flexGrow: 0,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tabs: { gap: 6, paddingHorizontal: 14, paddingVertical: 8 },
  tab: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  tabText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  body: { padding: 14, gap: 12 },
  q: { fontSize: 15, lineHeight: 22, fontFamily: FONTS.sansSemibold, color: T.ink },
  files: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 },
  fileName: { flex: 1, minWidth: 0, fontSize: 12.5, fontFamily: FONTS.sans, color: T.ink },
  fileX: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
