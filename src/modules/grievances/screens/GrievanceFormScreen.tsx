// "Raise a grievance" — the prototype's `renderGform`, minus the "who should receive it first?"
// step: the backend assigns the first handler itself (POST /studentGrievance/grievances takes no
// routing field, and the web form has none either).
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import { FilePreview } from '../components/FilePreview';
import { ActionBar, AppHeader, B, Btn, Sheet, Toggle } from '../components/atoms';
import { GRIEVANCE_CATEGORIES, MENTOR_TERM, SLA, categoryOf } from '../data';
import { useGrievanceGate } from '../hooks/useGrievanceGate';
import { useGrievanceActions } from '../hooks/useGrievances';
import { Icon } from '../Icons';
import {
  FORMATS_LABEL,
  MAX_FILE_MB,
  MAX_FILES,
  pickGrievanceFiles,
  type PickedFile,
} from '../pickers';
import { C, FONTS, T } from '../theme';
import type { GrievanceCategoryKey, GrievancesStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GrievancesStackParamList, 'GrievanceForm'>;

// Minimums the form enforces (same as the web form and the backend: subject too short / details < 20).
const MIN_SUBJECT = 6;
const MIN_DETAILS = 20;

export const GrievanceFormScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { ready } = useGrievanceGate();
  const actions = useGrievanceActions();

  const [category, setCategory] = useState<GrievanceCategoryKey | null>(null);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [incident, setIncident] = useState('');
  const [location, setLocation] = useState('');
  const [desired, setDesired] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [urgent, setUrgent] = useState(false);
  const [agree, setAgree] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [preview, setPreview] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);

  const c = category ? categoryOf(category) : null;
  const subjectOk = subject.trim().length >= MIN_SUBJECT;
  const descriptionOk = description.trim().length >= MIN_DETAILS;
  const detailsOk = subjectOk && descriptionOk;
  const valid = category !== null && detailsOk && agree && !busy;
  // Says WHY Submit is unavailable — the first unmet requirement, with the exact minimum.
  const hint = !category
    ? 'Choose a category to continue'
    : !subjectOk
      ? `Subject needs at least ${MIN_SUBJECT} characters to submit`
      : !descriptionOk
        ? `Details need at least ${MIN_DETAILS} characters to submit`
        : !agree
          ? 'Turn on the declaration to submit'
          : `Will be sent to your ${MENTOR_TERM.toLowerCase()}`;

  const submit = async (): Promise<void> => {
    if (!valid || !category) return;
    setBusy(true);
    const id = await actions.submit({
      category,
      subject: subject.trim(),
      description: description.trim(),
      incident: incident.trim(),
      location: location.trim(),
      desired: desired.trim(),
      files,
      urgent,
    });
    setBusy(false);
    if (id) navigation.replace('GrievanceDetail', { id, submitted: true });
  };

  const header = (
    <AppHeader
      crumbs={['Help center', 'Grievances']}
      title="Raise a grievance"
      sub="Goes to your college — not to app support"
      onBack={() => navigation.goBack()}
    />
  );

  if (!ready) {
    return (
      <View style={styles.fill}>
        {header}
        <Loader fullscreen label="Loading…" labelStyle={{ fontFamily: FONTS.serif }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {header}
      <KeyboardAwareScrollView
        contentContainerStyle={{ paddingBottom: 92 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={24}
      >
        <View style={[styles.note, { backgroundColor: C.accentSoft, marginTop: 14 }]}>
          <Icon.building size={15} color={C.accentInk} />
          <Text style={styles.noteText}>
            Sent to <B>your college</B>. Acknowledged within <B>{SLA.ackDays} working days</B>;
            resolution target <B>{SLA.resolveDays} days</B>.
          </Text>
        </View>

        <Step n={1} done={!!c} title="What is it about?" />
        <Touchable
          accessibilityLabel="Category"
          onPress={() => setSheet(true)}
          pressedStyle={{ backgroundColor: T.line }}
          style={[styles.cfgRow, { borderTopWidth: 1 }, !c && { backgroundColor: C.warning05 }]}
        >
          <View style={styles.crIco}>
            {(() => {
              const I = Icon[c ? c.icon : 'scale'];
              return <I size={17} color={T.muted} />;
            })()}
          </View>
          <View style={styles.crMain}>
            <Text style={styles.crLabel}>
              Category<Text style={styles.crReq}> *</Text>
            </Text>
            <Text
              style={[styles.crVal, c ? styles.crValAccent : styles.crValPlaceholder]}
              numberOfLines={2}
            >
              {c ? c.label : 'Choose a category'}
            </Text>
          </View>
          {c ? null : (
            <View style={styles.needTag}>
              <Text style={styles.needTagText}>Required</Text>
            </View>
          )}
          <Icon.chevR size={16} color={T.mutedSoft} />
        </Touchable>

        {c?.key === 'ragging' ? (
          <View style={[styles.note, { backgroundColor: C.dangerSoft, marginTop: 10 }]}>
            <Icon.alert size={15} color={C.danger} />
            <Text style={styles.noteText}>
              If you are in danger now, contact your warden or campus security. You can also call
              the <B>National Anti-Ragging Helpline 1800-180-5522</B> (toll-free, 24×7). Your
              identity is protected.
            </Text>
          </View>
        ) : null}
        {c?.key === 'harassment' ? (
          <View style={[styles.note, styles.noteMuted, { marginTop: 10 }]}>
            <Icon.shield size={15} color={C.accent} />
            <Text style={styles.noteText}>
              Harassment complaints are referred to the college’s{' '}
              <B>Internal Complaints Committee</B>. Only the people handling the inquiry see your
              details.
            </Text>
          </View>
        ) : null}

        <Step n={2} done={detailsOk} title="Tell us what happened" />
        <Field
          label="Subject"
          required
          min={MIN_SUBJECT}
          maxLength={90}
          value={subject}
          onChangeText={setSubject}
          placeholder="One line, e.g. Marked absent for labs I attended"
        />
        <Field
          label="Details"
          required
          min={MIN_DETAILS}
          value={description}
          onChangeText={setDescription}
          placeholder="What happened, who was involved (if you’re comfortable), and what you’ve tried."
          multi
        />
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1 }}>
            <Field
              label="When"
              optional
              value={incident}
              onChangeText={setIncident}
              placeholder="e.g. 23 Sep"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Where"
              optional
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. CSE Lab 2"
            />
          </View>
        </View>
        <Field
          label="Resolution you want"
          optional
          value={desired}
          onChangeText={setDesired}
          placeholder="e.g. Correct my attendance for those days"
        />

        <View style={styles.gfField}>
          <Text style={styles.gvLabel}>
            Supporting files <Text style={styles.opt}>· optional</Text>
          </Text>
          <Text style={styles.fileHelp}>
            Up to {MAX_FILES} files, {MAX_FILE_MB} MB each · {FORMATS_LABEL}
            {files.length ? ' · Tap a file to preview it' : ''}
          </Text>
          <View style={styles.gfFiles}>
            {files.map((f, i) => (
              <View key={`${f.uri}-${i}`} style={styles.gfFile}>
                <Touchable
                  accessibilityLabel={`Preview ${f.name}`}
                  onPress={() => setPreview(f)}
                  style={styles.gfFileOpen}
                >
                  <Icon.clip size={12} color={T.ink} />
                  <Text style={styles.gfFileText} numberOfLines={1}>
                    {f.name}
                  </Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Remove"
                  onPress={() => setFiles((all) => all.filter((_, j) => j !== i))}
                >
                  <Icon.close size={12} color={T.muted} />
                </Touchable>
              </View>
            ))}
            <Touchable
              accessibilityLabel="Add photo or file"
              onPress={() =>
                pickGrievanceFiles(files, (picked) => setFiles((all) => [...all, ...picked]))
              }
              style={styles.gfAdd}
            >
              <Icon.plus size={12} color={T.muted} />
              <Text style={styles.gfAddText}>Add photo or file</Text>
            </Touchable>
          </View>
        </View>

        <ToggleRow
          label="This is urgent"
          sub="Affects my safety, or an exam or deadline within a week"
          on={urgent}
          onPress={() => setUrgent((v) => !v)}
        />
        <ToggleRow
          required
          label="Declaration"
          sub="The information is true to the best of my knowledge. The college may contact me for details."
          on={agree}
          onPress={() => setAgree((v) => !v)}
        />
      </KeyboardAwareScrollView>

      <ActionBar column>
        <Text style={styles.hint}>{hint}</Text>
        <Btn
          tone="accent"
          icon="send"
          label="Submit grievance"
          disabled={!valid}
          onPress={() => void submit()}
          height={46}
          fontSize={14}
          radius={10}
        />
      </ActionBar>

      {sheet ? (
        <Sheet
          title="What is it about?"
          sub="Pick the closest match"
          onClose={() => setSheet(false)}
        >
          {GRIEVANCE_CATEGORIES.map((g) => {
            const picked = category === g.key;
            return (
              <Touchable
                key={g.key}
                accessibilityLabel={g.label}
                onPress={() => {
                  setCategory(g.key);
                  setSheet(false);
                }}
                pressedStyle={{ backgroundColor: T.surfaceAlt }}
                style={styles.optRow}
              >
                <View style={[styles.oRadio, picked && { borderColor: C.accent }]}>
                  <View style={[styles.od, picked && { backgroundColor: C.accent }]} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.oLabel, picked && styles.oLabelPicked]}>{g.label}</Text>
                  <Text style={styles.oSub}>{g.hint}</Text>
                </View>
                {g.sensitive ? (
                  <View style={styles.sensitive}>
                    <Icon.lock size={10} color={T.ink2} />
                    <Text style={styles.sensitiveText}>Sensitive</Text>
                  </View>
                ) : null}
              </Touchable>
            );
          })}
        </Sheet>
      ) : null}

      <FilePreview file={preview} onClose={() => setPreview(null)} />
    </KeyboardAvoidingView>
  );
};

