/**
 * The RN-side "screen" for course registration.
 *
 * The feature itself is native (ported UIKit — see nativefeatures/), so this screen has
 * no UI of its own beyond a hand-off state: it fetches the registration window,
 * presents the native flow, then pops itself so the back stack doesn't keep a blank
 * route. If the hand-off fails it STAYS PUT and shows why, with a retry.
 *
 * It exists so the feature is reachable as a route (deep link, nav drawer) as well as
 * from the dashboard card, which opens the flow in place without navigating here.
 */
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Loader, Screen } from '@core/components';
import { useTheme } from '@core/theme';

import { useOpenCourseRegistration } from '../hooks/useOpenCourseRegistration';
import { crQueryKeys } from '../queries';
import { courseRegistrationApi } from '../services/courseRegistrationApi';

export const CourseRegistrationLauncherScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const { colors, spacing } = useTheme();
  const { open, isOpening, error } = useOpenCourseRegistration();

  const windowQ = useQuery({
    queryKey: crQueryKeys.window,
    queryFn: courseRegistrationApi.getWindow,
    // This screen renders its own message, so keep it out of the global error popup.
    meta: { silent: true },
  });

  const win = windowQ.data ?? null;

  // Guards React StrictMode's double-invoke and any re-render from firing the hand-off
  // twice, which would stack two native modals.
  const startedRef = useRef(false);

  const launch = useCallback(async (): Promise<void> => {
    if (!win) return;
    const failure = await open(win);
    // Leave ONLY if the native flow actually took over; on failure stay so the student
    // can read the message and retry.
    if (failure === null && navigation.canGoBack()) navigation.goBack();
  }, [navigation, open, win]);

  useEffect(() => {
    if (startedRef.current || !win) return;
    startedRef.current = true;
    void launch();
  }, [launch, win]);

  const retry = (): void => {
    void launch();
  };

  // A resolved-but-null window means this college has no registration — a settled
  // answer, so there is nothing to retry.
  const unavailable = windowQ.isSuccess && win === null;
  const message = unavailable
    ? 'Course registration isn’t available for your college.'
    : windowQ.isError
      ? 'Could not load course registration. Please try again.'
      : error;

  return (
    <Screen>
      <View style={styles.center}>
        {windowQ.isPending ? (
          <Loader label="Opening course registration…" />
        ) : message ? (
          <>
            <Text style={[styles.message, { color: colors.text, marginBottom: spacing.lg }]}>
              {message}
            </Text>
            {/* No retry when the college simply has no registration — it can't succeed. */}
            {!unavailable ? <Button title="Try again" onPress={retry} loading={isOpening} /> : null}
          </>
        ) : (
          <Loader label="Opening course registration…" />
        )}
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});
