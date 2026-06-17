// Question-answering screen — transcribed from the prototype's Work().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { EdgeInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import type { Action, AsgState } from '../state';
import { FONTS, P, ST, T } from '../theme';
import type { Assignment } from '../types';
import { Icon, RichText } from './atoms';

export const WorkView = ({
  A,
  s,
  dispatch,
  insets,
}: {
  A: Assignment;
  s: AsgState;
  dispatch: (a: Action) => void;
  insets: EdgeInsets;
}): JSX.Element => {
  const q = A.questions[s.idx]!;
  const last = s.idx === A.qCount - 1;
  const fc = s.files[s.idx] ?? 0;
  const [focused, setFocused] = useState(false);

  const pickFile = async (): Promise<void> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (!res.canceled) dispatch({ type: 'addFile', idx: s.idx, max: A.upload.maxFiles });
    } catch {
      showToast('Could not open the file picker');
    }
  };

  return (
    <View style={styles.flex}>
      {/* Header */}
      <View style={[styles.head, { paddingTop: insets.top + 13 }]}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => dispatch({ type: 'view', view: 'instructions' })}
          style={styles.bb}
        >
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.h1}>
            Question {s.idx + 1} of {A.qCount}
          </Text>
        </View>
        <Touchable
          accessibilityLabel="All questions"
          onPress={() => dispatch({ type: 'palette', open: true })}
          style={styles.bb}
        >
          <Icon.grid size={16} color={T.muted} />
        </Touchable>
      </View>

      <KeyboardAwareScrollView
        style={styles.flex}
        contentContainerStyle={styles.pad}
        showsVerticalScrollIndicator={false}
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.qmeta}>
          <View style={styles.num}>
            <Text style={styles.numText}>{s.idx + 1}</Text>
          </View>
          <Text style={styles.label}>{q.topic}</Text>
          <Text style={styles.marks}>{q.marks} marks</Text>
        </View>

        <RichText text={q.q} style={styles.qText} />

        <Text style={[styles.label, { marginBottom: 8 }]}>YOUR ANSWER</Text>
        <TextInput
          value={s.answers[s.idx] ?? ''}
          onChangeText={(text) => dispatch({ type: 'answer', idx: s.idx, text })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Type your answer, or attach files below (or both)…"
          placeholderTextColor={T.mutedSoft}
          multiline
          textAlignVertical="top"
          style={[styles.textarea, focused ? styles.textareaFocus : null]}
        />

        <Text style={[styles.label, styles.attachLabel]}>
          ATTACH FILES FOR THIS QUESTION{' '}
          <Text style={styles.attachSub}>· up to {A.upload.maxFiles}</Text>
        </Text>

        {Array.from({ length: fc }).map((_, k) => (
          <View key={k} style={styles.fileChip}>
            <Icon.file size={16} color={ST.successInk} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.fileName} numberOfLines={1}>
                {k === 0 ? q.file : `a4_q${s.idx + 1}_extra_${k}.pdf`}
              </Text>
              <Text style={styles.fileSize}>{k === 0 ? q.fsize : (0.6 + k).toFixed(1)} MB</Text>
            </View>
            <Touchable
              accessibilityLabel="Remove file"
              onPress={() => dispatch({ type: 'removeFile', idx: s.idx })}
            >
              <Icon.x size={14} color={ST.successInk} />
            </Touchable>
          </View>
        ))}

        {fc < A.upload.maxFiles ? (
          <Touchable
            accessibilityLabel="Add a file"
            onPress={() => void pickFile()}
            style={[styles.dz, { marginTop: fc > 0 ? 2 : 0 }]}
          >
            <Icon.camera size={20} color={T.mutedSoft} />
            <Text style={styles.dzMain}>Take a photo or browse files</Text>
            <Text style={styles.dzSub}>
              {A.upload.formats.join(', ')} · max {A.upload.maxSizeMB} MB
            </Text>
          </Touchable>
        ) : (
          <Text style={styles.dzFull}>Maximum {A.upload.maxFiles} files reached</Text>
        )}
      </KeyboardAwareScrollView>

      {/* Footer nav */}
      <View style={[styles.foot, { paddingBottom: 11 + insets.bottom }]}>
        <Touchable
          accessibilityLabel="Previous question"
          onPress={() => dispatch({ type: 'setIdx', idx: s.idx - 1 })}
          style={[styles.navBack, { opacity: s.idx === 0 ? 0.4 : 1 }]}
        >
          <Icon.chevL size={16} color={T.ink} />
        </Touchable>
        {last ? (
          <Touchable
            accessibilityLabel="Finish"
            onPress={() => dispatch({ type: 'finish', open: true })}
            style={styles.navNext}
          >
            <Text style={styles.navNextText}>Finish</Text>
            <Icon.arrowR size={14} color="#fff" />
          </Touchable>
        ) : (
          <Touchable
            accessibilityLabel="Save and next"
            onPress={() => dispatch({ type: 'setIdx', idx: s.idx + 1 })}
            style={styles.navNext}
          >
            <Text style={styles.navNextText}>Save & next</Text>
            <Icon.chevR size={15} color="#fff" />
          </Touchable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  bb: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink, lineHeight: 21 },
  pad: { padding: 16, paddingBottom: 30 },
  qmeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  num: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: P.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontFamily: FONTS.monoBold, fontSize: 13, color: P.primaryInk },
  label: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  marks: { marginLeft: 'auto', fontSize: 11.5, fontFamily: FONTS.monoBold, color: P.primaryInk },
  qText: { fontSize: 14.5, color: T.ink, lineHeight: 22, marginBottom: 16 },
  textarea: {
    minHeight: 130,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.surface,
    lineHeight: 22,
  },
  textareaFocus: { borderColor: P.primary },
  attachLabel: { marginTop: 15, marginBottom: 8 },
  attachSub: { textTransform: 'none', fontFamily: FONTS.mono, color: T.mutedSoft },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: ST.successSoft,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 7,
  },
  fileName: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: '#085041' },
  fileSize: { fontSize: 11, color: ST.successInk },
  dz: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    gap: 5,
  },
  dzMain: { fontSize: 13, color: T.muted, fontFamily: FONTS.sansMedium },
  dzSub: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  dzFull: {
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    paddingVertical: 6,
    fontFamily: FONTS.mono,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 16,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  navBack: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navNext: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: P.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  navNextText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
