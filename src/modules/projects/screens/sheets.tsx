// Bottom-sheet modals for Projects: group formation, decline invite, confirm,
// mentor select, mentor log, file preview. All pure-JS Modals — iOS + Android.
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Avatar, Bar } from '../components';
import { mentorAllowed, mIni } from '../data/projects';
import { Icon } from '../Icons';
import { colorForName, FONTS, inkOn, PT, ST, T } from '../theme';
import type {
  Classmate,
  FacultyDir,
  Mentor,
  MentorLogEntry,
  MentorMode,
  MentorPoolItem,
  ProjFile,
  Project,
} from '../types';

const Sheet = ({
  onClose,
  children,
  maxHeightPct = 86,
}: {
  onClose: () => void;
  children: ReactNode;
  maxHeightPct?: number;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <View />
        </Touchable>
        <View
          style={[styles.sheet, { maxHeight: `${maxHeightPct}%`, paddingBottom: insets.bottom }]}
        >
          <View style={styles.handle} />
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const ConfirmSheet = ({
  title,
  body,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}): JSX.Element => (
  <Sheet onClose={onClose} maxHeightPct={60}>
    <View style={{ padding: 20 }}>
      <View style={styles.dangerIcon}>
        <Icon.x size={20} color={ST.danger} />
      </View>
      <Text style={styles.sheetTitle}>{title}</Text>
      <Text style={styles.sheetBody}>{body}</Text>
      <View style={styles.btnRow}>
        <Touchable accessibilityLabel="Cancel" onPress={onClose} style={styles.outlineBtn}>
          <Text style={styles.outlineText}>Cancel</Text>
        </Touchable>
        <Touchable accessibilityLabel={confirmLabel} onPress={onConfirm} style={styles.dangerBtn}>
          <Text style={styles.dangerText}>{confirmLabel}</Text>
        </Touchable>
      </View>
    </View>
  </Sheet>
);

export const DeclineSheet = ({
  project,
  onClose,
  onConfirm,
}: {
  project: Project;
  onClose: () => void;
  onConfirm: () => void;
}): JSX.Element => {
  const [note, setNote] = useState('');
  const inv = project.pendingInvite;
  return (
    <Sheet onClose={onClose} maxHeightPct={62}>
      <View style={{ padding: 20 }}>
        <Text style={styles.sheetTitle}>
          Decline {inv ? inv.from.split(' ')[0] : 'this'} invite?
        </Text>
        <Text style={styles.sheetBody}>
          Optionally add a short note — they&apos;ll see it and can invite someone else.
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="e.g. Thanks! I've already teamed up with others."
          placeholderTextColor={T.mutedSoft}
          textAlignVertical="top"
          style={styles.noteArea}
        />
        <View style={styles.btnRow}>
          <Touchable accessibilityLabel="Keep invite" onPress={onClose} style={styles.outlineBtn}>
            <Text style={styles.outlineTextInk}>Keep invite</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Decline invite"
            onPress={onConfirm}
            style={styles.dangerBtn}
          >
            <Text style={styles.dangerText}>Decline invite</Text>
          </Touchable>
        </View>
      </View>
    </Sheet>
  );
};

export const GroupModal = ({
  project,
  students,
  onClose,
  onForm,
}: {
  project: Project;
  students: Classmate[];
  onClose: () => void;
  onForm: (members: Classmate[]) => void;
}): JSX.Element => {
  const [picked, setPicked] = useState<Classmate[]>([]);
  const [q, setQ] = useState('');
  const gs = project.mode.kind === 'group' ? project.mode.groupSize : { min: 2, max: 3 };
  // Identity by backend student id (names can collide); fall back to name only when
  // no id is present.
  const sameStudent = (a: Classmate, b: Classmate): boolean =>
    a.id != null && b.id != null ? a.id === b.id : a.name === b.name;
  const keyOf = (m: Classmate): string => (m.id != null ? String(m.id) : m.name);
  const toggle = (m: Classmate): void =>
    setPicked((arr) =>
      arr.find((x) => sameStudent(x, m))
        ? arr.filter((x) => !sameStudent(x, m))
        : arr.length + 1 < gs.max
          ? [...arr, m]
          : arr,
    );
  const size = picked.length + 1;
  const ok = size >= gs.min && size <= gs.max;
  const ql = q.trim().toLowerCase();
  const roster = students.filter((m) => !ql || m.name.toLowerCase().includes(ql));

  return (
    <Sheet onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <Text style={styles.serifTitle}>Form your group</Text>
        <Text style={styles.sheetBodyTight}>
          Pick {gs.min - 1}–{gs.max - 1} classmates (you&apos;re included). Size:{' '}
          <Text style={{ fontFamily: FONTS.sansBold, color: ok ? ST.success : T.ink }}>{size}</Text>{' '}
          / {gs.max}.
        </Text>
        <View style={styles.searchBox}>
          <Icon.search size={15} color={T.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search classmates…"
            placeholderTextColor={T.mutedSoft}
            style={styles.searchInput}
          />
          {q ? (
            <Touchable accessibilityLabel="Clear" onPress={() => setQ('')}>
              <Icon.x size={14} color={T.muted} />
            </Touchable>
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, gap: 4 }}>
        {roster.length === 0 ? (
          <Text style={styles.empty}>
            {q.trim()
              ? `No classmates match "${q.trim()}".`
              : 'No classmates are available to add right now.'}
          </Text>
        ) : (
          roster.map((m) => {
            const on = !!picked.find((x) => sameStudent(x, m));
            const full = !on && size >= gs.max;
            return (
              <Touchable
                key={keyOf(m)}
                accessibilityLabel={m.name}
                disabled={full}
                onPress={() => toggle(m)}
                style={[
                  styles.pickRow,
                  { backgroundColor: on ? PT.soft : 'transparent', opacity: full ? 0.45 : 1 },
                ]}
              >
                <Avatar initials={m.av} size={34} tone={colorForName(m.name)} />
                <Text style={styles.pickName}>{m.name}</Text>
                <View
                  style={[
                    styles.checkCircle,
                    { backgroundColor: on ? PT.solid : 'transparent', borderWidth: on ? 0 : 1.5 },
                  ]}
                >
                  {on ? <Icon.check size={13} color={inkOn(PT.solid)} /> : null}
                </View>
              </Touchable>
            );
          })
        )}
      </ScrollView>
      <View style={styles.sheetFooter}>
        <Touchable accessibilityLabel="Cancel" onPress={onClose} style={styles.outlineBtn}>
          <Text style={styles.outlineText}>Cancel</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Lock in group"
          disabled={!ok}
          onPress={() => ok && onForm(picked)}
          style={[styles.solidBtn, { opacity: ok ? 1 : 0.5 }]}
        >
          <Text style={styles.solidText}>Lock in group</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

export const MentorLogSheet = ({
  log,
  onClose,
}: {
  log: MentorLogEntry[];
  onClose: () => void;
}): JSX.Element => {
  const aMeta: Record<string, { l: string; c: string; s: string }> = {
    added: { l: 'Added', c: ST.success, s: ST.successSoft },
    changed: { l: 'Changed', c: ST.warning, s: ST.warningSoft },
    removed: { l: 'Removed', c: ST.danger, s: `${ST.danger}14` },
  };
  return (
    <Sheet onClose={onClose} maxHeightPct={80}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <Text style={styles.serifTitle}>Mentor change log</Text>
        <Text style={styles.sheetBodyTight}>Every add or change, and who made it</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18 }}>
        {log.length === 0 ? (
          <Text style={styles.empty}>No changes yet.</Text>
        ) : (
          log.map((e, i) => {
            const a = aMeta[e.action] ?? aMeta.changed!;
            return (
              <View key={i} style={[styles.logRow, i ? styles.logDivider : null]}>
                <Avatar
                  initials={e.by === 'You' ? 'You' : mIni(e.by)}
                  size={30}
                  tone={colorForName(e.by || 'You')}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.logHead}>
                    <Text style={styles.logBy}>{e.by || 'Someone'}</Text>
                    <View style={[styles.logTag, { backgroundColor: a.s }]}>
                      <Text style={[styles.logTagText, { color: a.c }]}>{a.l}</Text>
                    </View>
                    <Text style={styles.logAt}>{e.at}</Text>
                  </View>
                  <Text style={styles.logBody}>
                    {e.action === 'added' ? (
                      <>
                        Set mentor to <Text style={styles.logBold}>{e.toName}</Text>
                      </>
                    ) : e.action === 'removed' ? (
                      <>
                        Removed <Text style={styles.logBold}>{e.fromName}</Text>
                      </>
                    ) : (
                      <>
                        Changed from <Text style={styles.logBold}>{e.fromName}</Text> to{' '}
                        <Text style={styles.logBold}>{e.toName}</Text>
                      </>
                    )}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      <View style={styles.sheetFooter}>
        <Touchable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[styles.outlineBtn, { flex: 1 }]}
        >
          <Text style={styles.outlineTextInk}>Close</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

type MentorTab = 'pool' | 'college' | 'external';

export const MentorSheet = ({
  project,
  current,
  pool,
  faculties,
  mode,
  onClose,
  onChoose,
}: {
  project: Project;
  current: Mentor | null;
  pool: MentorPoolItem[];
  faculties: FacultyDir[];
  mode: MentorMode | null;
  onClose: () => void;
  onChoose: (m: Mentor | null) => void;
}): JSX.Element => {
  const allowed = mentorAllowed(mode);
  const tabs: [MentorTab, string][] = (
    [
      ['pool', 'Pool'],
      ['college', 'College'],
      ['external', 'External'],
    ] as [MentorTab, string][]
  ).filter(([k]) => allowed.includes(k));
  const initialTab: MentorTab =
    current && allowed.includes(current.source as MentorTab)
      ? (current.source as MentorTab)
      : (allowed[0] ?? 'college');
  const [tab, setTab] = useState<MentorTab>(initialTab);
  const [q, setQ] = useState('');
  const [ext, setExt] = useState({ name: '', role: '', org: '', email: '' });

  const title = current
    ? 'Change mentor'
    : mode === 'pool'
      ? 'Claim a mentor'
      : mode === 'student-sourced'
        ? 'Add your mentor'
        : 'Add a mentor';
  const choose = (m: Mentor | null): void => {
    onChoose(m);
    onClose();
  };
  const ql = q.trim().toLowerCase();
  const fac: FacultyDir[] = faculties.filter(
    (f) => !ql || `${f.name} ${f.dept} ${f.role}`.toLowerCase().includes(ql),
  );

  return (
    <Sheet onClose={onClose}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <Text style={styles.serifTitle}>{title}</Text>
        <Text style={styles.sheetBodyTight} numberOfLines={1}>
          {project.title}
        </Text>
        {mode === 'pool' ? (
          <View style={styles.modeHint}>
            <Icon.users size={13} color={PT.solid} style={{ marginTop: 1 }} />
            <Text style={styles.modeHintText}>
              Faculty published this pool — claim a slot with a mentor who still has space.
            </Text>
          </View>
        ) : null}
        {mode === 'student-sourced' ? (
          <View style={styles.modeHint}>
            <Icon.shield size={13} color={PT.solid} style={{ marginTop: 1 }} />
            <Text style={styles.modeHintText}>
              Bring your own mentor — any college faculty or an external expert. {project.from}{' '}
              reviews and approves them.
            </Text>
          </View>
        ) : null}
        {current ? (
          <View style={styles.currentBox}>
            <Icon.check size={13} color={PT.solid} />
            <Text style={styles.currentText} numberOfLines={1}>
              Current: <Text style={styles.logBold}>{current.name}</Text>
              {current.status === 'pending' ? ' · pending' : ''}
            </Text>
            {mode === 'pool' ? (
              <Touchable accessibilityLabel="Remove mentor" onPress={() => choose(null)}>
                <Text style={styles.removeText}>Remove</Text>
              </Touchable>
            ) : null}
          </View>
        ) : null}
        {tabs.length > 1 ? (
          <View style={styles.tabRow}>
            {tabs.map(([k, l]) => {
              const on = tab === k;
              return (
                <Touchable
                  key={k}
                  accessibilityLabel={l}
                  onPress={() => setTab(k)}
                  style={[styles.tab, on ? styles.tabOn : null]}
                >
                  <Text style={[styles.tabText, { color: on ? T.ink : T.muted }]}>{l}</Text>
                </Touchable>
              );
            })}
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 9, paddingBottom: 6 }}>
        {tab === 'pool'
          ? pool.map((m) => {
              const rem = m.capacity - m.taken;
              const cur = current?.poolId === m.id;
              const full = rem <= 0 && !cur;
              const pct = m.capacity > 0 ? Math.round((m.taken / m.capacity) * 100) : 100;
              return (
                <View key={m.id} style={[styles.poolCard, { opacity: full ? 0.55 : 1 }]}>
                  <View style={styles.poolTop}>
                    <Avatar initials={mIni(m.name)} size={36} tone={colorForName(m.name)} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.poolName}>{m.name}</Text>
                      <Text style={styles.poolRole}>
                        {m.role} · {m.dept}
                      </Text>
                    </View>
                    {cur ? (
                      <View style={[styles.tagPill, { backgroundColor: PT.soft }]}>
                        <Text style={[styles.tagPillText, { color: PT.ink }]}>Current</Text>
                      </View>
                    ) : full ? (
                      <View style={[styles.tagPill, { backgroundColor: `${ST.danger}14` }]}>
                        <Text style={[styles.tagPillText, { color: ST.danger }]}>Full</Text>
                      </View>
                    ) : (
                      <Touchable
                        accessibilityLabel={`Claim ${m.name}`}
                        onPress={() =>
                          choose({
                            name: m.name,
                            role: m.role,
                            affiliation: `${m.dept} · SASTRA`,
                            email: m.email,
                            source: 'pool',
                            poolId: m.id,
                          })
                        }
                        style={styles.claimBtn}
                      >
                        <Text style={styles.claimText}>Claim</Text>
                      </Touchable>
                    )}
                  </View>
                  <View style={styles.poolBarRow}>
                    <View style={{ flex: 1 }}>
                      <Bar
                        value={pct}
                        color={rem <= 0 ? ST.danger : rem <= 1 ? ST.warning : ST.success}
                        height={5}
                      />
                    </View>
                    <Text style={styles.poolCap}>
                      {m.taken}/{m.capacity} · {Math.max(0, rem)} left
                    </Text>
                  </View>
                </View>
              );
            })
          : null}

        {tab === 'college' ? (
          <>
            <View style={styles.searchBoxAlt}>
              <Icon.search size={15} color={T.muted} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search any faculty…"
                placeholderTextColor={T.mutedSoft}
                style={styles.searchInput}
              />
              {q ? (
                <Touchable accessibilityLabel="Clear" onPress={() => setQ('')}>
                  <Icon.x size={13} color={T.muted} />
                </Touchable>
              ) : null}
            </View>
            {fac.map((f) => (
              <View key={f.id} style={styles.facRow}>
                <Avatar initials={mIni(f.name)} size={32} tone={colorForName(f.name)} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.facName}>{f.name}</Text>
                  <Text style={styles.poolRole}>
                    {f.role} · {f.dept}
                  </Text>
                </View>
                <Touchable
                  accessibilityLabel={`Request ${f.name}`}
                  onPress={() =>
                    choose({
                      name: f.name,
                      role: f.role,
                      affiliation: `${f.dept} · SASTRA`,
                      email: f.email,
                      source: 'college',
                    })
                  }
                  style={styles.requestBtn}
                >
                  <Text style={styles.requestText}>Request</Text>
                </Touchable>
              </View>
            ))}
            {fac.length === 0 ? (
              <Text style={styles.empty}>
                {q.trim()
                  ? `No faculty match "${q.trim()}".`
                  : 'No college faculty are available right now.'}
              </Text>
            ) : null}
          </>
        ) : null}

        {tab === 'external' ? (
          <>
            <Text style={styles.extHint}>
              Add an external mentor — industry or another institution. {project.from} reviews them.
            </Text>
            {(
              [
                ['name', 'Full name', 'e.g. Dr. Ravi Subramanian'],
                ['role', 'Title / role', 'e.g. Principal Engineer'],
                ['org', 'Organisation', 'e.g. Acme Labs / IIT Madras'],
                ['email', 'Email', 'name@example.com'],
              ] as [keyof typeof ext, string, string][]
            ).map(([k, l, ph]) => (
              <View key={k} style={{ gap: 4 }}>
                <Text style={styles.fieldLabel}>
                  {l}
                  {k === 'name' || k === 'org' ? ' *' : ''}
                </Text>
                <TextInput
                  value={ext[k]}
                  onChangeText={(v) => setExt((x) => ({ ...x, [k]: v }))}
                  placeholder={ph}
                  placeholderTextColor={T.mutedSoft}
                  style={styles.fieldInput}
                />
              </View>
            ))}
            <Touchable
              accessibilityLabel="Add external mentor"
              disabled={!ext.name.trim() || !ext.org.trim()}
              onPress={() =>
                ext.name.trim() &&
                ext.org.trim() &&
                choose({
                  name: ext.name.trim(),
                  role: ext.role.trim() || 'External mentor',
                  affiliation: ext.org.trim(),
                  email: ext.email.trim(),
                  source: 'external',
                })
              }
              style={[
                styles.solidBtn,
                { marginTop: 2, opacity: ext.name.trim() && ext.org.trim() ? 1 : 0.45 },
              ]}
            >
              <Icon.plus size={15} color={inkOn(PT.solid)} />
              <Text style={styles.solidText}>Add external mentor</Text>
            </Touchable>
          </>
        ) : null}
      </ScrollView>
      <View style={styles.sheetFooter}>
        <Touchable
          accessibilityLabel="Cancel"
          onPress={onClose}
          style={[styles.outlineBtn, { flex: 1 }]}
        >
          <Text style={styles.outlineTextInk}>Cancel</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];
export const FilePreview = ({
  file,
  onClose,
  onToast,
}: {
  file: ProjFile;
  onClose: () => void;
  onToast: (m: string) => void;
}): JSX.Element => {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const isImg = IMG_EXT.includes(ext);
  return (
    <Sheet onClose={onClose} maxHeightPct={88}>
      <View style={styles.previewHead}>
        <View style={styles.previewIcon}>
          <Icon.docs size={16} color={PT.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.previewName} numberOfLines={1}>
            {file.name}
          </Text>
          <Text style={styles.previewMeta}>
            {(ext || 'file').toUpperCase()}
            {file.size ? ` · ${file.size}` : ''}
          </Text>
        </View>
        <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.previewClose}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18 }} style={{ backgroundColor: T.surfaceAlt }}>
        <View style={styles.previewBody}>
          {isImg ? (
            <View style={styles.previewImg}>
              <Icon.eye size={26} color={T.mutedSoft} />
              <Text style={styles.previewImgText}>Image preview</Text>
            </View>
          ) : (
            <View style={{ gap: 9 }}>
              {[0.95, 0.8, 0.88, 0.6, 0.92, 0.7, 0.84, 0.5].map((w, i) => (
                <View
                  key={i}
                  style={{
                    height: 9,
                    borderRadius: 5,
                    width: `${w * 100}%`,
                    backgroundColor: i === 0 ? PT.soft : T.lineSoft,
                  }}
                />
              ))}
            </View>
          )}
        </View>
        <Text style={styles.previewNote}>
          Preview only — open or download to see the full file.
        </Text>
      </ScrollView>
      <View style={styles.sheetFooter}>
        <Touchable
          accessibilityLabel="Close"
          onPress={onClose}
          style={[styles.outlineBtn, { flex: 1 }]}
        >
          <Text style={styles.outlineTextInk}>Close</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Download"
          onPress={() => {
            if (!file.uri) {
              onToast('File unavailable');
              return;
            }
            onToast(`Opening ${file.name}`);
            void Linking.openURL(file.uri).catch(() => onToast('Could not open this file'));
          }}
          style={[styles.solidBtn, { flex: 1.3 }]}
        >
          <Icon.arrowDown size={16} color={inkOn(PT.solid)} />
          <Text style={styles.solidText}>Download</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 8,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 20, color: T.ink },
  serifTitle: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink },
  sheetBody: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 20 },
  sheetBodyTight: { fontSize: 12.5, color: T.muted, marginTop: 4, lineHeight: 18 },
  modeHint: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 9 },
  modeHintText: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 18 },
  dangerIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  outlineBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  outlineText: { color: T.muted, fontSize: 14, fontFamily: FONTS.sansSemibold },
  outlineTextInk: { color: T.ink, fontSize: 14, fontFamily: FONTS.sansSemibold },
  dangerBtn: {
    flex: 1.2,
    height: 46,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { color: '#fff', fontSize: 14, fontFamily: FONTS.sansBold },
  noteArea: {
    minHeight: 76,
    marginTop: 13,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
    lineHeight: 20,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    marginTop: 11,
  },
  searchBoxAlt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  searchInput: { flex: 1, fontFamily: FONTS.sans, fontSize: 13, color: T.ink, padding: 0 },
  empty: { paddingVertical: 26, textAlign: 'center', fontSize: 13, color: T.mutedSoft },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
  },
  pickName: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  solidBtn: {
    flex: 1.3,
    height: 46,
    borderRadius: 12,
    backgroundColor: PT.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  solidText: { color: '#fff', fontSize: 14, fontFamily: FONTS.sansSemibold },
  logRow: { flexDirection: 'row', gap: 11, paddingVertical: 12 },
  logDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  logHead: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  logBy: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  logTag: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 5 },
  logTagText: { fontSize: 8.5, fontFamily: FONTS.monoBold, textTransform: 'uppercase' },
  logAt: { marginLeft: 'auto', fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  logBody: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 18 },
  logBold: { fontFamily: FONTS.sansBold, color: T.ink },
  currentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 11,
    backgroundColor: PT.soft,
    borderWidth: 1,
    borderColor: `${PT.solid}33`,
    borderRadius: 10,
    marginTop: 10,
  },
  currentText: { flex: 1, fontSize: 11.5, color: T.ink },
  removeText: { color: ST.danger, fontSize: 11, fontFamily: FONTS.sansBold },
  tabRow: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 3,
    gap: 2,
    marginTop: 11,
  },
  tab: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 8 },
  tabOn: { backgroundColor: T.surface },
  tabText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  poolCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 11,
  },
  poolTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  poolName: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  poolRole: { fontSize: 11, color: T.mutedSoft },
  poolBarRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9 },
  poolCap: { fontSize: 10, fontFamily: FONTS.mono, color: T.muted },
  tagPill: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999 },
  tagPillText: { fontSize: 9, fontFamily: FONTS.monoBold, textTransform: 'uppercase' },
  claimBtn: {
    height: 31,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: PT.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimText: { color: '#fff', fontSize: 12, fontFamily: FONTS.sansSemibold },
  facRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 10,
  },
  facName: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  requestBtn: {
    height: 31,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: PT.solid,
    backgroundColor: PT.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestText: { color: PT.ink, fontSize: 12, fontFamily: FONTS.sansSemibold },
  extHint: { fontSize: 11.5, color: T.muted, lineHeight: 18 },
  fieldLabel: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: T.ink },
  fieldInput: {
    height: 38,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.ink,
    backgroundColor: T.bg,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  previewIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: PT.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  previewMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  previewClose: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBody: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    minHeight: 230,
    padding: 22,
    justifyContent: 'center',
  },
  previewImg: { minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 8 },
  previewImgText: { fontSize: 12, fontFamily: FONTS.mono, color: T.mutedSoft },
  previewNote: {
    marginTop: 10,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    lineHeight: 17,
  },
});
