// Grievance detail (student view) — the prototype's `renderGrievance` + reopen / escalate /
// withdraw sheets. Also hosts the post-submit confirmation (`params.submitted`).
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import { AppHeader, Avatar, B, Btn, Card, Pill, Sheet } from '../components/atoms';
import { SubmittedView } from '../components/SubmittedView';
import { LEVELS, LEVEL_LABEL, LEVEL_SHORT, SLA, STATUS_META, categoryOf } from '../data';
import { useGrievanceGate } from '../hooks/useGrievanceGate';
import { useGrievanceActions, useGrievances } from '../hooks/useGrievances';
import { Icon, type IconName } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { GrievanceLogKind, GrievancesStackParamList } from '../types';
import { grievanceSla, initialsOf, ownerName, roleLabel } from '../utils';

type Nav = NativeStackNavigationProp<GrievancesStackParamList, 'GrievanceDetail'>;
type Route = RouteProp<GrievancesStackParamList, 'GrievanceDetail'>;
type SheetKind = 'reopen' | 'escalate' | 'withdraw' | null;

// Minimum characters for the reopen reason (same as web: `reopenTooShort`).
const MIN_REOPEN = 5;

const LOG_ICON: Record<GrievanceLogKind, IconName> = {
  submitted: 'send',
  ack: 'check',
  reply: 'chat',
  info: 'help',
  student: 'user',
  forward: 'forward',
  assign: 'user',
  action: 'wrench',
  resolved: 'check',
  reopened: 'refresh',
  closed: 'check',
};

const STEPS = ['Submitted', 'Acknowledged', 'Under review', 'Resolved', 'Closed'];

const ACTION_TONE = { done: C.success, progress: C.warning, planned: T.mutedSoft } as const;

