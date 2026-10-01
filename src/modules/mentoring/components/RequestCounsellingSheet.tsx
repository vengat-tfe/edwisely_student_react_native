// The 4-step "Request counselling" wizard — 1:1 with the prototype's
// RequestCounsellingSheet(): Request (concern/note/urgency/counsellor) ->
// Slot -> Check-in -> Review & submit.
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import {
  CONCERN_TYPES,
  PHQ9_ITEMS,
  concernLabel,
  urgencyMeta,
  URGENCY_LEVELS,
} from '../counsellingConstants';
import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, T } from '../theme';
import type { Counsellor, ConcernType, RequestCounsellingInput, UrgencyLevel } from '../types';
import { Avatar, Card, Icon, Sheet, StepDots, inputStyle } from './atoms';
import { ConfidentialNote } from './ConfidentialNote';
import { CounsellorLookup } from './CounsellorLookup';
import { CounselSlotGrid, type SlotValue } from './CounselSlotGrid';
import { isPhq9Complete, Phq9Form, type Phq9Answers } from './Phq9Form';
import { SupportPanel } from './SupportPanel';

const STEPS = ['Request', 'Slot', 'Check-in', 'Submit'];

export const RequestCounsellingSheet = ({
  counsellors,
  defaultCounsellorId,
  initialCounsellorId,
  initialDate,
  initialTime24,
  insets,
  onClose,
  onSubmit,
}: {
  counsellors: Counsellor[];
  defaultCounsellorId: string | null;
  initialCounsellorId?: string;
  initialDate?: string;
  initialTime24?: string;
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (input: RequestCounsellingInput) => void;
}): JSX.Element => {
  const [step, setStep] = useState(0);
  const [concern, setConcern] = useState<ConcernType | null>(null);
  const [urgency, setUrgency] = useState<UrgencyLevel>('routine');
  const [counsellorId, setCounsellorId] = useState<string | null>(
    initialCounsellorId ?? defaultCounsellorId ?? null,
  );
  const [note, setNote] = useState('');
  const [slot, setSlot] = useState<SlotValue | null>(null);
  const [answers, setAnswers] = useState<Phq9Answers>({});
  const [skipped, setSkipped] = useState(false);

  const flagged = (answers.q9 ?? 0) > 0;
  const effUrgency: UrgencyLevel = flagged ? 'priority' : urgency;
  const phqComplete = isPhq9Complete(answers);
  const counsellor = counsellors.find((c) => c.id === counsellorId);
  const canNext = step === 0 ? !!concern && !!counsellorId : step === 1 ? !!slot : true;

  // Stable reference so CounselSlotGrid's auto-select effect only re-runs when
  // one of these primitives actually changes, not on every unrelated re-render
  // of this sheet (e.g. typing in the note field on step 0).
  const autoSelect = useMemo(
    () =>
      initialCounsellorId === counsellorId && initialDate && initialTime24
        ? { date: initialDate, time24: initialTime24 }
        : undefined,
    [initialCounsellorId, counsellorId, initialDate, initialTime24],
  );

  const pickCounsellor = (cid: string): void => {
    setCounsellorId(cid);
    setSlot(null);
  };

  const submit = (): void => {
    if (!concern || !counsellorId || !slot) return;
    const score = PHQ9_ITEMS.reduce((sum, it) => sum + (answers[it.id] ?? 0), 0);
    onSubmit({
      concern,
      urgency: effUrgency,
      counsellorId,
      date: slot.date,
      time24: slot.time24,
      note: note.trim() || undefined,
      phq: skipped || !phqComplete ? null : { score, item9: answers.q9 ?? 0 },
    });
  };

  return (
    <Sheet
      title="Request counselling"
      sub="Confidential · Wellbeing Cell"
      tone={C.lilac}
      onClose={onClose}
      insets={insets}
      footer={
        <>
          <Touchable
            accessibilityLabel={step > 0 ? 'Back' : 'Cancel'}
            onPress={() => (step > 0 ? setStep(step - 1) : onClose())}
            style={[styles.btn, styles.ghost]}
          >
            <Text style={styles.ghostText}>{step > 0 ? 'Back' : 'Cancel'}</Text>
          </Touchable>
          {step < 3 ? (
            <Touchable
              accessibilityLabel="Continue"
              disabled={!canNext}
              onPress={() => canNext && setStep(step + 1)}
              style={[styles.btn, styles.primary, { flex: 1, opacity: canNext ? 1 : 0.5 }]}
            >
              <Text style={styles.primaryText}>Continue</Text>
              <Icon.arrowRight size={13} color="#fff" />
            </Touchable>
          ) : (
            <Touchable
              accessibilityLabel="Send request"
              onPress={submit}
              style={[styles.btn, styles.primary, { flex: 1 }]}
            >
              <Icon.send size={13} color="#fff" />
              <Text style={styles.primaryText}>Send request</Text>
            </Touchable>
          )}
        </>
      }
    >
      <StepDots steps={STEPS} current={step} />

      {step === 0 ? (
        <View style={{ gap: 15 }}>
          <View>
            <Text style={styles.label}>What would you like to talk about?</Text>
            <View style={styles.concernGrid}>
              {CONCERN_TYPES.map((ct) => {
                const on = concern === ct.id;
                const CI = Icon[ct.icon];
                return (
                  <Touchable
                    key={ct.id}
                    accessibilityLabel={ct.label}
                    onPress={() => setConcern(ct.id)}
                    style={[
                      styles.concernCard,
                      {
                        borderColor: on ? C.plum.solid : T.line,
                        backgroundColor: on ? C.plum.soft : T.surface,
                      },
                    ]}
                  >
                    <CI size={14} color={on ? C.plum.solid : T.muted} />
                    <Text style={[styles.concernLabel, { color: on ? C.plum.ink : T.ink }]}>
                      {ct.label}
                    </Text>
                    <Text style={styles.concernHint}>{ct.hint}</Text>
                  </Touchable>
                );
              })}
            </View>
          </View>
          <View>
            <Text style={styles.label}>Anything to know beforehand? (optional)</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={3}
              placeholder="As much or as little as you want."
              placeholderTextColor={T.mutedSoft}
              style={[inputStyle, { textAlignVertical: 'top', minHeight: 74 }]}
            />
          </View>
          <View>
            <Text style={styles.label}>How soon?</Text>
            <View style={{ gap: 7 }}>
              {URGENCY_LEVELS.map((u) => {
                const on = urgency === u.id;
                return (
                  <Touchable
                    key={u.id}
                    accessibilityLabel={u.label}
                    onPress={() => setUrgency(u.id)}
                    style={[
                      styles.urgencyRow,
                      { borderColor: on ? u.fg : T.line, backgroundColor: on ? u.bg : T.surface },
                    ]}
                  >
                    <View style={[styles.urgencyDot, { backgroundColor: u.fg }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.urgencyLabel, { color: on ? u.fg : T.ink }]}>
                        {u.label}
                      </Text>
                      <Text style={styles.urgencySub}>{u.sub}</Text>
                    </View>
                  </Touchable>
                );
              })}
            </View>
          </View>
          <View>
            <Text style={styles.label}>
              {defaultCounsellorId ? 'Preferred counsellor' : 'Choose a counsellor'}
            </Text>
            <CounsellorLookup
              counsellors={counsellors}
              defaultCounsellorId={defaultCounsellorId}
              value={counsellorId}
              onChange={pickCounsellor}
            />
          </View>
          <ConfidentialNote />
        </View>
      ) : null}

      {step === 1 && counsellor ? (
        <View style={{ gap: 14 }}>
          <View style={styles.counsellorMini}>
            <Avatar initials={counsellor.avatar} size={32} from={C.lilac.solid} to={C.lilac.ink} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.counsellorName}>{counsellor.name}</Text>
              {counsellor.location ? (
                <Text style={styles.counsellorLocation}>{counsellor.location}</Text>
              ) : null}
            </View>
          </View>
          <CounselSlotGrid
            counsellorId={counsellor.id}
            counsellorName={counsellor.name}
            value={slot}
            onChange={setSlot}
            onExpire={() => setSlot(null)}
            autoSelect={autoSelect}
          />
        </View>
      ) : null}

      {step === 2 ? (
        <Phq9Form
          answers={answers}
          onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
          onSkip={() => {
            setSkipped(true);
            setAnswers({});
          }}
          skipped={skipped}
          counsellorName={counsellor?.name ?? 'your counsellor'}
        />
      ) : null}

      {step === 3 ? (
        <View style={{ gap: 13 }}>
          <Text style={styles.reviewIntro}>
            Here&apos;s what will be sent. Go back to change anything.
          </Text>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {[
              { l: 'Concern', v: concern ? concernLabel(concern) : '—' },
              {
                l: 'How soon',
                v:
                  urgencyMeta(effUrgency).label +
                  (flagged && urgency !== 'priority' ? ' · raised automatically' : ''),
              },
              { l: 'Counsellor', v: counsellor?.name ?? '—' },
              { l: 'Slot', v: slot ? `${formatCounsellingDate(slot.date)} · ${slot.time}` : '—' },
              {
                l: 'Check-in',
                v: skipped || !phqComplete ? 'Skipped for now' : 'Completed · counsellor only',
              },
              { l: 'Your note', v: note.trim() || '—' },
            ].map((r, i, arr) => (
              <View
                key={r.l}
                style={[styles.reviewRow, i === arr.length - 1 ? null : styles.reviewRowBorder]}
              >
                <Text style={styles.reviewLabel}>{r.l}</Text>
                <Text style={styles.reviewValue}>{r.v}</Text>
              </View>
            ))}
          </Card>
          {flagged ? <SupportPanel /> : null}
          <ConfidentialNote>
            Your counsellor receives this and confirms a time. Nothing here reaches your mentor, HOD
            or academic record.
          </ConfidentialNote>
        </View>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
  concernGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  concernCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  concernLabel: { fontSize: 12, fontFamily: FONTS.sansBold, marginTop: 5 },
  concernHint: { fontSize: 10.5, color: T.muted, marginTop: 2, lineHeight: 14 },
  urgencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  urgencyDot: { width: 8, height: 8, borderRadius: 8 },
  urgencyLabel: { fontSize: 12.5, fontFamily: FONTS.sansBold },
  urgencySub: { fontSize: 11, color: T.muted, marginTop: 1 },
  counsellorMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  counsellorName: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  counsellorLocation: { fontSize: 11, color: T.muted, marginTop: 1 },
  reviewIntro: { fontSize: 12, color: T.muted, lineHeight: 18 },
  reviewRow: { flexDirection: 'row', gap: 11, paddingVertical: 10, paddingHorizontal: 13 },
  reviewRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  reviewLabel: {
    width: 78,
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  reviewValue: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  btn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, paddingHorizontal: 14 },
  ghostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  primary: { backgroundColor: C.plum.solid },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
