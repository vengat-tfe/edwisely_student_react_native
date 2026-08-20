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
import { CourseRegistrationCard } from './CourseRegistrationCard';

export const CourseRegistrationSection = memo((): JSX.Element | null => {
  // Cheap: this hook's queries are shared with the card's via the query cache, so
  // asking here costs no extra fetch — it just avoids rendering an orphan heading.
  const { visible, window: win } = useCourseRegistrationCard();

  if (!visible || !win) return null;

  return (
    <View>
      <View style={styles.subHead}>
        <Text style={styles.subLabel}>Course registration</Text>
      </View>
      <CourseRegistrationCard />
    </View>
  );
});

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
