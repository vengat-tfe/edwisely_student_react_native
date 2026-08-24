/**
 * The course-registration HOME SECTION: heading + card.
 *
 * Sits between the quick-action chips and Quick stats, matching the legacy iOS
 * dashboard's placement. Renders NOTHING — heading included — when there's no
 * registration window or the feature is gated off, so colleges that don't use it never
 * see an empty header.
 *
 * The heading duplicates `@modules/dashboard`'s `SubHead` (uppercase mono kicker)
 * rather than importing it: a module may not reach past another module's barrel
 * (ESLint boundaries/no-private), and dashboard's exports only its module definition.
 * ⚠️ Keep in sync with primitives.tsx `subHead` / `subLabel` there.
 */
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useCourseRegistrationCard } from '../hooks/useCourseRegistrationCard';
import { CR_FONTS, CR_T } from '../theme';
import type { CourseRegistrationWindow } from '../types';
import { CourseRegistrationCard } from './CourseRegistrationCard';

/**
 * @param window `stats.course_registration` from the dashboard's stats query — this
 *               module no longer fetches it itself. See useCourseRegistrationCard.
 */
export const CourseRegistrationSection = memo(
  ({ window: incoming }: { window: CourseRegistrationWindow | null }): JSX.Element | null => {
    // Asking here costs no extra fetch — the window is passed in and the enrolment query
    // is shared through the cache. It just avoids rendering an orphan heading.
    const { visible, window: win } = useCourseRegistrationCard(incoming);

    if (!visible || !win) return null;

    return (
      <View>
        <View style={styles.subHead}>
          <Text style={styles.subLabel}>Course registration</Text>
        </View>
        <CourseRegistrationCard window={incoming} />
      </View>
    );
  },
);

CourseRegistrationSection.displayName = 'CourseRegistrationSection';

const styles = StyleSheet.create({
  subHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  subLabel: {
    fontSize: 10.5,
    fontFamily: CR_FONTS.monoBold,
    color: CR_T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
