// Small presentational atoms for the Profile module (1:1 with the prototype).
import { useEffect, useState, type ReactNode } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, ORANGE, ST, T } from '../theme';

export const Avatar = ({
  initials,
  size = 34,
  color = ORANGE.solid,
  photo,
}: {
  initials: string;
  size?: number;
  color?: string;
  // Real profile picture URL — renders the image instead of initials when set.
  photo?: string | null;
}): JSX.Element => {
  const [errored, setErrored] = useState(false);
  // Reset the error latch whenever the photo changes, so a newly picked image gets a fresh
  // attempt even if the previous URL failed (else a bad old photo hides every later one).
  useEffect(() => {
    setErrored(false);
  }, [photo]);
  // Show the photo only when it's a real, loadable URL. A blank/whitespace URL — or one the
  // backend returns as a broken placeholder — falls back to the name's initials.
  const showPhoto = !!photo && photo.trim() !== '' && !errored;
  return showPhoto ? (
    <Image
      source={{ uri: photo! }}
      onError={() => setErrored(true)}
      style={{ width: size, height: size, borderRadius: size, backgroundColor: color }}
    />
  ) : (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
        {initials}
      </Text>
    </View>
  );
};

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View
      style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: height,
      }}
    />
  </View>
);

export const Ring = ({
  value,
  size = 46,
  stroke = 5,
  color,
  track = T.surfaceAlt,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  track?: string;
  children?: ReactNode;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, value) / 100) * c;
  const mid = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <Circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
          rotation={-90}
          origin={`${mid}, ${mid}`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

/**
 * Native single-select: a tappable field that opens a sheet of options. Replaces
 * the web `<select>`. The current value + a check on the selected row are always
 * visible (selection affordance per CONVENTIONS).
 */
export const Dropdown = ({
  value,
  options,
  onChange,
  placeholder = 'Select',
  error,
  disabled,
  valueColor,
  searchable,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
  valueColor?: string;
  /** Show a search box that filters the options (for long lists, e.g. languages). */
  searchable?: boolean;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = (): void => {
    setOpen(false);
    setQuery('');
  };
  const ql = query.trim().toLowerCase();
  const shown = searchable && ql ? options.filter((o) => o.toLowerCase().includes(ql)) : options;
  return (
    <>
      <Touchable
        accessibilityLabel={placeholder}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.select,
          error ? { borderColor: ST.danger } : null,
          disabled ? { backgroundColor: T.surfaceAlt } : null,
        ]}
      >
        <Text
          style={[styles.selectText, { color: value ? (valueColor ?? T.ink) : T.mutedSoft }]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Icon.chevronDown size={13} color={T.muted} />
      </Touchable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.sheetBackdrop} onPress={close}>
          <Pressable style={styles.sheet}>
            {searchable ? (
              <View style={styles.searchRow}>
                <Icon.search size={15} color={T.muted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search…"
                  placeholderTextColor={T.mutedSoft}
                  autoFocus
                  style={styles.searchInput}
                />
              </View>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 320 }}>
              {shown.length === 0 ? (
                <Text style={styles.noMatch}>No matches</Text>
              ) : (
                shown.map((o) => {
                  const on = o === value;
                  return (
                    <Touchable
                      key={o || '—'}
                      accessibilityLabel={o}
                      onPress={() => {
                        onChange(o);
                        close();
                      }}
                      style={styles.optRow}
                    >
                      <Text
                        style={[
                          styles.optText,
                          on ? { color: ORANGE.ink, fontFamily: FONTS.sansSemibold } : null,
                        ]}
                      >
                        {o || '—'}
                      </Text>
                      {on ? <Icon.check size={16} color={ORANGE.solid} /> : null}
                    </Touchable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  secLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secEyebrow: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    paddingHorizontal: 8,
    height: 38,
    backgroundColor: T.surface,
  },
  selectText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.45)',
    justifyContent: 'center',
    padding: 28,
  },
  sheet: {
    backgroundColor: T.surface,
    borderRadius: 14,
    paddingVertical: 6,
    overflow: 'hidden',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  searchInput: { flex: 1, fontFamily: FONTS.sans, fontSize: 13, color: T.ink, padding: 0 },
  noMatch: {
    padding: 16,
    textAlign: 'center',
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.mutedSoft,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  optText: { fontFamily: FONTS.sans, fontSize: 14, color: T.ink },
});
