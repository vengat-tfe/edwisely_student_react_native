// Grievances icons — react-native-svg with the prototype's exact `<svg>` path data
// (Student_Mobile_Grievances.html `const I = {…}`). Never emoji.
/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
}

const make =
  (render: (c: string) => JSX.Element, sw = 1.9) =>
  ({ size = 14, color = '#000' }: IconProps): JSX.Element => (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {render(color)}
    </Svg>
  );

export const Icon = {
  chevL: make(() => <Polyline points="15 18 9 12 15 6" />, 2),
  chevR: make(() => <Polyline points="9 6 15 12 9 18" />, 2),
  chevD: make(() => <Polyline points="6 9 12 15 18 9" />, 2),
  close: make(
    () => (
      <>
        <Line x1="18" y1="6" x2="6" y2="18" />
        <Line x1="6" y1="6" x2="18" y2="18" />
      </>
    ),
    2,
  ),
  check: make(() => <Polyline points="20 6 9 17 4 12" />, 3),
  plus: make(
    () => (
      <>
        <Line x1="12" y1="5" x2="12" y2="19" />
        <Line x1="5" y1="12" x2="19" y2="12" />
      </>
    ),
    2,
  ),
  arrowR: make(() => <Path d="M5 12h14M13 6l6 6-6 6" />, 2),
  chat: make(() => (
    <>
      <Path d="M4 5h16v11H9l-4 4V5z" />
      <Path d="M8 9.5h8M8 12.5h5" />
    </>
  )),
  docs: make(() => (
    <>
      <Path d="M5 3h11l4 4v14H5z" />
      <Path d="M15 3v5h5" />
      <Path d="M9 13h7M9 17h7M9 9h3" />
    </>
  )),
  help: make((c) => (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M9.5 9a2.5 2.5 0 014 2c0 1.5-2 2-2 3.2" />
      <Circle cx="12" cy="17" r="0.6" fill={c} />
    </>
  )),
  shield: make(() => <Path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />),
  user: make(() => (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21c0-4 4-7 8-7s8 3 8 7" />
    </>
  )),
  book: make(() => (
    <>
      <Path d="M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z" />
      <Path d="M20 4h-5v17h5V4z" />
    </>
  )),
  cal: make(() => (
    <>
      <Rect x="3" y="5" width="18" height="16" rx="2" />
      <Path d="M3 9h18M8 3v4M16 3v4" />
      <Path d="M9 15l2 2 4-4" />
    </>
  )),
  edit: make(() => (
    <>
      <Path d="M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6" />
      <Path d="M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z" />
    </>
  )),
  alert: make((c) => (
    <>
      <Path d="M12 3l10 18H2L12 3z" />
      <Path d="M12 10v5" />
      <Circle cx="12" cy="18" r=".6" fill={c} />
    </>
  )),
  lock: make(() => (
    <>
      <Rect x="5" y="11" width="14" height="10" rx="2" />
      <Path d="M8 11V7a4 4 0 018 0v4" />
    </>
  )),
  clip: make(() => (
    <Path d="M20 11.5l-8 8a5 5 0 01-7-7l8.5-8.5a3.3 3.3 0 014.7 4.7L9.7 17.2a1.7 1.7 0 01-2.4-2.4L15 7" />
  )),
  forward: make(() => (
    <>
      <Path d="M15 5l6 6-6 6" />
      <Path d="M21 11H10a6 6 0 00-6 6v2" />
    </>
  )),
  scale: make(() => (
    <>
      <Path d="M12 3v18M7 21h10" />
      <Path d="M5 7h14" />
      <Path d="M5 7l-3 7a3 3 0 006 0L5 7zM19 7l-3 7a3 3 0 006 0l-3-7z" />
    </>
  )),
  wrench: make(() => (
    <Path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5z" />
  )),
  send: make(() => (
    <>
      <Path d="M21 3L10 14" />
      <Path d="M21 3l-7 18-4-7-7-4 18-7z" />
    </>
  )),
  building: make(() => (
    <>
      <Path d="M4 21V5l8-3 8 3v16" />
      <Path d="M9 21v-5h6v5" />
      <Path d="M8 8h1M12 8h1M16 8h-1M8 12h1M12 12h1M16 12h-1" />
    </>
  )),
  bus: make(() => (
    <>
      <Rect x="4" y="3" width="16" height="15" rx="2" />
      <Path d="M4 11h16M8 21v-3M16 21v-3" />
    </>
  )),
  wallet: make(() => (
    <>
      <Rect x="3" y="6" width="18" height="14" rx="2" />
      <Path d="M3 10h18" />
    </>
  )),
  bed: make(() => (
    <>
      <Path d="M3 18V7M3 13h18v5M21 18v-5a3 3 0 00-3-3h-7v3" />
      <Circle cx="7" cy="10.5" r="1.5" />
    </>
  )),
  // Not in the prototype's icon set — added for the file preview's "open externally" action.
  upRight: make(() => <Path d="M7 17L17 7M8 7h9v9" />),
  refresh: make(() => (
    <>
      <Path d="M4 4v6h6" />
      <Path d="M20 20v-6h-6" />
      <Path d="M5 14a8 8 0 0014 5M19 10A8 8 0 005 5" />
    </>
  )),
};

export type IconName = keyof typeof Icon;
