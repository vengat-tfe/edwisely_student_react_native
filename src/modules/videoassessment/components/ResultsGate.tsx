// Shared error state for the results screens. getStudentAssessmentResults /
// getStudentVideoAiEval return 403 "Results are not available yet" until the faculty's chosen
// release mode (manual publish, or automatic once grading completes) actually releases them —
// this is an EXPECTED state, not a failure, and mustn't show as a generic error. Re-check via
// Retry rather than assuming a single global release time (a faculty can release at any point).
import { View, Text } from 'react-native';

import { ApiError } from '@core/api';

import { Icon } from './Icon';
import { Btn } from './ui';
import { vs } from './styles';
import { C, F, lh } from '../theme';

interface Props {
  error: unknown;
  onRetry: () => void;
  topInset: number;
}

export const ResultsGate = ({ error, onRetry, topInset }: Props): JSX.Element => {
  const notReleased = error instanceof ApiError && error.status === 403;
  const message = notReleased
    ? typeof error.details === 'string'
      ? error.details
      : "Results aren't available yet — check back after they're released."
    : 'Something went wrong loading your results.';
  return (
    <View
      style={[
        vs.screen,
        {
          paddingTop: topInset,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 14,
        },
      ]}
    >
      <Icon name={notReleased ? 'clock' : 'info'} size={30} color={C.muted} />
      <Text style={{ fontFamily: F.sans700, fontSize: 16, color: C.ink, textAlign: 'center' }}>
        {notReleased ? 'Results not released yet' : 'Something went wrong'}
      </Text>
      <Text
        style={{
          fontFamily: F.sans400,
          fontSize: 13,
          color: C.muted,
          textAlign: 'center',
          lineHeight: lh(13, 1.5),
          maxWidth: 280,
        }}
      >
        {message}
      </Text>
      <Btn label="Try again" variant="primary" size="md" leftIcon="refresh" onPress={onRetry} />
    </View>
  );
};
