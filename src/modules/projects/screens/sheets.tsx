// Bottom-sheet modals for Projects: group formation, decline invite, confirm,
// mentor select, mentor log, file preview. All pure-JS Modals — iOS + Android.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Image,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import Pdf from 'react-native-pdf';
import { WebView } from 'react-native-webview';

import { Loader, LoaderHost, Touchable } from '@core/components';
import { BRAND_NAME } from '@core/config/brandStrings';
import { downloadToDevice } from '@core/utils';

import { Avatar, Bar } from '../components';
import { hasPendingNomination, mentorAllowed, mIni } from '../data/projects';
import { attachmentHeaders } from '../services/projectsApi';
import { Icon } from '../Icons';
import { colorForName, FONTS, inkOn, PT, ST, T } from '../theme';

// College label for a claimed member's affiliation — from the ACTIVE brand (not hardcoded), so a
// non-SASTRA brand shows its own college name. BRAND_NAME is the plain brand name (any ".ai"
// AI-branding suffix stripped) so a college label never reads "Edwisely.ai".
const COLLEGE = BRAND_NAME;
import type {
  Classmate,
  FacultyDir,
  Mentor,
  MentorLogEntry,
  MentorMode,
  MentorPoolItem,
  PendingInvite,
  ProjFile,
  Project,
} from '../types';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const Sheet = ({
  visible,
  onClose,
  children,
  maxHeightPct = 86,
  noKeyboardDismiss = false,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  maxHeightPct?: number;
  /** Skip the tap-to-dismiss-keyboard wrapper. Set on sheets with no text inputs whose
   *  body is a ScrollView — that wrapper otherwise swallows the list's scroll gesture. */
  noKeyboardDismiss?: boolean;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  // Stay mounted through the close animation so the slide-OUT actually plays. A
  // conditionally-rendered native Modal snaps shut on unmount; here `visible` drives a
  // custom slide + backdrop fade, and we only unmount once the close finishes.
  const [mounted, setMounted] = useState(visible);

  // Tap-outside / hardware-back closes the sheet. Dismiss the keyboard first so it
  // retracts together with the downward slide instead of animating against it.
  const close = (): void => {
    Keyboard.dismiss();
    onClose();
  };

  // Keyboard handling is MANUAL on both platforms so the sheet behaves identically:
  // track the keyboard height and absorb it as the sheet's own paddingBottom (see `body`).
  // KeyboardAvoidingView is deliberately not used — on Android a native Modal's window
  // doesn't resize for the keyboard so KAV can't lift the sheet at all, and on iOS its
  // `padding` behaviour shrinks the OVERLAY, which detaches the sheet from the bottom
  // edge. Only the event names differ: iOS emits Will* (in step with its animation),
  // Android only fires Did* reliably.
  const [kbHeight, setKbHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKbHeight(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      translateY.setValue(SCREEN_HEIGHT);
      backdrop.setValue(0);
      setMounted(true);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Keyboard.dismiss();
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // The animated sheet panel. Wrapped in a tap-to-dismiss-keyboard layer below, unless
  // noKeyboardDismiss is set (so a ScrollView body can scroll instead of being swallowed).
  const body = (
    <Animated.View
      style={[
        styles.sheet,
        {
          // The keyboard is absorbed as paddingBottom, NOT marginBottom — identical on iOS
          // and Android. The sheet stays welded to the bottom edge so its own surface fills
          // the strip the keyboard sits over; a marginBottom detached it and left that strip
          // covered only by the 50% dim, through which the page behind stayed readable
          // (#012 / #018). maxHeight caps the panel so the footer buttons are never clipped.
          maxHeight: kbHeight > 0 ? SCREEN_HEIGHT - insets.top - 12 : `${maxHeightPct}%`,
          // Now that the Modal window is full-screen, the sheet itself must clear the
          // gesture bar. react-native-safe-area-context can report 0 insets inside a Modal
          // on Android, so floor it there rather than letting content sit under the pill.
          paddingBottom:
            kbHeight > 0
              ? kbHeight + 10
              : Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 0),
          transform: [{ translateY }],
        },
      ]}
    >
      <View style={styles.handle} />
      {children}
    </Animated.View>
  );

  return (
    // Custom-animated (animationType="none"): the Animated values below drive the slide +
    // backdrop fade in BOTH directions, so closing plays a real slide-down instead of the
    // snap a conditionally-rendered native Modal would give. Tap-to-close only — no drag.
    // statusBarTranslucent zeroes the Modal window's TOP inset (RN 0.76 implements it as
    // exactly that — see WindowUtil.setStatusBarTranslucency), so the dim reaches under the
    // status bar. There is no equivalent for the BOTTOM inset on this RN version
    // (`navigationBarTranslucent` landed in 0.77), which is why a strip at the navigation
    // bar can still show the edge-to-edge activity behind — see #012 / #018.
    // No-op on iOS, where the modal is already full-screen.
    <Modal
      transparent
      statusBarTranslucent
      visible={mounted}
      animationType="none"
      onRequestClose={close}
    >
      {/* Dim backdrop is its OWN full-screen layer, independent of the overlay. Previously
          a KeyboardAvoidingView was the dim layer, so when the keyboard closed it re-grew
          and, for a frame, the just-vacated keyboard strip showed the page behind (the
          Android close flicker). Keeping the backdrop full-screen removes that. */}
      <Animated.View style={[styles.dim, { opacity: backdrop }]} pointerEvents="none" />
      {/* Plain View: the keyboard is handled by the sheet's own paddingBottom on BOTH
          platforms, so nothing here may resize with the keyboard. */}
      <View style={styles.overlay}>
        <Touchable accessibilityLabel="Close" onPress={close} style={StyleSheet.absoluteFill}>
          <View />
        </Touchable>
        {/* Tap a non-interactive area to dismiss the keyboard (sheets WITH inputs). A
            ScrollView-only sheet passes noKeyboardDismiss to skip this wrapper — it
            otherwise swallows the list's scroll gesture. */}
        {noKeyboardDismiss ? (
          body
        ) : (
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            {body}
          </TouchableWithoutFeedback>
        )}
      </View>
      {/* A LoaderHost inside the sheet's native Modal so the global blocking loader
          (showLoader/hideLoader) paints ABOVE an open sheet — the app-root host renders
          below native Modals, so without this the loader would hide behind the sheet. */}
      <LoaderHost />
    </Modal>
  );
};

export const ConfirmSheet = ({
  visible,
  title,
  body,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}): JSX.Element => (
  <Sheet visible={visible} onClose={onClose} maxHeightPct={60}>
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

const DECLINE_NOTE_MAX = 240;

export const DeclineSheet = ({
  visible,
  invite,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  /** The specific invitation being declined (several can be pending at once — #89). */
  invite: PendingInvite | null;
  onClose: () => void;
  /** Receives the (trimmed) decline note so it can be sent to the backend. */
  onConfirm: (note: string) => void;
}): JSX.Element => {
  const [note, setNote] = useState('');
  // The sheet now stays mounted between opens; clear the note each time it reopens so a
  // half-typed-then-dismissed note doesn't linger.
  useEffect(() => {
    if (visible) setNote('');
  }, [visible]);
  const inv = invite;
  return (
    <Sheet visible={visible} onClose={onClose} maxHeightPct={62}>
      <View style={{ padding: 20 }}>
        <Text style={styles.sheetTitle}>
          Decline {inv ? inv.from.split(' ')[0] : 'this'} invite?
        </Text>
        <Text style={styles.sheetBody}>
          Optionally add a short note — they&apos;ll see it and can invite someone else.
        </Text>
        <TextInput
          value={note}
          onChangeText={(v) => setNote(v.slice(0, DECLINE_NOTE_MAX))}
          multiline
          maxLength={DECLINE_NOTE_MAX}
          placeholder="e.g. Thanks! I've already teamed up with others."
          placeholderTextColor={T.mutedSoft}
          textAlignVertical="top"
          // Bounded height (scrolls internally past the cap) so a long note can't grow
          // the field and push "Keep / Decline" off-screen under the keyboard.
          style={styles.noteArea}
        />
        <View style={styles.btnRow}>
          <Touchable accessibilityLabel="Keep invite" onPress={onClose} style={styles.outlineBtn}>
            <Text style={styles.outlineTextInk}>Keep invite</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Decline invite"
            onPress={() => onConfirm(note.trim())}
            style={styles.dangerBtn}
          >
            <Text style={styles.dangerText}>Decline invite</Text>
          </Touchable>
        </View>
      </View>
    </Sheet>
  );
};

const NAME_MIN = 3;
const NAME_MAX = 40;

export const GroupModal = ({
  visible,
  project,
  students,
  mode = 'create',
  existingCount = 0,
  loading = false,
  failed = false,
  onRetry,
  onClose,
  onForm,
}: {
  visible: boolean;
  project: Project;
  students: Classmate[];
  /** Roster still loading (no data yet) — show a loader, NOT "No classmates are
   *  available", which is what flashed before the fetch landed (#93). */
  loading?: boolean;
  /** Roster fetch failed — say so (with Retry) rather than claiming nobody exists. */
  failed?: boolean;
  onRetry?: () => void;
  /** 'create' = form a new group (team name required); 'invite' = add to an existing
   *  group (no team name; fills the remaining slots). */
  mode?: 'create' | 'invite';
  /** Current member count — used in 'invite' mode to compute remaining slots. */
  existingCount?: number;
  onClose: () => void;
  onForm: (members: Classmate[], teamName: string) => void;
}): JSX.Element => {
  const invite = mode === 'invite';
  const [picked, setPicked] = useState<Classmate[]>([]);
  const [q, setQ] = useState('');
  const [teamName, setTeamName] = useState('');
  const nameRef = useRef<TextInput>(null);
  // Flipped on when the user taps a still-disabled "Lock in group" — makes the group-name
  // error show even while the field is empty, so it's clear WHY the button is disabled.
  const [attempted, setAttempted] = useState(false);
  // The sheet stays mounted between opens; reset the selection/search/name each time it
  // reopens so it starts fresh (matching the old mount-per-open behaviour).
  useEffect(() => {
    if (visible) {
      setPicked([]);
      setQ('');
      setTeamName('');
      setAttempted(false);
    }
  }, [visible]);
  const gs = project.mode.kind === 'group' ? project.mode.groupSize : { min: 2, max: 3 };
  // Team size before this selection: 1 (just you) when creating, or the current roster
  // when inviting more into an existing group.
  const base = invite ? existingCount : 1;
  // Identity by backend student id (names can collide); fall back to name only when
  // no id is present.
  const sameStudent = (a: Classmate, b: Classmate): boolean =>
    a.id != null && b.id != null ? a.id === b.id : a.name === b.name;
  const keyOf = (m: Classmate): string => (m.id != null ? String(m.id) : m.name);
  const toggle = (m: Classmate): void =>
    setPicked((arr) =>
      arr.find((x) => sameStudent(x, m))
        ? arr.filter((x) => !sameStudent(x, m))
        : base + arr.length < gs.max
          ? [...arr, m]
          : arr,
    );
  const size = base + picked.length;
  // Group-name validation (create mode): non-empty, within a sensible length range.
  const nameTrim = teamName.trim();
  const nameValid = nameTrim.length >= NAME_MIN && nameTrim.length <= NAME_MAX;
  const nameError =
    !invite && (nameTrim.length > 0 || attempted) && !nameValid
      ? `Group name must be ${NAME_MIN}–${NAME_MAX} characters.`
      : '';
  // Create: a valid group name AND the total size in range.
  // Invite: pick at least one, without exceeding the max team size.
  const ok = invite
    ? picked.length >= 1 && size <= gs.max
    : size >= gs.min && size <= gs.max && nameValid;
  const ql = q.trim().toLowerCase();
  const roster = students.filter(
    (m) => !ql || m.name.toLowerCase().includes(ql) || (m.roll ?? '').toLowerCase().includes(ql),
  );
  const pendingCount = students.filter((m) => m.pending).length;

  return (
    // noKeyboardDismiss: Sheet's blanket tap-to-dismiss wrapper would sit UNDER the roster,
    // and a drag starting on a disabled row (pointerEvents="none", so the touch passes
    // through) reached that wrapper instead of the ScrollView — the list then refused to
    // scroll at all. Tap-to-dismiss is re-attached below around the header only, and the
    // roster keeps keyboardDismissMode="interactive" so dragging it still closes the
    // keyboard.
    <Sheet visible={visible} onClose={onClose} noKeyboardDismiss>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <Text style={styles.serifTitle}>
            {invite ? 'Invite to your group' : 'Form your group'}
          </Text>
          {/* The running "Size: n / max" counter was dropped: it counted the TOTAL team
              (you included) while the "pick n–n classmates" number counts only the people
              still to add, and having both on one line made the max team size ambiguous
              (#013). The footer button already gates on the same limits. */}
          {invite ? (
            <Text style={styles.sheetBodyTight}>
              Invite up to {gs.max - existingCount} more classmate
              {gs.max - existingCount === 1 ? '' : 's'}.
            </Text>
          ) : (
            <Text style={styles.sheetBodyTight}>
              Pick {gs.min - 1}–{gs.max - 1} classmates (you&apos;re included).
            </Text>
          )}
          {invite ? null : (
            <>
              <TextInput
                ref={nameRef}
                value={teamName}
                // Allow only letters, numbers and spaces (strip anything else as typed),
                // capped at NAME_MAX characters.
                onChangeText={(v) =>
                  setTeamName(v.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, NAME_MAX))
                }
                placeholder={`Group name (${NAME_MIN}–${NAME_MAX} characters)`}
                placeholderTextColor={T.mutedSoft}
                maxLength={NAME_MAX}
                style={styles.nameInput}
              />
              {nameError ? <Text style={styles.nameError}>{nameError}</Text> : null}
            </>
          )}
          <View style={styles.searchBox}>
            <Icon.search size={15} color={T.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search by name or roll number…"
              placeholderTextColor={T.mutedSoft}
              style={styles.searchInput}
            />
            {q ? (
              <Touchable accessibilityLabel="Clear" onPress={() => setQ('')}>
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            ) : null}
          </View>
          {pendingCount > 0 ? (
            <View style={styles.pendingBanner}>
              <Icon.clock size={15} color={ST.warning} style={{ marginTop: 1 }} />
              <Text style={styles.pendingBannerText}>
                <Text style={{ fontFamily: FONTS.sansBold }}>{pendingCount}</Text> classmate
                {pendingCount === 1 ? '' : 's'} already {pendingCount === 1 ? 'has' : 'have'} a
                pending invite — they can be invited again once it&apos;s accepted or declined.
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableWithoutFeedback>
      <ScrollView
        // flexShrink lets the roster shrink when the keyboard reduces the sheet's height,
        // so the footer buttons stay pinned above the keyboard instead of being clipped.
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 14, gap: 4 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {loading ? (
          <View style={styles.rosterLoading}>
            <Loader />
          </View>
        ) : failed && students.length === 0 ? (
          <View style={styles.rosterLoading}>
            <Text style={styles.empty}>Couldn&apos;t load your classmates.</Text>
            {onRetry ? (
              <Touchable accessibilityLabel="Retry" onPress={onRetry} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </Touchable>
            ) : null}
          </View>
        ) : roster.length === 0 ? (
          <Text style={styles.empty}>
            {q.trim()
              ? `No classmates match "${q.trim()}".`
              : 'No classmates are available to add right now.'}
          </Text>
        ) : (
          roster.map((m) => {
            const on = !!picked.find((x) => sameStudent(x, m));
            // IN_GROUP and already-INVITE_PENDING students are shown but can't be picked
            // (the backend rejects re-inviting someone with an outstanding invite — which
            // is what made the old "you can still invite them" guidance misleading). The
            // rest disable once the team is full.
            const disabled = m.inGroup || m.pending || (!on && size >= gs.max);
            const tag = m.pending ? 'Invite pending' : m.inGroup ? 'In a group' : '';
            const rowStyle = [
              styles.pickRow,
              { backgroundColor: on ? PT.soft : 'transparent', opacity: disabled ? 0.45 : 1 },
            ];
            const rowContent = (
              <>
                {/* One tone for every classmate (ISS_37) — a per-name colour made the list
                    look inconsistent while picking, as if some rows meant something else. */}
                <Avatar initials={m.av} size={34} tone={PT} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.pickName} numberOfLines={1}>
                    {m.name}
                  </Text>
                  {m.roll || tag ? (
                    <Text style={styles.pickSub} numberOfLines={1}>
                      {m.roll}
                      {tag ? `${m.roll ? ' · ' : ''}${tag}` : ''}
                    </Text>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.checkCircle,
                    { backgroundColor: on ? PT.solid : 'transparent', borderWidth: on ? 0 : 1.5 },
                  ]}
                >
                  {on ? <Icon.check size={13} color={inkOn(PT.solid)} /> : null}
                </View>
              </>
            );
            // A disabled Pressable traps the touch and blocks the ScrollView's scroll
            // gesture, so a drag starting on a pending/in-group row wouldn't scroll. Render
            // disabled rows as a pointerEvents="none" View so the drag falls through to the
            // ScrollView and the list scrolls from anywhere (enabled or disabled rows).
            return disabled ? (
              <View key={keyOf(m)} style={rowStyle} pointerEvents="none">
                {rowContent}
              </View>
            ) : (
              <Touchable
                key={keyOf(m)}
                accessibilityLabel={m.name}
                onPress={() => toggle(m)}
                style={rowStyle}
              >
                {rowContent}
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
          onPress={() => {
            if (ok) {
              onForm(picked, invite ? '' : teamName.trim());
              return;
            }
            // Make WHY it's still disabled obvious: if the group name is the blocker,
            // surface the error and focus the field (member count shows via the counter).
            if (!invite && !nameValid) {
              setAttempted(true);
              nameRef.current?.focus();
            }
          }}
          style={[styles.solidBtn, { opacity: ok ? 1 : 0.5 }]}
        >
          <Text style={styles.solidText}>{invite ? 'Send invites' : 'Lock in group'}</Text>
        </Touchable>
      </View>
    </Sheet>
  );
};

export const MentorLogSheet = ({
  visible,
  log,
  onClose,
}: {
  visible: boolean;
  log: MentorLogEntry[];
  onClose: () => void;
}): JSX.Element => {
  const aMeta: Record<string, { l: string; c: string; s: string }> = {
    added: { l: 'Added', c: ST.success, s: ST.successSoft },
    changed: { l: 'Changed', c: ST.warning, s: ST.warningSoft },
    removed: { l: 'Removed', c: ST.danger, s: `${ST.danger}14` },
  };
  return (
    <Sheet visible={visible} onClose={onClose} maxHeightPct={80} noKeyboardDismiss>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <Text style={styles.serifTitle}>Mentor change log</Text>
        <Text style={styles.sheetBodyTight}>Every add or change, and who made it</Text>
      </View>
      <ScrollView
        // Static height = 5 rows (~64pt each) from the start; the list scrolls once there
        // is a 6th entry.
        style={{ height: 5 * 64 }}
        contentContainerStyle={{ paddingHorizontal: 18 }}
        // The Sheet wraps its whole body in a keyboard-dismiss TouchableWithoutFeedback.
        // Without keyboardShouldPersistTaps the ScrollView yields the drag to that wrapper
        // and won't scroll — the roster list scrolls precisely because it sets this.
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator
      >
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
  visible,
  project,
  current,
  pool,
  faculties,
  mode,
  onClose,
  onChoose,
}: {
  visible: boolean;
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
  // Editing an existing student-sourced nomination (vs. adding a brand-new mentor). In edit
  // mode the sheet is a single PREFILLED form — no tab switcher, no picker / "Add" list —
  // matching web's inline nomination edit (PRJ_STU_030).
  // A mentor carried over from Direct mapping (source 'mapped', ISS_27) isn't the student's
  // nomination — there's nothing of theirs to edit, so they get the full Change flow instead.
  const editing = !!current && mode === 'student-sourced' && current.source !== 'mapped';
  const activeTab: MentorTab = editing ? 'external' : tab;
  // Name and Organisation are both marked required (*) — enforce exactly that in add AND
  // edit mode. Edit used to accept a blank organisation, so the "*" was a lie (#32).
  const okExt = !!ext.name.trim() && !!ext.org.trim();
  // Keyboard (#31): the sheet shrinks above the keyboard, but a focused field lower in the
  // form stayed hidden behind it (a ScrollView doesn't auto-reveal the focused input inside
  // a Modal). Track each field's offset and scroll it into view once the keyboard settles.
  const formScroll = useRef<ScrollView>(null);
  const fieldY = useRef<Record<string, number>>({});
  const revealField = (k: string): void => {
    setTimeout(() => {
      const y = fieldY.current[k];
      if (y != null) formScroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }, 280);
  };
  // The sheet stays mounted between opens; reset the tab/search each time it reopens, and
  // seed the form: prefilled from the current mentor when editing, else blank.
  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      setQ('');
      setExt(
        current && mode === 'student-sourced'
          ? {
              // Skip the 'Nominated mentor' placeholder role so the Title field starts empty
              // (as web does) rather than echoing a synthetic label.
              name: current.name && current.name !== 'Nominated mentor' ? current.name : '',
              role: current.role && current.role !== 'Nominated mentor' ? current.role : '',
              org: current.affiliation ?? '',
              email: current.email ?? '',
            }
          : { name: '', role: '', org: '', email: '' },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const title = editing ? 'Edit mentor' : current ? 'Change mentor' : 'Add a mentor';
  const choose = (m: Mentor | null): void => {
    onChoose(m);
    onClose();
  };
  const ql = q.trim().toLowerCase();
  const fac: FacultyDir[] = faculties.filter(
    (f) => !ql || `${f.name} ${f.dept} ${f.role}`.toLowerCase().includes(ql),
  );

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        {/* Web header: the project name sits above the title. */}
        <Text style={styles.sheetProject} numberOfLines={1}>
          {project.title}
        </Text>
        <Text style={styles.sheetMentorTitle}>{title}</Text>
        {mode === 'pool' ? (
          <View style={styles.modeHint}>
            <Icon.users size={13} color={PT.solid} style={{ marginTop: 1 }} />
            <Text style={styles.modeHintText}>
              Faculty published this pool — claim a slot with a mentor who still has space.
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
        {tabs.length > 1 && !editing ? (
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
                  <Text style={[styles.tabText, { color: on ? PT.ink : T.muted }]}>{l}</Text>
                </Touchable>
              );
            })}
          </View>
        ) : null}
      </View>

      {/* No automaticallyAdjustKeyboardInsets here: the sheet's KeyboardAvoidingView already
          lifts the form above the keyboard on both platforms. Adding the ScrollView's own
          keyboard inset double-counted on iOS and made the content over-scroll upward on
          focus (Android was unaffected because that prop is iOS-only). */}
      <ScrollView
        ref={formScroll}
        // flexShrink so the form shrinks under the keyboard and the footer stays visible.
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 9, paddingBottom: 6 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {activeTab === 'pool' ? (
          pool.length === 0 ? (
            <Text style={styles.empty}>No mentors are available in the pool for this project.</Text>
          ) : (
            pool.map((m) => {
              const rem = m.capacity - m.taken;
              const cur = current?.poolId === m.id;
              // openEnded: no slot numbers, but the backend says this mentor isn't full.
              const full = !m.openEnded && rem <= 0 && !cur;
              const pct = m.capacity > 0 ? Math.round((m.taken / m.capacity) * 100) : 100;
              return (
                <View key={m.id} style={[styles.poolCard, { opacity: full ? 0.55 : 1 }]}>
                  <View style={styles.poolTop}>
                    <Avatar initials={mIni(m.name)} size={36} tone={colorForName(m.name)} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.poolName}>{m.name}</Text>
                      {/* Join on the separator so a mentor with no affiliation renders
                          "Faculty mentor", not "Faculty mentor ·". */}
                      <Text style={styles.poolRole}>
                        {[m.role, m.dept].filter((v) => v?.trim()).join(' · ')}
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
                            affiliation: m.dept || COLLEGE,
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
                  {m.openEnded ? (
                    <Text style={[styles.poolCap, { marginTop: 8 }]}>Slots available</Text>
                  ) : (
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
                  )}
                </View>
              );
            })
          )
        ) : null}

        {activeTab === 'college' ? (
          <>
            <Text style={styles.extHint}>
              Request any faculty in the college — no capacity limit here.
            </Text>
            <View style={styles.searchBoxAlt}>
              <Icon.search size={15} color={T.muted} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search by name…"
                placeholderTextColor={T.mutedSoft}
                style={styles.searchInput}
              />
              {q ? (
                <Touchable accessibilityLabel="Clear" onPress={() => setQ('')}>
                  <Icon.x size={13} color={T.muted} />
                </Touchable>
              ) : null}
            </View>
            {fac.map((f) => {
              const requested = hasPendingNomination(project, {
                name: f.name,
                email: f.email,
                collegeAccountId: f.id,
              });
              return (
                <View key={f.id} style={styles.facRow}>
                  <Avatar initials={mIni(f.name)} size={32} tone={colorForName(f.name)} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.facName}>{f.name}</Text>
                    {/* The V3 list has no department, so join only the parts present —
                      never a dangling "Faculty ·". */}
                    <Text style={styles.poolRole}>
                      {[f.role, f.dept].filter((v) => v?.trim()).join(' · ')}
                    </Text>
                  </View>
                  {requested ? (
                    // Already asked and awaiting faculty approval — no second request (ISS_129).
                    <View style={[styles.requestBtn, styles.requestBtnDone]}>
                      <Text style={[styles.requestText, { color: T.muted }]}>Requested</Text>
                    </View>
                  ) : (
                    <Touchable
                      accessibilityLabel={`Request ${f.name}`}
                      onPress={() =>
                        choose({
                          name: f.name,
                          role: f.role,
                          affiliation: [f.dept, COLLEGE].filter((v) => v?.trim()).join(' · '),
                          email: f.email,
                          source: 'college',
                          // college_account_id for nominate_mentor, so the request links to
                          // the actual faculty account (API contract).
                          poolId: f.id,
                        })
                      }
                      style={styles.requestBtn}
                    >
                      <Text style={styles.requestText}>Request</Text>
                    </Touchable>
                  )}
                </View>
              );
            })}
            {fac.length === 0 ? (
              <Text style={styles.empty}>
                {q.trim()
                  ? `No faculty match "${q.trim()}".`
                  : 'No college faculty are available right now.'}
              </Text>
            ) : null}
          </>
        ) : null}

        {activeTab === 'external' ? (
          <>
            <Text style={styles.extHint}>
              {editing
                ? `Edit your mentor request. ${project.from} reviews it.`
                : `Add an external mentor — industry or another institution. ${project.from} reviews them.`}
            </Text>
            {(
              [
                ['name', 'Full name', 'e.g. Dr. Ravi Subramanian'],
                ['role', 'Title / role', 'e.g. Principal Engineer'],
                ['org', 'Organisation', 'e.g. Acme Labs / IIT Madras'],
                ['email', 'Email', 'name@example.com'],
              ] as [keyof typeof ext, string, string][]
            ).map(([k, l, ph]) => (
              <View
                key={k}
                style={{ gap: 4 }}
                onLayout={(e) => {
                  fieldY.current[k] = e.nativeEvent.layout.y;
                }}
              >
                <Text style={styles.fieldLabel}>
                  {l}
                  {k === 'name' || k === 'org' ? ' *' : ''}
                </Text>
                <TextInput
                  value={ext[k]}
                  onChangeText={(v) => setExt((x) => ({ ...x, [k]: v }))}
                  onFocus={() => revealField(k)}
                  placeholder={ph}
                  placeholderTextColor={T.mutedSoft}
                  keyboardType={k === 'email' ? 'email-address' : 'default'}
                  autoCapitalize={k === 'email' ? 'none' : 'sentences'}
                  style={styles.fieldInput}
                />
              </View>
            ))}
            <Touchable
              accessibilityLabel={editing ? 'Save mentor' : 'Add external mentor'}
              disabled={!okExt}
              onPress={() =>
                okExt &&
                choose({
                  name: ext.name.trim(),
                  role: ext.role.trim() || 'External mentor',
                  affiliation: ext.org.trim(),
                  email: ext.email.trim(),
                  source: 'external',
                })
              }
              style={[styles.solidBtn, { marginTop: 2, opacity: okExt ? 1 : 0.45 }]}
            >
              {editing ? (
                <Icon.check size={15} color={inkOn(PT.solid)} />
              ) : (
                <Icon.plus size={15} color={inkOn(PT.solid)} />
              )}
              <Text style={styles.solidText}>
                {editing ? 'Save changes' : 'Add external mentor'}
              </Text>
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

// Viewer coverage mirrors the faculty "Accepted submission formats" list: PDF · PPT/PPTX ·
// JPG/JPEG/PNG/GIF/BMP/TIFF/WEBP · XLS/XLSX/CSV · DOC/DOCX/ODT/RTF/TXT ·
// MP4/AVI/MOV/WMV/MKV/FLV/WEBM · ZIP · C/CPP/JAVA/PY/JS/TS/IPYNB.
const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'];
// ⚠️ PLATFORM: TIFF decodes natively on iOS only — Android's image decoder (and WebView)
// can't read it, so Android shows a remote TIFF through Google's viewer instead.
const TIFF_EXT = ['tif', 'tiff'];
// Office-family documents → Google's embedded viewer (they need a remote converter).
const OFFICE_EXT = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'ods', 'odp', 'rtf'];
// Archives can't be previewed — the viewer says so and offers Download.
const ARCHIVE_EXT = ['zip', 'rar', '7z', 'tar', 'gz'];
// Rendered natively as monospace text (#82) — a WebView reflowed source files into one
// unformatted blob, or offered them as a download, because S3 serves them as octet-stream.
const TEXT_EXT = (
  'txt md csv log json xml yml yaml ini java kt py c h cpp hpp cc cs js jsx ts tsx go rb php ' +
  'swift sql sh html css scss r dart rs scala pl ipynb'
).split(' ');
// Played with the native player (#85) — the WebView fallback couldn't open videos.
// ⚠️ PLATFORM: codec support differs. iOS (AVPlayer) plays MP4/MOV/M4V only; Android
// (ExoPlayer) also plays MKV/WEBM/FLV/3GP. AVI and WMV often can't be decoded on-device —
// any format the device can't play falls back to a "download to watch" message (DocVideo).
const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm', '3gp', 'mkv', 'avi', 'wmv', 'flv'];
const TEXT_MAX_CHARS = 300_000;
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  webp: 'image/webp',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  zip: 'application/zip',
};
type Headers = Record<string, string> | undefined;
const isRemote = (u: string): boolean => /^https?:\/\//i.test(u);

const PreviewError = (): JSX.Element => (
  <View style={styles.previewError}>
    <Text style={styles.previewErrorTitle}>Couldn&apos;t load the preview</Text>
    <Text style={styles.previewNote}>Check your connection, or download the file to view it.</Text>
  </View>
);
/**
 * Document preview WebView with its own loading overlay + resilient error handling.
 * The Google embedded viewer occasionally fails (net::ERR_FAILED / rate-limit), so we
 * auto-retry a couple of times (remount via `key`) before showing a clean fallback
 * instead of the raw WebView error page. `showRetry` adds a manual Retry button (used
 * in the full-screen viewer, where the WebView is interactive).
 */
const DocWebView = ({
  uri,
  loading,
  showRetry = false,
  headers,
}: {
  uri: string;
  loading: ReactNode;
  showRetry?: boolean;
  /** Auth for an attachment served from our API host (see attachmentHeaders). */
  headers?: Headers;
}): JSX.Element => {
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Stable source object — an inline `{ uri }` reloads the WebView on every parent render.
  const source = useMemo(() => (headers ? { uri, headers } : { uri }), [uri, headers]);
  const again = (): void => {
    setFailed(false);
    setDone(false);
    setAttempt((a) => a + 1);
  };
  if (failed) {
    return (
      <View style={styles.previewError}>
        <Text style={styles.previewErrorTitle}>Couldn&apos;t load the preview</Text>
        <Text style={styles.previewNote}>
          Check your connection, or download the file to view it.
        </Text>
        {showRetry ? (
          <Touchable accessibilityLabel="Retry" onPress={again} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Touchable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <WebView
        key={attempt}
        source={source}
        originWhitelist={['*']}
        onLoadEnd={() => setDone(true)}
        onError={() => (attempt < 2 ? again() : setFailed(true))}
        style={{ flex: 1, backgroundColor: T.surfaceAlt, opacity: done ? 1 : 0 }}
      />
      {done ? null : <View style={StyleSheet.absoluteFill}>{loading}</View>}
    </View>
  );
};

/** A safe local filename for the cached remote PDF (strip query + odd chars). */
const pdfCacheName = (u: string): string =>
  'pr-preview-' +
  (((u.split('?')[0] ?? '').split('/').pop() || 'file').replace(/[^\w.-]+/g, '_') || 'file.pdf');

/**
 * Native, IN-APP PDF preview (react-native-pdf) — replaces the Google gview WebView for
 * PDFs so the file is rendered on-device instead of streamed to Google (which blanked out
 * whenever the presigned S3 URL couldn't be fetched — #007). A remote PDF is downloaded to
 * cache first (fast, and sidesteps the S3 content-type issue that made a direct WebView
 * load render raw bytes); a local file:// renders straight through. Office docs still use
 * DocWebView/gview — those genuinely need a remote converter — and images never came here.
 * Mirrors the proven subjective/FileViewer setup.
 */
const DocPdf = ({
  uri,
  loading,
  interactive = true,
  onFail,
  headers,
}: {
  uri: string;
  loading: ReactNode;
  /** false for the non-interactive thumbnail card (parent sets pointerEvents="none"). */
  interactive?: boolean;
  onFail?: () => void;
  headers?: Headers;
}): JSX.Element => {
  const remote = /^https?:\/\//i.test(uri);
  const [local, setLocal] = useState<string | null>(remote ? null : uri);
  const [failed, setFailed] = useState(false);
  // react-native-pdf on Android needs an explicit width/height, so size the page to the
  // measured frame (Android otherwise renders only page 1 / nothing).
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    if (!remote) {
      setLocal(uri);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setLocal(null);
    setFailed(false);
    (async () => {
      try {
        const dl = await FileSystem.downloadAsync(
          uri,
          FileSystem.cacheDirectory + pdfCacheName(uri),
          headers ? { headers } : undefined,
        );
        // downloadAsync doesn't throw on 4xx/5xx — without this the viewer got the error
        // body and failed opaquely.
        if (dl.status < 200 || dl.status >= 300) throw new Error(`HTTP ${dl.status}`);
        if (!cancelled) setLocal(dl.uri);
      } catch {
        if (!cancelled) {
          setFailed(true);
          onFail?.();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri, remote, headers]);

  if (failed) return <PreviewError />;
  return (
    <View
      style={{ flex: 1, backgroundColor: T.surfaceAlt }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {local && box.w > 0 ? (
        <Pdf
          source={{ uri: local, cache: true }}
          onError={() => {
            setFailed(true);
            onFail?.();
          }}
          trustAllCerts={false}
          horizontal={false}
          enablePaging={false}
          enableAnnotationRendering={false}
          // Non-interactive thumbnail: pin to page 1 and swallow gestures via the parent.
          scale={1}
          spacing={8}
          style={{ width: box.w, height: box.h, backgroundColor: T.surfaceAlt }}
          {...(interactive ? {} : { scrollEnabled: false })}
        />
      ) : (
        <View style={StyleSheet.absoluteFill}>{loading}</View>
      )}
    </View>
  );
};

/**
 * Plain-text / source-code preview (#82). Reads the bytes (downloading a remote file to
 * cache first) and renders them natively: monospace, whitespace preserved, tabs expanded,
 * horizontally scrollable so long lines aren't wrapped. Very large files are truncated.
 */
/** A Jupyter notebook (.ipynb) as readable text — each cell's source (markdown / code with
 *  its execution count) and its text outputs — instead of the raw notebook JSON. Returns
 *  the input untouched if it isn't a notebook. */
const notebookToText = (raw: string): string => {
  try {
    const nb = JSON.parse(raw) as {
      cells?: {
        cell_type?: string;
        source?: string | string[];
        execution_count?: number | null;
        outputs?: {
          text?: string | string[];
          data?: Record<string, string | string[]>;
          ename?: string;
          evalue?: string;
        }[];
      }[];
    };
    if (!Array.isArray(nb.cells)) return raw;
    const join = (v?: string | string[]): string => (Array.isArray(v) ? v.join('') : (v ?? ''));
    return nb.cells
      .map((c) => {
        const head =
          c.cell_type === 'code' ? `── In [${c.execution_count ?? ' '}] ──` : '── Markdown ──';
        const outs = (c.outputs ?? [])
          .map((o) =>
            o.ename
              ? `${o.ename}: ${o.evalue ?? ''}`
              : join(o.text) || join(o.data?.['text/plain']),
          )
          .filter((t) => t.trim())
          .join('\n');
        return [head, join(c.source).trimEnd(), outs ? `── Out ──\n${outs.trimEnd()}` : '']
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');
  } catch {
    return raw;
  }
};

const DocText = ({
  uri,
  headers,
  loading,
  notebook = false,
}: {
  uri: string;
  headers?: Headers;
  loading: ReactNode;
  /** .ipynb — render the cells rather than the notebook JSON. */
  notebook?: boolean;
}): JSX.Element => {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setText(null);
    setFailed(false);
    (async () => {
      try {
        let local = uri;
        if (isRemote(uri)) {
          const dl = await FileSystem.downloadAsync(
            uri,
            `${FileSystem.cacheDirectory ?? ''}pr-text-${Date.now()}`,
            headers ? { headers } : undefined,
          );
          if (dl.status < 200 || dl.status >= 300) throw new Error(`HTTP ${dl.status}`);
          local = dl.uri;
        }
        const raw = await FileSystem.readAsStringAsync(local);
        const body = notebook ? notebookToText(raw) : raw;
        if (cancelled) return;
        setText(
          body.length > TEXT_MAX_CHARS
            ? `${body.slice(0, TEXT_MAX_CHARS)}\n\n… truncated — download the file to see all of it.`
            : body,
        );
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uri, headers, notebook]);

  if (failed) return <PreviewError />;
  if (text == null) return <View style={{ flex: 1 }}>{loading}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: T.surface }}
      contentContainerStyle={{ padding: 14 }}
      nestedScrollEnabled
    >
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
        <Text selectable style={styles.codeText}>
          {text.replace(/\t/g, '    ')}
        </Text>
      </ScrollView>
    </ScrollView>
  );
};

/** Native video playback (#85) via expo-video — the WebView fallback couldn't open videos. */
const DocVideo = ({ uri, headers }: { uri: string; headers?: Headers }): JSX.Element => {
  const source = useMemo(() => (headers ? { uri, headers } : { uri }), [uri, headers]);
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  // Unsupported codec/container on this device (common for AVI/WMV, and anything but
  // MP4/MOV on iOS) — say so plainly instead of a black, silent player.
  if (status === 'error') {
    return (
      <View style={styles.previewEmpty}>
        <Text style={styles.previewErrorTitle}>This video can&apos;t be played here</Text>
        <Text style={styles.previewNote}>
          This device doesn&apos;t support the video&apos;s format. Use Download to watch it in
          another app.
        </Text>
      </View>
    );
  }
  return (
    <VideoView
      player={player}
      style={{ flex: 1, backgroundColor: '#000' }}
      contentFit="contain"
      nativeControls
      allowsFullscreen
    />
  );
};

/**
 * File preview — opens STRAIGHT into the full-screen viewer. (There used to be an
 * intermediate sheet with a small thumbnail and an "Open full" button; tapping a file now
 * goes directly to the full view.) The header carries the file name, a Download button
 * (submitted files only — a just-picked local file is already on the device) and Close.
 */
export const FilePreview = ({
  visible,
  file,
  onClose,
  onToast,
}: {
  visible: boolean;
  /** null while closed; the viewer retains the last file so it can slide out cleanly. */
  file: ProjFile | null;
  onClose: () => void;
  onToast: (m: string) => void;
}): JSX.Element => {
  const [downloading, setDownloading] = useState(false);
  const insets = useSafeAreaInsets();
  // The parent clears `file` on close; retain the last one so the content doesn't blank out
  // while the viewer slides away.
  const lastFile = useRef<ProjFile | null>(null);
  if (file) lastFile.current = file;
  const shown = file ?? lastFile.current;
  // Reset the transient UI each time the viewer reopens.
  useEffect(() => {
    if (visible) setDownloading(false);
  }, [visible]);
  // Auth headers for this file (Bearer only when it's served from our own API host — see
  // attachmentHeaders). Resolved BEFORE the viewers mount so their first request already
  // carries them; without auth an API-gated file showed "Couldn't load the preview" and
  // "Download failed" (#81). Local (just-picked) files need none.
  const rawUri = shown?.uri ?? '';
  const [hdr, setHdr] = useState<{ uri: string; headers: Headers } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!rawUri || !isRemote(rawUri)) {
      setHdr({ uri: rawUri, headers: undefined });
      return undefined;
    }
    void attachmentHeaders(rawUri).then((h) => {
      if (!cancelled) setHdr({ uri: rawUri, headers: h });
    });
    return () => {
      cancelled = true;
    };
  }, [rawUri]);
  const headersReady = hdr?.uri === rawUri;
  const headers = headersReady ? hdr?.headers : undefined;
  // Inside a Modal, react-native-safe-area-context reports 0 insets on Android, so floor
  // them: the header must clear the status bar and the content the gesture/nav bar.
  const topInset = insets.top || (Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);

  const ext = ((shown?.name ?? '').split('.').pop() || '').toLowerCase();
  const isTiff = TIFF_EXT.includes(ext);
  // ⚠️ PLATFORM: TIFF renders as a native image on iOS only (see TIFF_EXT).
  const isImg = IMG_EXT.includes(ext) || (isTiff && Platform.OS === 'ios');
  const isPdf = ext === 'pdf';
  const isText = TEXT_EXT.includes(ext);
  const isVideo = VIDEO_EXT.includes(ext);
  const isArchive = ARCHIVE_EXT.includes(ext);
  const uri = shown?.uri ?? '';
  // A file the student just picked (not yet submitted) — previewable from the device, but
  // there's nothing to "download" and Google's viewer can't reach a local path.
  const local = !!uri && !isRemote(uri);
  // PDFs render NATIVELY in-app (DocPdf / react-native-pdf). Office docs go through Google's
  // embedded viewer (they need a remote converter).
  // Android TIFF goes through Google's viewer too (it converts TIFF server-side).
  const isOffice = OFFICE_EXT.includes(ext) || (isTiff && !isImg);
  const useGViewer = isOffice && !local;
  const previewUri = useGViewer
    ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(uri)}`
    : uri;
  // Google fetches the file itself, so it can't use our auth; everything else can.
  const viewHeaders = useGViewer ? undefined : headers;
  const loading = (
    <View style={[StyleSheet.absoluteFill, styles.fullLoading]}>
      <ActivityIndicator size="large" color={PT.solid} />
    </View>
  );

  // Save the file to the device via the shared @core downloader — Android drops it into
  // the public Downloads folder + notification; iOS presents a share/"Save to Files" sheet.
  const download = async (): Promise<void> => {
    if (!shown || !uri || downloading) return;
    setDownloading(true);
    try {
      await downloadToDevice({ url: uri, filename: shown.name, mimeType: MIME[ext], headers });
      // The toast host renders at the app root, behind this Modal — close first so the
      // "Download completed" toast is actually visible.
      onClose();
      onToast('Download completed');
    } catch {
      setDownloading(false);
      onToast('Download failed');
    }
  };

  return (
    <Modal
      visible={visible && !!shown}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.fullWrap, { paddingTop: topInset, paddingBottom: bottomInset }]}>
        <View style={styles.fullHead}>
          <View style={styles.previewIcon}>
            <Icon.docs size={16} color={PT.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.previewName} numberOfLines={1}>
              {shown?.name ?? ''}
            </Text>
            <Text style={styles.previewMeta}>
              {(ext || 'file').toUpperCase()}
              {shown?.size ? ` · ${shown.size}` : ''}
            </Text>
          </View>
          {uri && !local ? (
            <Touchable
              accessibilityLabel="Download"
              disabled={downloading}
              onPress={() => void download()}
              style={[styles.fullDownload, { opacity: downloading ? 0.6 : 1 }]}
            >
              {downloading ? (
                <ActivityIndicator size="small" color={inkOn(PT.solid)} />
              ) : (
                <Icon.arrowDown size={15} color={inkOn(PT.solid)} />
              )}
              <Text style={styles.fullDownloadText}>
                {downloading ? 'Downloading…' : 'Download'}
              </Text>
            </Touchable>
          ) : null}
          <Touchable
            accessibilityLabel="Close preview"
            onPress={onClose}
            style={styles.previewClose}
          >
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>
        <View style={{ flex: 1, backgroundColor: T.surfaceAlt }}>
          {!visible || !shown ? null : !uri ? (
            <View style={styles.previewEmpty}>
              <Text style={styles.previewNote}>This file is unavailable.</Text>
            </View>
          ) : !headersReady ? (
            loading
          ) : isImg ? (
            <Image source={{ uri, headers }} resizeMode="contain" style={{ flex: 1 }} />
          ) : isVideo ? (
            <DocVideo uri={uri} headers={headers} />
          ) : isPdf ? (
            <DocPdf uri={uri} headers={headers} loading={loading} />
          ) : isText ? (
            <DocText uri={uri} headers={headers} loading={loading} notebook={ext === 'ipynb'} />
          ) : isArchive ? (
            <View style={styles.previewEmpty}>
              <Icon.docs size={26} color={PT.solid} />
              <Text style={styles.previewErrorTitle}>{ext.toUpperCase()} archive</Text>
              <Text style={styles.previewNote}>
                {local
                  ? 'Archives can’t be previewed. It will be attached as-is.'
                  : 'Archives can’t be previewed. Use Download to open it on your device.'}
              </Text>
            </View>
          ) : local && isOffice ? (
            <View style={styles.previewEmpty}>
              <Text style={styles.previewNote}>
                Preview for this file type is available after you submit.
              </Text>
            </View>
          ) : (
            <DocWebView uri={previewUri} headers={viewHeaders} showRetry loading={loading} />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.5)' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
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
  // Mentor sheet header (web): small mono project name above a bold title.
  sheetProject: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  sheetMentorTitle: { fontFamily: FONTS.sansBold, fontSize: 18, color: T.ink, marginTop: 3 },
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
    maxHeight: 120,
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
  nameInput: {
    // Equal vertical padding (not a fixed height) so the text/placeholder centers
    // reliably on iOS, which doesn't vertically center single-line inputs by height.
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    textAlignVertical: 'center',
    marginTop: 12,
  },
  nameError: { marginTop: 6, fontSize: 11.5, color: ST.danger, fontFamily: FONTS.sansSemibold },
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
  searchInput: {
    flex: 1,
    height: '100%',
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.ink,
    paddingVertical: 0,
    // Center the text/placeholder in the 40px box on both platforms (Android
    // top-aligns by default and adds font padding; iOS ignores these two).
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  empty: { paddingVertical: 26, textAlign: 'center', fontSize: 13, color: T.mutedSoft },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 11,
  },
  pickName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  pickSub: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: ST.warningSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 11,
  },
  pendingBannerText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 17 },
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
  // Web-style pill tabs: bordered; the selected one tinted.
  tabRow: { flexDirection: 'row', alignSelf: 'flex-start', gap: 8, marginTop: 12 },
  tab: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  tabOn: { backgroundColor: PT.soft, borderColor: `${PT.solid}88` },
  tabText: { fontFamily: FONTS.sansSemibold, fontSize: 13 },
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
  facName: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  // Web: outlined Request button.
  requestBtn: {
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: PT.solid,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestBtnDone: { borderColor: T.line, backgroundColor: T.bg },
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
  previewEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    gap: 8,
  },
  rosterLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
  // Full-view header Download button.
  fullDownload: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: PT.solid,
  },
  fullDownloadText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: inkOn(PT.solid) },
  // Source/text files (#82) — monospace with preserved whitespace.
  codeText: { fontFamily: FONTS.mono, fontSize: 12, lineHeight: 18, color: T.ink },
  fullWrap: { flex: 1, backgroundColor: T.bg },
  fullHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surface,
  },
  fullLoading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  previewError: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  previewErrorTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  retryBtn: {
    marginTop: 8,
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: PT.solid,
  },
  retryText: { color: inkOn(PT.solid), fontSize: 13, fontFamily: FONTS.sansSemibold },
  previewNote: {
    marginTop: 10,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    lineHeight: 17,
  },
});
