// Counselling / Wellbeing Cell tab BODY — 1:1 with the prototype's counselling
// tab content inside MentoringHub(). Pure presentational content: queries,
// mutations and sheet-open state all live in MentoringHomeScreen (same as
// every other tab's sheets — see openTaskId/requestOpen/rescheduleMt there).
//
// IMPORTANT: this must stay content-only, with NO <Sheet>-based overlays
// rendered from inside it. This component is mounted INSIDE the hub's
// <ScrollView>, whose content column can be very tall (many stacked
// sections) — a Sheet's absolute-fill overlay measures itself against ITS
// OWN PARENT, so a sheet rendered here would stretch to the height of that
// whole scrollable column and dock its panel off past the bottom of the
// visible screen instead of the viewport, exactly like the mentoring hub's
// OTHER tabs already avoid by having MentoringHomeScreen render their sheets
// as siblings of the ScrollView instead.
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import {
  Card,
  ConfidentialNote,
  CounselSlotGrid,
  CounsellorDirectory,
  GradientPanel,
  Icon,
  SessionCard,
  SessionHistory,
  SubHead,
  SupportPanel,
  WaitlistCard,
} from '../components';
import { fallbackCounsellor } from '../counsellingConstants';
import { C, FONTS, T } from '../theme';
import type { Counsellor, CounsellingInvite, CounsellingSession, WaitlistEntry } from '../types';

export interface RequestSheetTarget {
  counsellorId?: string;
  date?: string;
  time24?: string;
}

