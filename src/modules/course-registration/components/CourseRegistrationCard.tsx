/**
 * The course-registration card on the student home.
 *
 * CONTENT is the legacy iOS card's (title, description, status + countdown, "Enroll
 * now", and the enrolled state with its subject list). STRUCTURE AND STYLING follow
 * this dashboard's own language — plum tokens, Inter, the shared 16px bordered
 * surface — NOT the legacy app's blue/Poppins card, so it sits with its neighbours
 * instead of looking pasted in. See theme.ts.
 *
 * Tapping "Enroll now" hands off to the ported NATIVE flow
 * (nativefeatures/ios/courseregistration/) behind the global blocking loader.
 */
import { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { CRIcon } from '../Icons';
import type { CourseRegistrationWindow } from '../types';
import { useCourseRegistrationCard } from '../hooks/useCourseRegistrationCard';
import { useLaunchCourseRegistration } from '../hooks/useLaunchCourseRegistration';
import { CR_FONTS, CR_T, CR_TONE } from '../theme';

const DESCRIPTION =
  'Please choose your preferred subjects and select faculty members of your choice';

export const CourseRegistrationCard = memo(
  ({ window: incoming }: { window: CourseRegistrationWindow | null }): JSX.Element | null => {
    const {
      visible,
      phase,
      countdown,
      canEnroll,
      window: win,
      subjects,
    } = useCourseRegistrationCard(incoming);
    // Same launch path as every other entry point: global blocking loader, errors via
    // showAlert. It refetches the window itself — the card's copy is for DISPLAY only and
    // may be stale by the time the student taps.
    const { launch } = useLaunchCourseRegistration();
    const [expanded, setExpanded] = useState(false);

    if (!visible || !win) return null;

    // Legacy status copy, driven by the same three phases the old card used.
    const status =
      phase === 'starts-in' ? 'Starts in' : phase === 'closes-in' ? 'Closes in' : 'Closed';

    return (
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.icon}>
            <CRIcon.cap size={17} color={CR_TONE.solid} />
          </View>

          {phase !== 'enrolled' ? (
            <View style={styles.statusRow}>
              <Text style={[styles.status, phase === 'closed' && styles.statusClosed]}>
                {status}
              </Text>
              <CRIcon.clock size={13} color={CR_T.muted} />
              <Text style={styles.countdown}>{countdown}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.title}>Course Registration</Text>

        {phase === 'enrolled' ? (
          <>
            <View style={styles.enrolledPill}>
              <Text style={styles.enrolledText}>Enrollment completed successfully</Text>
            </View>

            {subjects.length > 0 ? (
              <>
                <Touchable
                  onPress={() => setExpanded((prev) => !prev)}
                  accessibilityLabel={
                    expanded ? 'Hide enrolled subjects' : 'Show enrolled subjects'
                  }
                >
                  <Text style={styles.action}>
                    {expanded ? 'Hide subjects' : `View subjects (${subjects.length})`}
                  </Text>
                </Touchable>

                {expanded ? (
                  <View style={styles.subjectList}>
                    {subjects.map((subject, index) => (
                      <View
                        // Firestore gives no stable client id here and subject names can
                        // repeat across sections, so name+section plus the index is the
                        // most stable key available.
                        key={`${subject.subjectName}-${subject.sectionName}-${index}`}
                        style={styles.subjectRow}
                      >
                        <Text style={styles.subjectName}>{subject.subjectName}</Text>
                        <Text style={styles.subjectMeta}>
                          {[subject.facultyName, subject.sectionName].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.desc}>{DESCRIPTION}</Text>

            {/* A closed window (and a not-yet-open one) is display-only, exactly as in the
              legacy card, which set mainView.isUserInteractionEnabled = false. */}
            {canEnroll ? (
              <Touchable
                onPress={() => void launch()}
                accessibilityLabel="Enroll in courses"
                style={styles.actionRow}
              >
                <Text style={styles.action}>Enroll now</Text>
                <CRIcon.arrowRight size={14} color={CR_TONE.solid} />
              </Touchable>
            ) : null}
          </>
        )}
      </View>
    );
  },
);

CourseRegistrationCard.displayName = 'CourseRegistrationCard';

const styles = StyleSheet.create({
  // Matches the dashboard's shared surface (its HomeSections `card`).
  card: {
    backgroundColor: CR_T.surface,
    borderWidth: 1,
    borderColor: CR_T.line,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CR_TONE.soft,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: CR_T.chip,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  status: {
    fontFamily: CR_FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: CR_T.warning,
  },
  statusClosed: { color: CR_T.danger },
  countdown: {
    fontFamily: CR_FONTS.mono,
    fontSize: 12,
    lineHeight: 16,
    color: CR_T.ink,
  },
  title: {
    fontFamily: CR_FONTS.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: CR_T.ink,
    marginTop: 2,
  },
  desc: {
    fontFamily: CR_FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: CR_T.muted,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  action: {
    fontFamily: CR_FONTS.medium,
    fontSize: 14,
    lineHeight: 20,
    color: CR_TONE.solid,
  },
  enrolledPill: {
    alignSelf: 'flex-start',
    backgroundColor: CR_T.successSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  enrolledText: {
    fontFamily: CR_FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
    color: CR_T.success,
  },
  subjectList: { marginTop: 4, gap: 8 },
  subjectRow: {
    backgroundColor: CR_T.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  subjectName: {
    fontFamily: CR_FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    color: CR_T.ink,
  },
  subjectMeta: {
    fontFamily: CR_FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
    color: CR_T.muted,
  },
});