// ── .gf-step ────────────────────────────────────────────────────────
const Step = ({ n, done, title }: { n: number; done: boolean; title: string }): JSX.Element => (
  <View style={styles.gfStep}>
    <View style={[styles.gfNum, done && { backgroundColor: C.accent }]}>
      {done ? <Icon.check size={11} color="#FFFFFF" /> : <Text style={styles.gfNumText}>{n}</Text>}
    </View>
    <Text style={styles.gfTitle}>{title}</Text>
  </View>
);

// ── .gf-field + .gv-in / .gv-ta ─────────────────────────────────────
const Field = ({
  label,
  optional,
  required,
  min,
  maxLength,
  value,
  onChangeText,
  placeholder,
  multi,
}: {
  label: string;
  optional?: boolean;
  required?: boolean;
  /** Minimum characters (trimmed). Shows a live "n/min" message while the field is short. */
  min?: number;
  maxLength?: number;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  multi?: boolean;
}): JSX.Element => {
  const [focus, setFocus] = useState(false);
  const [touched, setTouched] = useState(false);
  const count = value.trim().length;
  const short = min !== undefined && count < min;
  // Red once the student has typed or left the field; neutral guidance before that.
  const invalid = short && (touched || value.length > 0);
  return (
    <View style={styles.gfField}>
      <Text style={styles.gvLabel}>
        {label}
        {required ? <Text style={styles.req}> *</Text> : null}
        {optional ? <Text style={styles.opt}> · optional</Text> : null}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={T.mutedSoft}
        multiline={multi}
        maxLength={maxLength}
        autoCorrect
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          setTouched(true);
        }}
        style={[
          multi ? styles.gvTa : styles.gvIn,
          { borderColor: invalid ? C.danger : focus ? C.accent : T.line },
        ]}
        textAlignVertical={multi ? 'top' : 'center'}
      />
      {min !== undefined ? (
        <Text style={[styles.fieldMsg, invalid && { color: C.danger }]}>
          {short
            ? `${label} needs at least ${min} characters (${count}/${min})`
            : `${count} characters`}
        </Text>
      ) : null}
    </View>
  );
};