export const CounsellingTab = ({
  counsellors,
  sessions,
  waitlist,
  invite,
  defaultCounsellorId,
  onOpenRequest,
  onOpenDetail,
  onOpenCancel,
  onOpenMove,
  onOpenPhq,
  onOpenWaitlistJoin,
  onAcceptTime,
  onAcceptOffer,
  onDeclineOffer,
  onLeaveWaitlist,
  onDismissInvite,
}: {
  counsellors: Counsellor[];
  sessions: CounsellingSession[];
  waitlist: WaitlistEntry[];
  invite: CounsellingInvite | null;
  defaultCounsellorId: string | null;
  onOpenRequest: (target?: RequestSheetTarget) => void;
  onOpenDetail: (s: CounsellingSession) => void;
  onOpenCancel: (s: CounsellingSession) => void;
  onOpenMove: (s: CounsellingSession) => void;
  onOpenPhq: (s: CounsellingSession) => void;
  onOpenWaitlistJoin: (counsellorId: string) => void;
  onAcceptTime: (s: CounsellingSession) => void;
  onAcceptOffer: (w: WaitlistEntry) => void;
  onDeclineOffer: (w: WaitlistEntry) => void;
  onLeaveWaitlist: (w: WaitlistEntry) => void;
  onDismissInvite: () => void;
}): JSX.Element => {
  const defaultCounsellor = defaultCounsellorId
    ? counsellors.find((c) => c.id === defaultCounsellorId)
    : undefined;
  const directoryCounsellors = defaultCounsellor
    ? counsellors.filter((c) => c.id !== defaultCounsellor.id)
    : counsellors;

  const counsellorFor = (id: string): Counsellor =>
    counsellors.find((c) => c.id === id) ?? fallbackCounsellor(id);

  const activeSessions = sessions.filter(
    (s) => s.status === 'requested' || s.status === 'confirmed' || s.status === 'reschedule',
  );
  const pastSessions = sessions.filter(
    (s) => s.status === 'completed' || s.status === 'cancelled' || s.status === 'no-show',
  );
  const needsCheckin = activeSessions.filter((s) => !s.phq).length;
  const offers = waitlist.filter((w) => w.status === 'offered');

  return (
    <View style={{ gap: 18 }}>
      {defaultCounsellor ? (
        <GradientPanel
          colors={[C.lilac.ink, C.lilac.solid, C.plum.solid]}
          offsets={[0, 0.6, 1]}
          radius={16}
          hexBox={{ size: 120, top: -28, right: -16 }}
          style={styles.heroCard}
        >
          <View style={styles.heroRow}>
            <View style={styles.heroAvatar}>
              <Text style={styles.heroAvatarText}>{defaultCounsellor.avatar}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroKicker}>Your counsellor</Text>
              <Text style={styles.heroName}>{defaultCounsellor.name}</Text>
              {defaultCounsellor.location ? (
                <Text style={styles.heroLocation}>{defaultCounsellor.location}</Text>
              ) : null}
            </View>
          </View>
          <Touchable
            accessibilityLabel="Request counselling"
            onPress={() => onOpenRequest()}
            style={styles.heroBtn}
          >
            <Icon.plus size={13} color="#fff" />
            <Text style={styles.heroBtnText}>Request counselling</Text>
          </Touchable>
          <View style={styles.heroFootRow}>
            <Icon.users size={11} color="#fff" />
            <Text style={styles.heroFootText}>
              This is your default — you can book with any counsellor.
            </Text>
          </View>
        </GradientPanel>
      ) : (
        <Card style={styles.noCounsellorCard}>
          <View style={styles.noCounsellorRow}>
            <View style={styles.noCounsellorIcon}>
              <Icon.heart size={18} color={C.lilac.solid} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.noCounsellorTitle}>
                You don&apos;t have an assigned counsellor
              </Text>
              <Text style={styles.noCounsellorBody}>
                That&apos;s completely normal — not every student is tagged to one, and it
                doesn&apos;t affect what you can access. Pick whoever feels like the right fit; you
                can change your mind any time and never have to explain why.
              </Text>
              <View style={styles.noCounsellorNoteRow}>
                <Icon.lock size={11} color={T.mutedSoft} />
                <Text style={styles.noCounsellorNoteText}>
                  Whoever you pick, what you share stays with the Wellbeing Cell — your mentor, HOD
                  and department never see it.
                </Text>
              </View>
            </View>
          </View>
          <Touchable
            accessibilityLabel="Request counselling"
            onPress={() => onOpenRequest()}
            style={styles.primaryBtnFull}
          >
            <Icon.plus size={13} color="#fff" />
            <Text style={styles.primaryBtnFullText}>Request counselling</Text>
          </Touchable>
        </Card>
      )}

      {invite ? (
        <Card style={styles.inviteCard}>
          <View style={styles.inviteRow}>
            <View style={styles.inviteIcon}>
              <Icon.message size={14} color={C.plum.solid} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.inviteTitle}>{invite.from} suggested the Wellbeing Cell</Text>
              <Text style={styles.inviteNote}>{invite.note}</Text>
              <View style={styles.inviteFootRow}>
                <Icon.lock size={10} color={T.mutedSoft} />
                <Text style={styles.inviteFootText}>
                  An invitation, not an instruction. Declining changes nothing.
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.inviteActions}>
            <Touchable
              accessibilityLabel="No thanks"
              onPress={onDismissInvite}
              style={[styles.smallBtn, styles.smallBtnGhost, { flex: 1 }]}
            >
              <Text style={styles.smallBtnGhostText}>No thanks</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Book a session"
              // Only opens the request — dismissing here would lose the invite if the
              // student backs out of the sheet without actually booking (web parity).
              onPress={() => onOpenRequest()}
              style={[styles.smallBtn, styles.smallBtnPrimary, { flex: 1 }]}
            >
              <Text style={styles.smallBtnPrimaryText}>Book a session</Text>
            </Touchable>
          </View>
        </Card>
      ) : null}

      {defaultCounsellor ? <ConfidentialNote /> : null}

      {sessions.length > 0 ? (
        <View style={styles.statsRow}>
          {[
            { v: activeSessions.length, l: 'active', Ic: Icon.calendar, tone: C.lilac },
            { v: needsCheckin, l: 'check-ins', Ic: Icon.list, tone: C.plum },
            {
              v: sessions.filter((s) => s.status === 'completed').length,
              l: 'attended',
              Ic: Icon.check,
              tone: C.lilac,
            },
          ].map((s, i) => (
            <Card key={i} style={styles.statCard}>
              <s.Ic size={14} color={s.tone.solid} />
              <Text style={styles.statValue}>{s.v}</Text>
              <Text style={styles.statLabel}>{s.l}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      {waitlist.length > 0 ? (
        <View>
          <SubHead
            label={offers.length ? 'A slot has opened for you' : `Waitlist · ${waitlist.length}`}
          />
          <View style={{ gap: 10 }}>
            {waitlist.map((w) => (
              <WaitlistCard
                key={w.id}
                entry={w}
                counsellor={counsellorFor(w.counsellorId)}
                onAccept={onAcceptOffer}
                onDecline={onDeclineOffer}
                onLeave={onLeaveWaitlist}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View>
        <SubHead label={`Your sessions · ${activeSessions.length}`} />
        {activeSessions.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No sessions booked</Text>
            <Text style={styles.emptyBody}>
              Counselling is free, confidential and open to every student — you don&apos;t need a
              referral or a reason that sounds serious enough.
            </Text>
            <Touchable
              accessibilityLabel="Request counselling"
              onPress={() => onOpenRequest()}
              style={styles.primaryBtnFull}
            >
              <Icon.plus size={13} color="#fff" />
              <Text style={styles.primaryBtnFullText}>Request counselling</Text>
            </Touchable>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {activeSessions.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                counsellor={counsellorFor(s.counsellorId)}
                onOpen={onOpenDetail}
                onReschedule={onOpenMove}
                onCancel={onOpenCancel}
                onPhq={onOpenPhq}
                onAcceptTime={onAcceptTime}
                onDeclineTime={onOpenMove}
              />
            ))}
          </View>
        )}
      </View>

      {/* The assigned counsellor is only a default, not a restriction — the
          directory stays available either way. Once assigned, they're dropped
          from it (their own hero card + open slots below already cover them)
          and it becomes "Other counsellors" (web CounsellingTab parity). */}
      {directoryCounsellors.length > 0 || !defaultCounsellor ? (
        <View>
          <SubHead label={defaultCounsellor ? 'Other counsellors' : 'Choose a counsellor'} />
          <Text style={styles.introText}>
            {defaultCounsellor
              ? "Prefer someone else for this session? You're never limited to your default."
              : 'Every counsellor sees any student — pick on fit, not on rank. Each card shows their own open times.'}
          </Text>
          <CounsellorDirectory
            counsellors={directoryCounsellors}
            waitlist={waitlist}
            onPick={(id) => onOpenRequest({ counsellorId: id })}
            onPickSlot={(id, date, time24) => onOpenRequest({ counsellorId: id, date, time24 })}
            onJoinWaitlist={onOpenWaitlistJoin}
          />
        </View>
      ) : null}

      {defaultCounsellor ? (
        <View>
          <SubHead label="Open slots" />
          <Card>
            <Text style={styles.introText}>
              {defaultCounsellor.slotMinutes ?? 50}-minute sessions inside working hours. Pick one
              to start a request.
            </Text>
            <CounselSlotGrid
              counsellorId={defaultCounsellor.id}
              counsellorName={defaultCounsellor.name}
              value={null}
              onChange={(slot) =>
                onOpenRequest({
                  counsellorId: defaultCounsellor.id,
                  date: slot.date,
                  time24: slot.time24,
                })
              }
            />
          </Card>
        </View>
      ) : null}

      <View>
        <SubHead label={`Past sessions · ${pastSessions.length}`} />
        {pastSessions.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyBody}>Nothing yet.</Text>
          </Card>
        ) : (
          <SessionHistory
            sessions={pastSessions}
            counsellors={counsellors}
            onOpen={onOpenDetail}
            onReschedule={onOpenMove}
            onCancel={onOpenCancel}
            onPhq={onOpenPhq}
            onAcceptTime={onAcceptTime}
            onDeclineTime={onOpenMove}
          />
        )}
      </View>

      <SupportPanel />
    </View>
  );
};

const styles = StyleSheet.create({
  heroCard: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 15 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroAvatar: {
    width: 48,
    height: 48,
    borderRadius: 48,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: { fontSize: 17, fontFamily: FONTS.sansBold, color: C.lilac.ink },
  heroKicker: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.85)',
    textTransform: 'uppercase',
  },
  heroName: { fontSize: 17, fontFamily: FONTS.serif, color: '#fff', marginTop: 2 },
  heroLocation: { fontSize: 11, color: 'rgba(255,255,255,0.92)', marginTop: 1 },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginTop: 13,
  },
  heroBtnText: { fontSize: 13, fontFamily: FONTS.sansBold, color: '#fff' },
  heroFootRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 },
  heroFootText: { fontSize: 10.5, color: 'rgba(255,255,255,0.9)' },
  noCounsellorCard: { backgroundColor: C.lilac.soft, borderColor: `${C.lilac.solid}33` },
  noCounsellorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  noCounsellorIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noCounsellorTitle: { fontSize: 17, fontFamily: FONTS.serif, color: C.lilac.ink },
  noCounsellorBody: { fontSize: 11.5, color: T.muted, marginTop: 5, lineHeight: 18 },
  noCounsellorNoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 7 },
  noCounsellorNoteText: { flex: 1, fontSize: 11, color: T.mutedSoft, lineHeight: 16 },
  primaryBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    // Without this the button shrink-wraps its text edge-to-edge inside the
    // centred "No sessions booked" card (emptyCard alignItems:'center').
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: C.plum.solid,
    marginTop: 12,
  },
  primaryBtnFullText: { fontSize: 13, fontFamily: FONTS.sansBold, color: '#fff' },
  inviteCard: { backgroundColor: C.plum.soft, borderColor: `${C.plum.solid}33` },
  inviteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  inviteIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: C.plum.ink },
  inviteNote: { fontSize: 11.5, color: T.muted, marginTop: 3, lineHeight: 17 },
  inviteFootRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  inviteFootText: { fontSize: 10.5, color: T.mutedSoft },
  inviteActions: { flexDirection: 'row', gap: 7, marginTop: 11 },
  smallBtn: {
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnGhost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  smallBtnGhostText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  smallBtnPrimary: { backgroundColor: C.plum.solid },
  smallBtnPrimaryText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: '#fff' },
  statsRow: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  statValue: { fontSize: 17, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 5 },
  statLabel: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  introText: { fontSize: 11.5, color: T.muted, marginBottom: 10, lineHeight: 17 },
  emptyCard: { alignItems: 'center', padding: 20 },
  emptyTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  emptyBody: { fontSize: 11.5, color: T.muted, marginTop: 5, lineHeight: 17, textAlign: 'center' },
});
