// Live Class detail (§6.2) — mirrors the web detail panel: Date / Time / Faculty / Platform (+ Your
// attendance once ended or cancelled), About this class, Recording (+ Transcript), Materials, and the
// "nothing shared yet" line. Mobile extras (the detail is a full screen here, and the target of a
// push / Activity Wall tap): the check-in banner and the Join button for an upcoming / live class.
import { useEffect } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { Card, Chip, GhostButton, Header, PrimaryButton, SubHead } from '../components/atoms';
import { CheckinBanner } from '../components/CheckinBanner';
import {
  useLiveClassActions,
  useLiveClassDetail,
  useNow,
  useRefreshLiveClasses,
  useRefreshOnForeground,
} from '../hooks/useLiveClass';
import { Icon } from '../Icons';
import {
  CANCELLED_PILL,
  C,
  FONTS,
  LIVE_PILL,
  ST,
  T,
  attendanceColor,
  attendanceLabel,
  providerLabel,
} from '../theme';
import type { LiveClassDetail, LiveClassStackParamList } from '../types';
import {
  canJoinNow,
  effectiveStatus,
  fileNameOf,
  fmtDate,
  fmtTimeRange,
  pendingCheckin,
} from '../utils';

type Nav = NativeStackNavigationProp<LiveClassStackParamList>;
type Route = RouteProp<LiveClassStackParamList, 'LiveClassDetail'>;

const openLink = (url: string): void => {
  void Linking.openURL(url).catch(() => showAlert('Could not open this link on this device.'));
};

export const LiveClassDetailScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const q = useLiveClassDetail(params.liveClassId);
  const now = useNow(15_000);
  const { join, checkIn } = useLiveClassActions();
  const refresh = useRefreshLiveClasses();
  useRefreshOnForeground();

  // Opened from a check-in push → the cached detail may predate the check-in; refetch now.
  useEffect(() => {
    if (params.checkin) refresh();
  }, [params.checkin, refresh]);

  const d = q.data;
  const title = d?.title || params.title || 'Live class';

  return (
    <View style={styles.root}>
      <Header
        title={title}
        subtitle={(d?.subject_name ?? '').trim() || 'Live class'}
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />
      {q.isPending ? (
        <View style={styles.loading}>
          <Loader fullscreen={false} label="Loading class…" color={C.plum.solid} />
        </View>
      ) : q.isError || !d ? (
        // Fetch failed, or "Live class not found." (status 200 with no data).
        <View style={styles.error}>
          <Icon.info size={18} color={ST.danger} />
          <Text style={styles.errorText}>Couldn&apos;t load this class.</Text>
          <GhostButton label="Retry" onPress={() => void q.refetch()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 26 }]}
          refreshControl={
            <RefreshControl
              refreshing={q.isRefetching}
              onRefresh={() => void q.refetch()}
              tintColor={C.plum.solid}
              colors={[C.plum.solid]}
            />
          }
        >
          <DetailBody
            d={d}
            now={now}
            onJoin={() => void join(d.id)}
            onCheckIn={(id) => void checkIn(id)}
            onMaterial={(url) => navigation.navigate('LiveClassMaterial', { url })}
          />
        </ScrollView>
      )}
    </View>
  );
};