// ── .toggle-row ─────────────────────────────────────────────────────
const ToggleRow = ({
  label,
  sub,
  on,
  onPress,
  required,
}: {
  required?: boolean;
  label: string;
  sub: string;
  on: boolean;
  onPress: () => void;
}): JSX.Element => (
  <View style={styles.toggleRow}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.tgLabel}>
        {label}
        {required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      <Text style={styles.tgSub}>{sub}</Text>
    </View>
    <Toggle on={on} onPress={onPress} label={label} />
  </View>
);

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },

  // .gf-note
  note: {
    marginHorizontal: 18,
    marginBottom: 8,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  noteMuted: { backgroundColor: T.surfaceAlt, borderWidth: 1, borderColor: T.lineSoft },
  noteText: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: T.ink2,
  },

  // .gf-step
  gfStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 16,
    paddingRight: 18,
    paddingBottom: 8,
    paddingLeft: 18,
  },
  gfNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gfNumText: { fontFamily: FONTS.monoBold, fontSize: 11, color: C.accentInk },
  gfTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },

  // .cfg-row
  cfgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopColor: T.lineSoft,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  crIco: { width: 22, alignItems: 'center' },
  crMain: { flex: 1, minWidth: 0 },
  crLabel: { fontFamily: FONTS.sansMedium, fontSize: 13.5, color: T.ink, lineHeight: 18 },
  crReq: { fontFamily: FONTS.sansBold, color: C.danger },
  // Red required-field asterisk — same marker the web form uses (<Req />).
  req: { fontFamily: FONTS.sansBold, color: C.danger },
  // Validation / guidance line under a field (live character count vs the minimum).
  fieldMsg: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    lineHeight: 16,
    marginTop: 5,
  },
  // Helper line under "Supporting files" — states the backend's file limits.
  fileHelp: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    lineHeight: 16,
    marginBottom: 8,
    marginTop: -2,
  },
  crVal: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 17, marginTop: 2 },
  // ⚠️ PLATFORM: the prototype's italic placeholder needs an Inter italic file, which isn't embedded —
  // RN synthesises the slant (Android) / may render upright (iOS). Visual-only difference.
  crValPlaceholder: { color: T.mutedSoft, fontStyle: 'italic' },
  crValAccent: { fontFamily: FONTS.sansSemibold, color: C.accentInk },
  needTag: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: C.warningSoft,
    borderWidth: 1,
    borderColor: 'rgba(194,129,12,0.3)',
  },
  needTagText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: C.warning,
  },

  // .gf-field / .gv-label / inputs
  gfField: { paddingTop: 6, paddingRight: 18, paddingBottom: 10, paddingLeft: 18 },
  gvLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 7,
  },
  opt: { fontFamily: FONTS.monoMedium, textTransform: 'none', letterSpacing: 0 },
  gvIn: {
    height: 44,
    paddingVertical: 0,
    paddingHorizontal: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 10,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
  },
  gvTa: {
    minHeight: 110,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 10,
    fontFamily: FONTS.sans,
    fontSize: 14,
    lineHeight: 21,
    color: T.ink,
  },

  // .gf-files
  gfFiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  gfFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 5,
    paddingRight: 6,
    paddingLeft: 10,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  gfFileOpen: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  gfFileText: { flexShrink: 1, fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink },
  gfAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  gfAddText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },

  // .toggle-row
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  tgLabel: { fontFamily: FONTS.sansMedium, fontSize: 13.5, color: T.ink },
  tgSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, lineHeight: 16, marginTop: 2 },

  // .subs-count (submit hint)
  hint: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    textAlign: 'center',
  },

  // .opt-row (category sheet)
  optRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  oRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.line,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surface,
  },
  od: { width: 9, height: 9, borderRadius: 5, backgroundColor: 'transparent' },
  oLabel: { fontFamily: FONTS.sansMedium, fontSize: 14, color: T.ink, lineHeight: 18 },
  oLabelPicked: { fontFamily: FONTS.sansSemibold, color: C.accentInk },
  oSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, lineHeight: 17, marginTop: 2 },
  // .gv-pill.soft — "Sensitive"
  sensitive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
  },
  sensitiveText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: T.ink2,
  },
});
