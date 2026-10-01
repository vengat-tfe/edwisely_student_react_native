// Task detail sheet — 1:1 with the prototype's TaskSheet().
import { useState } from 'react';
import { Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { pickTaskSubmission, type PickedFile } from '../pickers';
import type { MentorProfile, MentoringTask } from '../types';
import { FONTS, ST, T, fileMeta, taskTone, typeMeta } from '../theme';
import { Avatar, Chip, FileChip, Icon, Sheet, inputStyle } from './atoms';

export const TaskSheet = ({
  task,
  mentor,
  insets,
  onClose,
  onMarkDone,
  onAddUpdate,
  onSubmit,
}: {
  task: MentoringTask;
  mentor: MentorProfile;
  insets: EdgeInsets;
  onClose: () => void;
  onMarkDone: (id: string) => void;
  onAddUpdate: (id: string, text: string) => void;
  onSubmit: (id: string, file: PickedFile) => void;
}): JSX.Element => {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<PickedFile | null>(null);

  const tt = taskTone(task.status);
  const meta = typeMeta(task.type);
  const done = task.status === 'done';
  const isSubmit = task.action === 'submit';
  const inReview = task.status === 'submitted';
  const changes = task.status === 'changes';
  const myFiles = (task.attachments ?? []).filter((a) => a.by === 'you');
  const tone = changes ? { solid: ST.warning, soft: ST.warningSoft, ink: '#8A5A08' } : meta.tone;

  const locked = !!task.locked;
  // Nothing left for the student to do on a done / in-review / locked task —
  // only the mentor's review (or a deadline extension) moves it forward, and
  // the backend rejects submit / mark-done on a locked task anyway.
  const footer =
    done || inReview || locked ? (
      <Touchable
        accessibilityLabel="Close"
        onPress={onClose}
        style={[footerStyles.btn, footerStyles.ghost, { flex: 1 }]}
      >
        <Text style={footerStyles.ghostText}>Close</Text>
      </Touchable>
    ) : isSubmit ? (
      <>
        <Touchable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[footerStyles.btn, footerStyles.ghost, { flex: 1 }]}
        >
          <Text style={footerStyles.ghostText}>Close</Text>
        </Touchable>
        <Touchable
          accessibilityLabel={changes ? 'Resubmit' : 'Submit for review'}
          onPress={() => picked && onSubmit(task.id, picked)}
          disabled={!picked}
          style={[footerStyles.btn, footerStyles.primary, { flex: 1, opacity: picked ? 1 : 0.5 }]}
        >
          <Icon.upload size={14} color="#fff" />
          <Text style={footerStyles.primaryText}>{changes ? 'Resubmit' : 'Submit for review'}</Text>
        </Touchable>
      </>
    ) : (
      <>
        <Touchable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[footerStyles.btn, footerStyles.ghost, { flex: 1 }]}
        >
          <Text style={footerStyles.ghostText}>Close</Text>
        </Touchable>
        {/* Backend moves the task to 'submitted' (awaiting the mentor's review),
          not straight to done — label it as what it actually does. */}
        <Touchable
          accessibilityLabel={changes ? 'Resubmit' : 'Submit for review'}
          onPress={() => onMarkDone(task.id)}
          style={[footerStyles.btn, { flex: 1, backgroundColor: ST.success }]}
        >
          <Icon.check size={14} color="#fff" />
          <Text style={footerStyles.primaryText}>{changes ? 'Resubmit' : 'Submit for review'}</Text>
        </Touchable>
      </>
    );

  return (
    <Sheet
      title={task.title}
      sub={`${task.type}${task.group ? ' · Group task' : ''} · ${done ? 'Completed' : `Due ${task.due}`}`}
      onClose={onClose}
      tone={tone}
      insets={insets}
      footer={footer}
    >
      <View style={styles.chipsRow}>
        <Chip bg={tt.bg} color={tt.fg}>
          {tt.label}
        </Chip>
        <Chip bg={T.chip} color={T.muted}>
          From Dr. {mentor.last}
        </Chip>
      </View>

      {changes && task.feedback ? (
        <View style={styles.warningBox}>
          <View style={styles.warningLabelRow}>
            <Icon.refresh size={11} color={ST.warning} />
            <Text style={styles.warningLabel}>Changes requested</Text>
          </View>
          <Text style={styles.warningText}>{task.feedback}</Text>
        </View>
      ) : null}

      {locked && !done && !inReview ? (
        <View style={styles.lockBox}>
          <Icon.lock size={14} color={ST.danger} />
          <Text style={styles.lockText}>
            This task&apos;s deadline has passed — ask your mentor to extend it if you still need to
            submit.
          </Text>
        </View>
      ) : null}

      {inReview ? (
        <View style={styles.infoBox}>
          <Icon.clock size={14} color={ST.info} />
          <Text style={styles.infoText}>In review — your mentor will get back to you.</Text>
        </View>
      ) : null}

      {task.note ? <Text style={styles.note}>{task.note}</Text> : null}

      {task.resources && task.resources.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Shared by your mentor</Text>
          <View style={styles.fileWrap}>
            {task.resources.map((f) => {
              const fm = fileMeta(f.kind);
              return (
                <FileChip
                  key={f.id}
                  name={f.name}
                  iconName={fm.icon}
                  tone={fm.tone}
                  by="mentor"
                  onOpen={() =>
                    Linking.openURL(f.url).catch(() => showToast('Could not open the file'))
                  }
                />
              );
            })}
          </View>
        </View>
      ) : null}

      {isSubmit && !done ? (
        <View
          style={[
            styles.submitBox,
            { borderColor: changes ? `${ST.warning}66` : `${'#9A6AA8'}55` },
          ]}
        >
          <View style={styles.submitLabelRow}>
            <Icon.upload size={11} color={T.muted} />
            <Text style={styles.submitLabel}>Your submission</Text>
          </View>
          {myFiles.length > 0 ? (
            <View style={[styles.fileWrap, { marginBottom: 10 }]}>
              {myFiles.map((f) => {
                const fm = fileMeta(f.kind);
                return (
                  <FileChip
                    key={f.id}
                    name={f.name}
                    iconName={fm.icon}
                    tone={fm.tone}
                    by="you"
                    onOpen={() =>
                      Linking.openURL(f.url).catch(() => showToast('Could not open the file'))
                    }
                  />
                );
              })}
            </View>
          ) : null}
          {locked ? null : picked ? (
            <View style={styles.pickedRow}>
              <FileChip name={picked.name} iconName="fileText" tone={meta.tone} by="you" />
              <Touchable
                accessibilityLabel="Remove"
                onPress={() => setPicked(null)}
                style={styles.removeBtn}
              >
                <Icon.x size={15} color={T.mutedSoft} />
              </Touchable>
            </View>
          ) : (
            <Touchable
              accessibilityLabel={changes ? 'Choose a new file' : 'Choose a file to submit'}
              onPress={() => pickTaskSubmission(setPicked)}
              style={styles.chooseBtn}
            >
              <Icon.upload size={14} color={T.ink} />
              <Text style={styles.chooseBtnText}>
                {changes ? 'Choose a new file' : 'Choose a file to submit'}
              </Text>
            </Touchable>
          )}
          <Text style={styles.submitHint}>
            PDF or document · your mentor reviews it and may request changes.
          </Text>
        </View>
      ) : null}

      <Text style={styles.updatesLabel}>Updates ({task.thread.length})</Text>
      <View>
        {task.thread.map((e, i, arr) => {
          const mine = e.who === 'you';
          return (
            <View key={e.id} style={styles.threadRow}>
              <View style={styles.threadAvatarCol}>
                <Avatar
                  initials={mine ? 'AM' : mentor.avatar}
                  size={28}
                  from={mine ? '#9A6AA8' : '#7E4A8E'}
                  to={mine ? '#6B3E78' : '#5A3066'}
                />
                {i < arr.length - 1 ? <View style={styles.threadLine} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingBottom: 2 }}>
                <View style={styles.threadHeadRow}>
                  <Text style={styles.threadWho}>{mine ? 'You' : mentor.name}</Text>
                  <Text style={styles.threadWhen}>{e.when}</Text>
                </View>
                <Text style={styles.threadText}>{e.text}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {!done ? (
        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            numberOfLines={2}
            placeholder="Add an update for your mentor…"
            placeholderTextColor={T.mutedSoft}
            style={[inputStyle, { textAlignVertical: 'top', minHeight: 60 }]}
          />
          <View style={styles.composerRow}>
            <Touchable
              accessibilityLabel="Post update"
              onPress={() => {
                if (text.trim()) {
                  onAddUpdate(task.id, text.trim());
                  setText('');
                }
              }}
              disabled={!text.trim()}
              style={[footerStyles.btn, footerStyles.primary, { opacity: text.trim() ? 1 : 0.5 }]}
            >
              <Icon.plus size={13} color="#fff" />
              <Text style={footerStyles.primaryText}>Post update</Text>
            </Touchable>
          </View>
        </View>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
    marginBottom: 13,
  },
  warningBox: {
    backgroundColor: ST.warningSoft,
    borderWidth: 1,
    borderColor: `${ST.warning}44`,
    borderRadius: 11,
    padding: 11,
    marginBottom: 14,
  },
  warningLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 },
  warningLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: ST.warning,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  warningText: { fontSize: 12.5, color: T.ink, lineHeight: 18 },
  infoBox: {
    backgroundColor: ST.infoSoft,
    borderWidth: 1,
    borderColor: `${ST.info}33`,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoText: { fontSize: 12, color: T.ink },
  lockBox: {
    backgroundColor: ST.dangerSoft,
    borderWidth: 1,
    borderColor: `${ST.danger}33`,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lockText: { flex: 1, fontSize: 12, lineHeight: 17, color: ST.danger },
  note: {
    fontSize: 13,
    color: T.ink,
    lineHeight: 19,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 11,
    padding: 11,
    marginBottom: 16,
  },
  section: { marginBottom: 16 },
  sectionLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  fileWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  submitBox: {
    marginBottom: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 13,
    backgroundColor: T.surfaceAlt,
  },
  submitLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 9 },
  submitLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  pickedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  removeBtn: { padding: 4 },
  chooseBtn: {
    height: 38,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  chooseBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  submitHint: { fontSize: 10.5, color: T.mutedSoft, marginTop: 8 },
  updatesLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  threadRow: { flexDirection: 'row', gap: 11, paddingBottom: 14 },
  threadAvatarCol: { alignItems: 'center' },
  threadLine: { width: 2, flex: 1, backgroundColor: T.lineSoft, marginTop: 3 },
  threadHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  threadWho: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink },
  threadWhen: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  threadText: { fontSize: 12.5, color: T.muted, lineHeight: 18, marginTop: 2 },
  composer: { borderTopWidth: 1, borderTopColor: T.lineSoft, paddingTop: 13, marginTop: 2 },
  composerRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 9 },
});

const footerStyles = StyleSheet.create({
  btn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 15,
  },
  primary: { backgroundColor: '#7E4A8E' },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  ghostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
});