export const GrievanceDetailScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { ready, config } = useGrievanceGate();
  const list = useGrievances(ready);
  const actions = useGrievanceActions();

  const [draft, setDraft] = useState('');
  const [focus, setFocus] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [why, setWhy] = useState('');
  const [sheetFocus, setSheetFocus] = useState(false);

  const g = list.data?.find((x) => x.id === params.id);
  // Back to the list (it may not be in the stack when we arrived from the form) — same as web.
  const toList = (): void => navigation.navigate('GrievanceList');

  if (!ready || !g) {
    return (
      <View style={styles.fill}>
        <AppHeader
          crumbs={['My grievances', params.id]}
          title={params.id}
          sub={list.isPending || !ready ? 'Loading grievance…' : 'Grievance not found'}
          onBack={toList}
        />
        {list.isPending || !ready ? (
          <Loader fullscreen label="Loading grievance…" labelStyle={{ fontFamily: FONTS.serif }} />
        ) : null}
      </View>
    );
  }

  if (params.submitted) {
    return (
      <SubmittedView
        g={g}
        onHome={() => navigation.getParent()?.goBack()}
        onTrack={() => navigation.replace('GrievanceDetail', { id: g.id })}
      />
    );
  }

  const cat = categoryOf(g.category);
  const st = STATUS_META[g.status];
  const s = grievanceSla(g);
  const confidential = g.routedTo !== 'counsellor';
  const acked = g.log.some((e) => e.role !== 'student' && e.kind !== 'submitted');
  const idx =
    g.status === 'closed'
      ? 4
      : g.status === 'resolved'
        ? 3
        : g.status === 'review' || g.status === 'info'
          ? acked
            ? 2
            : 1
          : 0;
  const next = LEVELS[LEVELS.indexOf(g.level) + 1];
  // Students may only escalate counsellor → HOD, when the counsellor has not acknowledged in time.
  const canEscalate = s?.kind === 'ack' && g.level === 'counsellor' && !!next;
  const open = g.status !== 'closed';
  const composer = open && g.status !== 'resolved';
  const doneActions = g.actions.filter((a) => a.status === 'done').length;
  const infoReq = [...g.log].reverse().find((e) => e.kind === 'info');
  const showProgress = config?.showProgress === true;

  const send = (): void => {
    const t = draft.trim();
    if (!t) return;
    void actions.reply(g.id, t).then((ok) => {
      if (ok) setDraft('');
    });
  };

  const closeSheet = (): void => {
    setSheet(null);
    setWhy('');
    setSheetFocus(false);
  };

  const submitSheet = (): void => {
    const note = why.trim();
    const kind = sheet;
    if (kind === 'reopen' && note.length < MIN_REOPEN) return;
    closeSheet();
    if (kind === 'reopen') void actions.reopen(g.id, note);
    if (kind === 'escalate' && next) void actions.escalate(g.id, LEVEL_LABEL[next], note);
    if (kind === 'withdraw') void actions.withdraw(g.id, note);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <AppHeader
        crumbs={['My grievances', g.id]}
        title={g.subject}
        sub={`College grievance · ${cat.label}`}
        onBack={toList}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.body, !composer && { paddingBottom: 32 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.bigTitle}>{g.subject}</Text>
        <View style={styles.chips}>
          <Pill tone={st.tone} label={st.label} />
          <Pill tone="accent" label="College grievance" icon="building" />
          {confidential ? <Pill tone="soft" label="Confidential" icon="lock" /> : null}
        </View>

        {/* stepper — only when the backend switches it on */}
        {showProgress ? (
          <View style={styles.sec}>
            <Card>
              <View style={styles.stepper}>
                {STEPS.map((t, i) => {
                  const done = i < idx || (i === idx && i === 4);
                  const cur = i === idx && i !== 4;
                  return (
                    <View key={t} style={styles.stp}>
                      {i ? (
                        <View
                          style={[styles.ln, { backgroundColor: i <= idx ? C.accent : T.line }]}
                        />
                      ) : null}
                      <View
                        style={[
                          styles.dt,
                          done && { backgroundColor: C.accent, borderColor: C.accent },
                          cur && { borderColor: C.accent },
                        ]}
                      >
                        {done ? <Icon.check size={11} color="#FFFFFF" /> : null}
                        {cur ? <View style={styles.dtCur} /> : null}
                      </View>
                      <Text style={[styles.lb, (done || cur) && styles.lbOn]}>{t}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          </View>
        ) : null}

        {/* call-to-action states */}
        {g.status === 'resolved' && g.resolution ? (
          <View style={styles.sec}>
            <Card style={styles.confirmCard}>
              <View style={styles.resT}>
                <Icon.check size={15} color={C.accent} />
                <Text style={styles.resTText}>
                  Resolved by {g.resolution.by}{' '}
                  <Text style={styles.resWhen}>· {g.resolution.when}</Text>
                </Text>
              </View>
              <Text style={styles.resB}>{g.resolution.summary}</Text>
              <Text style={styles.confirmQ}>Has this resolved your grievance?</Text>
              <View style={styles.confirmBtns}>
                <Btn
                  tone="ghost"
                  icon="refresh"
                  label="No, reopen"
                  onPress={() => setSheet('reopen')}
                  height={44}
                  radius={10}
                  style={{ flex: 1 }}
                />
                <Btn
                  tone="accent"
                  icon="check"
                  label="Yes, resolved"
                  onPress={() => void actions.confirm(g.id)}
                  height={44}
                  radius={10}
                  style={{ flex: 1 }}
                />
              </View>
              <Text style={styles.subsCount}>
                No response in {SLA.autoCloseDays} days closes it as resolved.
              </Text>
            </Card>
          </View>
        ) : null}
        {g.status === 'info' ? (
          <View style={styles.sec}>
            <View style={[styles.banner, { backgroundColor: C.primarySoft }]}>
              <Icon.help size={15} color={C.primaryInk} />
              <Text style={styles.bannerText}>
                <B>The college needs more information.</B>
                {infoReq ? ` “${infoReq.text}”` : ''} Reply below to continue.
              </Text>
            </View>
          </View>
        ) : null}
        {g.status === 'closed' ? (
          <View style={styles.sec}>
            <View style={[styles.banner, { backgroundColor: T.surfaceAlt }]}>
              <Icon.check size={15} color={C.success} />
              <Text style={styles.bannerText}>
                {g.withdrawn
                  ? 'You withdrew this grievance.'
                  : g.feedback?.satisfied
                    ? `You confirmed this was resolved · ${g.feedback.when}`
                    : 'This grievance is closed.'}
              </Text>
            </View>
          </View>
        ) : null}

        {/* escalate */}
        {canEscalate && s && next ? (
          <View style={styles.sec}>
            <View style={styles.escCard}>
              <Icon.alert size={16} color={C.danger} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.escT}>
                  <B>{s.label}.</B> You can escalate it to the {LEVEL_LABEL[next]}.
                </Text>
                <Btn
                  tone="danger"
                  icon="forward"
                  label="Escalate"
                  onPress={() => setSheet('escalate')}
                  height={36}
                  fontSize={13}
                  style={{ marginTop: 9, alignSelf: 'flex-start' }}
                />
              </View>
            </View>
          </View>
        ) : null}

        {/* currently with */}
        <View style={styles.sec}>
          <Card kick="Currently with">
            <View style={styles.person}>
              <Avatar initials={initialsOf(ownerName(g))} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.pName}>{ownerName(g)}</Text>
                <Text style={styles.pSub}>{LEVEL_LABEL[g.level]}</Text>
              </View>
              {s ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.gvSla, { color: s.over ? C.danger : T.mutedSoft }]}>
                    {s.over
                      ? s.kind === 'ack'
                        ? 'Awaiting response'
                        : 'Past target'
                      : `${Math.max(0, SLA.resolveDays - g.ageDays)} days left`}
                  </Text>
                  {s.over ? null : <Text style={styles.slaSub}>{s.label}</Text>}
                </View>
              ) : null}
            </View>
            {g.referred ? (
              <View style={[styles.fact, { marginTop: 10 }]}>
                <Text style={styles.factV}>
                  Referred to the <B>{g.referred.tag}</B> for action
                </Text>
              </View>
            ) : null}
            <View style={styles.lv}>
              {LEVELS.map((lv) => {
                const i = LEVELS.indexOf(lv);
                const cur = lv === g.level;
                const on = i <= LEVELS.indexOf(g.level);
                return (
                  <View key={lv} style={{ flex: 1 }}>
                    <View
                      style={[
                        styles.lvBar,
                        cur
                          ? { backgroundColor: C.accent }
                          : on && { backgroundColor: C.accentSoft },
                      ]}
                    />
                    <Text style={[styles.lvLabel, cur && styles.lvLabelCur]}>
                      {LEVEL_SHORT[lv]}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Card>
        </View>

        {/* remedial actions */}
        <View style={styles.sec}>
          <Card
            kick={`Remedial actions · ${doneActions} of ${g.actions.length} done`}
            title="What the college has done"
          >
            {g.actions.length ? (
              g.actions.map((a, i) => {
                const tone = ACTION_TONE[a.status];
                return (
                  <View
                    key={a.id}
                    style={[styles.act, i === 0 ? { paddingTop: 0 } : styles.actBorder]}
                  >
                    <View
                      style={[
                        styles.actDot,
                        { borderColor: tone },
                        a.status === 'done' && { backgroundColor: tone },
                      ]}
                    >
                      {a.status === 'done' ? <Icon.check size={12} color="#FFFFFF" /> : null}
                      {a.status === 'progress' ? (
                        <View style={[styles.actIn, { backgroundColor: tone }]} />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.actT}>{a.text}</Text>
                      <View style={styles.actM}>
                        <Text style={styles.actMText}>{a.owner}</Text>
                        {a.due && a.due !== '-' ? (
                          <Text style={styles.actMText}>
                            · {a.status === 'done' ? 'done' : 'by'} {a.due}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <Pill
                      tone={
                        a.status === 'done' ? 'resolved' : a.status === 'progress' ? 'warn' : 'new'
                      }
                      label={
                        a.status === 'done'
                          ? 'Done'
                          : a.status === 'progress'
                            ? 'In progress'
                            : 'Planned'
                      }
                    />
                  </View>
                );
              })
            ) : (
              <Text style={styles.gvEmpty}>
                No action recorded yet. Actions appear here as soon as they’re logged, with their
                status.
              </Text>
            )}
          </Card>
        </View>

        {/* conversation */}
        <View style={styles.sec}>
          <Card kick={`Updates · ${g.log.length}`} title="Conversation">
            {[...g.log].reverse().map((e, i) => {
              const me = e.role === 'student';
              const LI = Icon[LOG_ICON[e.kind] ?? 'chat'];
              return (
                <View
                  key={e.id}
                  style={[styles.sLog, i === 0 ? { paddingTop: 0 } : styles.sLogBorder]}
                >
                  <View
                    style={[styles.sIc, { backgroundColor: me ? C.primarySoft : C.accentSoft }]}
                  >
                    <LI size={14} color={me ? C.primaryInk : C.accentInk} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.who}>
                      {me ? 'You' : e.actor}
                      {me ? null : <Text style={styles.whoRole}> · {roleLabel(e, g)}</Text>}
                      <Text style={styles.whoWhen}> {e.when}</Text>
                    </Text>
                    <Text style={styles.tx2}>{e.text}</Text>
                  </View>
                </View>
              );
            })}
          </Card>
        </View>

        {/* your grievance */}
        <View style={styles.sec}>
          <Card kick="Your grievance">
            <Text style={styles.gvBody}>{g.description}</Text>
            <View style={styles.facts}>
              <Fact k="When" v={g.incident || '—'} />
              <Fact k="Where" v={g.location || '—'} />
              <Fact
                k="Sent to"
                v={`${LEVEL_LABEL[g.routedTo]}${confidential ? ' (confidential)' : ''} · ${g.log[0]?.when ?? '—'}`}
                wide
              />
            </View>
            {g.desired ? (
              <View style={styles.ask}>
                <Text style={styles.factK}>You asked for</Text>
                <Text style={styles.askV}>{g.desired}</Text>
              </View>
            ) : null}
            {g.attachments.length ? (
              <View style={styles.files}>
                {g.attachments.map((a) => (
                  <Touchable
                    key={a.url || a.name}
                    accessibilityLabel={a.name}
                    onPress={() => {
                      if (a.url) void Linking.openURL(a.url);
                    }}
                    style={styles.file}
                  >
                    <Icon.clip size={12} color={T.ink2} />
                    <Text style={styles.fileText} numberOfLines={1}>
                      {a.name}
                    </Text>
                  </Touchable>
                ))}
              </View>
            ) : null}
          </Card>
        </View>

        {composer ? (
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <Touchable
              accessibilityLabel="Withdraw this grievance"
              onPress={() => setSheet('withdraw')}
            >
              <Text style={styles.linkBtn}>Withdraw this grievance</Text>
            </Touchable>
          </View>
        ) : null}
      </ScrollView>

      {composer ? (
        <View style={[styles.composer, { paddingBottom: Math.max(18, insets.bottom) }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={
              g.status === 'info'
                ? 'Reply with the information requested…'
                : 'Add an update or reply…'
            }
            placeholderTextColor={T.mutedSoft}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            onSubmitEditing={send}
            returnKeyType="send"
            style={[styles.composerInput, { borderColor: focus ? C.accent : T.line }]}
          />
          <Touchable
            accessibilityLabel="Send"
            onPress={send}
            disabled={!draft.trim()}
            style={[styles.send, !draft.trim() && { opacity: 0.45 }]}
          >
            <Icon.arrowR size={16} color="#FFFFFF" />
          </Touchable>
        </View>
      ) : null}

      {sheet === 'reopen' ? (
        <Sheet
          title="Reopen grievance"
          sub="It goes back to the person who resolved it"
          onClose={closeSheet}
          footer={
            <>
              <Text style={styles.total}>{g.id}</Text>
              <Btn
                tone="accent"
                icon="refresh"
                label="Reopen"
                disabled={why.trim().length < MIN_REOPEN}
                onPress={submitSheet}
              />
            </>
          }
        >
          <SheetForm
            label="What is still not resolved?"
            placeholder="e.g. Supply stopped again on 10 Oct."
            helper={{
              text:
                why.trim().length < MIN_REOPEN
                  ? `Enter at least ${MIN_REOPEN} characters to reopen (${why.trim().length}/${MIN_REOPEN})`
                  : 'Ready to reopen',
              invalid: why.trim().length < MIN_REOPEN && why.length > 0,
            }}
            value={why}
            onChange={setWhy}
            focused={sheetFocus}
            setFocused={setSheetFocus}
          />
        </Sheet>
      ) : null}
      {sheet === 'escalate' && next ? (
        <Sheet
          title={`Escalate to ${LEVEL_LABEL[next]}`}
          sub={`${LEVEL_LABEL[next]} takes it over · your earlier updates go with it`}
          onClose={closeSheet}
          footer={
            <>
              <Text style={styles.total}>{g.id}</Text>
              <Btn tone="danger" icon="forward" label="Escalate" onPress={submitSheet} />
            </>
          }
        >
          <SheetForm
            label="Reason · optional"
            placeholder="e.g. No response for 3 days."
            value={why}
            onChange={setWhy}
            focused={sheetFocus}
            setFocused={setSheetFocus}
          />
        </Sheet>
      ) : null}
      {sheet === 'withdraw' ? (
        <Sheet
          title="Withdraw grievance"
          sub="The college stops working on it · you can raise a new one later"
          onClose={closeSheet}
          footer={
            <>
              <Text style={styles.total}>{g.id}</Text>
              <Btn tone="dark" label="Withdraw" onPress={submitSheet} />
            </>
          }
        >
          <SheetForm
            label="Reason · optional"
            placeholder="e.g. Sorted out directly with the department."
            value={why}
            onChange={setWhy}
            focused={sheetFocus}
            setFocused={setSheetFocus}
          />
        </Sheet>
      ) : null}
    </KeyboardAvoidingView>
  );
};

// ── .gv-fact ────────────────────────────────────────────────────────
const Fact = ({ k, v, wide }: { k: string; v: string; wide?: boolean }): JSX.Element => (
  <View style={[styles.fact, wide ? { width: '100%' } : { width: '48.5%' }]}>
    <Text style={styles.factK}>{k}</Text>
    <Text style={styles.factV}>{v}</Text>
  </View>
);

// ── .gv-form (sheet body) ───────────────────────────────────────────
const SheetForm = ({
  label,
  placeholder,
  helper,
  value,
  onChange,
  focused,
  setFocused,
}: {
  label: string;
  placeholder: string;
  /** Validation / guidance line under the box (why the action button is unavailable). */
  helper?: { text: string; invalid: boolean };
  value: string;
  onChange: (v: string) => void;
  focused: boolean;
  setFocused: (v: boolean) => void;
}): JSX.Element => (
  <View style={styles.gvForm}>
    <View>
      <Text style={styles.gvLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={T.mutedSoft}
        multiline
        textAlignVertical="top"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.gvTa,
          { borderColor: helper?.invalid ? C.danger : focused ? C.accent : T.line },
        ]}
      />
      {helper ? (
        <Text style={[styles.fieldMsg, helper.invalid && { color: C.danger }]}>{helper.text}</Text>
      ) : null}
    </View>
  </View>
);

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  // .a-body / .a-section
  body: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 32 },
  sec: { marginTop: 14 },
  bigTitle: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    color: T.ink,
    letterSpacing: -0.3,
    lineHeight: 25,
    marginTop: 0,
    marginRight: 2,
    marginBottom: 10,
    marginLeft: 2,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },

  // .stepper
  stepper: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 4, paddingBottom: 2 },
  stp: { flex: 1, alignItems: 'center' },
  ln: { position: 'absolute', top: 10, right: '50%', width: '100%', height: 2 },
  dt: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dtCur: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  lb: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.mutedSoft,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 14,
  },
  lbOn: { fontFamily: FONTS.sansSemibold, color: T.ink },

  // .confirm-card
  confirmCard: { borderWidth: 1.5, borderColor: C.accent, backgroundColor: C.accent05 },
  resT: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  resTText: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  resWhen: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft },
  resB: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.ink, lineHeight: 21, marginTop: 6 },
  confirmQ: {
    fontFamily: FONTS.sansBold,
    fontSize: 13.5,
    color: T.ink,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  confirmBtns: { flexDirection: 'row', gap: 8, marginTop: 10 },
  subsCount: {
    paddingTop: 8,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.3,
  },

  // .gv-banner
  banner: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 12,
  },
  bannerText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 19, color: T.ink2 },

  // .esc-card
  escCard: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: C.dangerSoft,
  },
  escT: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink, lineHeight: 19 },

  // .gv-person / .with-card
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pName: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  pSub: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, marginTop: 1 },
  gvSla: { fontFamily: FONTS.monoBold, fontSize: 11 },
  slaSub: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft },
  lv: { flexDirection: 'row', gap: 4, marginTop: 13 },
  lvBar: { height: 4, borderRadius: 4, backgroundColor: T.line },
  lvLabel: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft, marginTop: 5 },
  lvLabelCur: { fontFamily: FONTS.sansBold, color: T.ink },

  // .gv-fact / .gv-facts / .gv-ask
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  fact: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    minWidth: 0,
  },
  factK: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  factV: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink2, marginTop: 2, lineHeight: 19 },
  ask: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 10,
  },
  askV: { fontFamily: FONTS.sans, fontSize: 13, color: T.ink2, marginTop: 3, lineHeight: 19 },
  gvBody: { fontFamily: FONTS.sans, fontSize: 14, color: T.ink, lineHeight: 22, marginTop: 0 },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  fileText: { flexShrink: 1, fontFamily: FONTS.sans, fontSize: 12, color: T.ink2 },

  // .gv-act
  act: { flexDirection: 'row', gap: 11, paddingVertical: 12, alignItems: 'flex-start' },
  actBorder: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  actDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  actIn: { width: 9, height: 9, borderRadius: 5 },
  actT: { fontFamily: FONTS.sansMedium, fontSize: 13.5, color: T.ink, lineHeight: 19 },
  actM: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 5,
    marginTop: 5,
    alignItems: 'center',
  },
  actMText: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft },
  gvEmpty: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19 },

  // .s-log
  sLog: { flexDirection: 'row', gap: 11, paddingVertical: 12 },
  sLogBorder: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  sIc: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  who: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  whoRole: { fontFamily: FONTS.sans, color: T.muted },
  whoWhen: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  tx2: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.ink, lineHeight: 21, marginTop: 2 },

  // .link-btn
  linkBtn: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    textDecorationLine: 'underline',
    padding: 6,
  },

  // .composer
  composer: {
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
    paddingTop: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  composerInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 0,
    paddingHorizontal: 15,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.bg,
  },
  send: {
    width: 44,
    height: 42,
    borderRadius: 999,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // sheet bits
  gvForm: { paddingVertical: 14, paddingHorizontal: 18, gap: 14 },
  gvLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 7,
  },
  gvTa: {
    minHeight: 96,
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
  fieldMsg: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    lineHeight: 16,
    marginTop: 5,
  },
  total: {
    flex: 1,
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.muted,
    letterSpacing: 0.2,
    minWidth: 0,
  },
});
