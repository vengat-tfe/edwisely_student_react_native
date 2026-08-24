// Course-registration icons — react-native-svg, same factory shape as the dashboard's.
//
// Module-LOCAL rather than imported from @modules/dashboard: that module's barrel does
// not export its Icons, and reaching past a module's index is banned (ESLint
// boundaries/no-private). Three icons is well under the bar for promoting anything to
// @core/components.
/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

const makeN =
  (...ds: string[]) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {ds.map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );

export const CRIcon = {
  /** Graduation cap — the legacy card's leading illustration, as a line icon. */
  cap: makeN('M22 10L12 5 2 10l10 5 10-5Z', 'M6 12v5c0 1.1 2.7 2 6 2s6-.9 6-2v-5'),
  /** Countdown. */
  clock: makeN('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'),
  /** "Enroll now →". */
  arrowRight: makeN('M5 12h14M13 6l6 6-6 6'),
};