const DetailBody = ({
  d,
  now,
  onJoin,
  onCheckIn,
  onMaterial,
}: {
  d: LiveClassDetail;
  now: number;
  onJoin: () => void;
  onCheckIn: (checkinId: number) => void;
  onMaterial: (url: string) => void;
}): JSX.Element => {
  const status = effectiveStatus(d, now);
  const ended = status === 'past' || status === 'cancelled';
  const isOpen = status === 'upcoming' || status === 'live';
  const joinable = canJoinNow(d, now);
  const checkin = pendingCheckin(d, now);
  const materials = (d.materials ?? []).filter((m) => m?.file_url);
  const description = (d.description ?? '').trim();
  const mins = d.attendance_duration_minutes;
  const nothingShared = !description && materials.length === 0 && !d.recording_url;

  return (
    <View style={styles.stack}>
      {checkin ? (
        <CheckinBanner
          classTitle={d.title || 'Live class'}
          closesAt={checkin.closesAt}
          onCheckIn={() => onCheckIn(checkin.id)}
        />
      ) : null}

      <Card>
        {status === 'live' || status === 'cancelled' ? (
          <View style={styles.pill}>
            {status === 'live' ? (
              <Chip label={LIVE_PILL.label} color={LIVE_PILL.fg} bg={LIVE_PILL.bg} dot />
            ) : (
              <Chip label={CANCELLED_PILL.label} color={CANCELLED_PILL.fg} bg={CANCELLED_PILL.bg} />
            )}
          </View>
        ) : null}
        <View style={styles.grid}>
          <Field label="Date" value={fmtDate(d.start_time) || 'Time not set'} />
          <Field label="Time" value={fmtTimeRange(d.start_time, d.end_time) || '—'} />
          <Field label="Faculty" value={(d.faculty_name ?? '').trim() || '—'} />
          <Field
            label="Platform"
            value={d.meeting_provider ? providerLabel(d.meeting_provider) : '—'}
          />
          {ended ? (
            <Field
              label="Your attendance"
              value={`${attendanceLabel(d.attendance_status)}${mins ? ` · ${mins} min` : ''}`}
              color={attendanceColor(d.attendance_status)}
            />
          ) : null}
        </View>

        {isOpen ? (
          <>
            <PrimaryButton
              label="Join class"
              icon={<Icon.video size={15} color={joinable ? '#fff' : T.mutedSoft} />}
              disabled={!joinable}
              onPress={onJoin}
              style={styles.join}
            />
            {/* QA #39: no "sign in or join as a guest" line under an enabled Join — the app can't
                tell whether the student is already signed in to Teams/Meet, so it misled. */}
            {joinable ? null : <Text style={styles.hint}>Opens 15 min before start</Text>}
          </>
        ) : null}
      </Card>

      {description ? (
        <Card>
          <SubHead label="About this class" />
          <Text style={styles.desc}>{description}</Text>
        </Card>
      ) : null}

      {d.recording_url || d.transcript_url ? (
        <Card>
          <SubHead label="Recording" />
          <View style={styles.links}>
            {d.recording_url ? (
              <LinkRow
                icon={<Icon.play size={14} color={C.plum.solid} />}
                label={
                  d.recording_duration_minutes
                    ? `Watch recording · ${d.recording_duration_minutes} min`
                    : 'Watch recording'
                }
                onPress={() => openLink(d.recording_url!)}
              />
            ) : null}
            {d.transcript_url ? (
              <LinkRow
                icon={<Icon.file size={14} color={C.plum.solid} />}
                label="Transcript"
                onPress={() => openLink(d.transcript_url!)}
              />
            ) : null}
          </View>
        </Card>
      ) : null}

      {materials.length > 0 ? (
        <Card>
          <SubHead label="Materials" />
          <View style={styles.links}>
            {materials.map((m) => (
              <LinkRow
                key={m.id ?? m.file_url}
                icon={<Icon.file size={14} color={C.plum.solid} />}
                label={fileNameOf(m.file_url)}
                onPress={() => onMaterial(m.file_url)}
              />
            ))}
          </View>
        </Card>
      ) : null}

      {nothingShared ? (
        <Text style={styles.empty}>
          {ended
            ? 'No recording or materials have been shared for this class yet.'
            : "Your faculty hasn't added any notes or materials yet."}
        </Text>
      ) : null}
    </View>
  );
};

const Field = ({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}): JSX.Element => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <Text style={[styles.fieldValue, color ? { color } : null]}>{value}</Text>
  </View>
);

const LinkRow = ({
  icon,
  label,
  onPress,
}: {
  icon: JSX.Element;
  label: string;
  onPress: () => void;
}): JSX.Element => (
  <Touchable accessibilityLabel={label} onPress={onPress} style={styles.linkRow}>
    {icon}
    <Text style={styles.linkText} numberOfLines={1}>
      {label}
    </Text>
    <Icon.chevronRight size={13} color={T.mutedSoft} />
  </Touchable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  loading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  error: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  errorText: { fontSize: 13, lineHeight: 19, fontFamily: FONTS.sans, color: T.muted },
  body: { padding: 16 },
  stack: { gap: 12 },
  pill: { marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  field: { width: '50%', paddingRight: 8, gap: 2 },
  fieldLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoMedium,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  fieldValue: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.sansMedium, color: T.ink },
  join: { marginTop: 16 },
  hint: {
    marginTop: 8,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
  },
  desc: { fontSize: 13, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  links: { gap: 8 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  linkText: { flex: 1, fontSize: 13, fontFamily: FONTS.sansMedium, color: T.ink },
  empty: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: FONTS.sans,
    color: T.muted,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
