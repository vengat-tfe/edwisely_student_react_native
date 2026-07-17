// Form + row controls for the Profile module (1:1 with the prototype's PRow,
// PCard, EInput, MSelect, MMonthYear, AddBtn, RmBtn, EditItem, MFile, DocChip,
// MVerifyPill). Native pickers replace web inputs.
import { useState, type ComponentType, type ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';

import { Touchable } from '@core/components';
import { showAlert, showToast } from '@core/utils';

import { useAnchor } from '../anchor';
import { Icon, type IconProps } from '../Icons';
import { FONTS, inkOn, ORANGE, ST, T, type Tone } from '../theme';
import { MONTHS_M } from '../validation';
import { Dropdown } from './atoms';

export const ELabel = ({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}): JSX.Element => (
  <Text style={styles.eLabel}>
    {children}
    {required ? <Text style={{ color: ST.danger }}> *</Text> : null}
  </Text>
);

// A clean filename from a full S3 URL or path (decodes %20 etc., strips any query).
// Idempotent for a plain name. Used so document chips never show "https://edwisely…".
const docName = (s: string): string => {
  const base = (s.split('?')[0] ?? s).split('/').pop() || s;
  try {
    return decodeURIComponent(base);
  } catch {
    return base;
  }
};

const kbFor = (mode?: string): KeyboardTypeOptions | undefined =>
  mode === 'numeric'
    ? 'number-pad'
    : mode === 'email'
      ? 'email-address'
      : mode === 'url'
        ? 'url'
        : undefined;

export const EInput = ({
  value,
  onChange,
  placeholder,
  mono,
  area,
  rows,
  error,
  inputMode,
  prefix,
  maxLength,
  limit,
  counter,
  editable = true,
  anchor,
  onBlur,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  area?: boolean;
  rows?: number;
  error?: string | null;
  inputMode?: 'numeric' | 'email' | 'url';
  prefix?: string;
  maxLength?: number;
  /** Character cap: hard-blocks typing past it. By default shows an inline "Maximum N
   *  characters" note only once the cap is reached; with `counter` it shows a live N/limit. */
  limit?: number;
  /** Show a live "N/limit" counter (used for the long 400-char fields). */
  counter?: boolean;
  /** false → read-only (e.g. a verified phone/email); keeps the value visible. */
  editable?: boolean;
  /** Validation-path key so Save can scroll to this field when it's the first error. */
  anchor?: string;
  onBlur?: () => void;
}): JSX.Element => {
  const bad = !!error;
  const atCap = limit != null && value.length >= limit;
  const anchorRef = useAnchor(anchor);
  const font = mono ? FONTS.mono : FONTS.sans;
  const body = (
    <TextInput
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      editable={editable}
      placeholder={placeholder}
      placeholderTextColor={T.mutedSoft}
      keyboardType={kbFor(inputMode)}
      autoCapitalize={inputMode === 'email' || inputMode === 'url' ? 'none' : 'sentences'}
      multiline={area}
      numberOfLines={area ? (rows ?? 3) : undefined}
      maxLength={limit ?? maxLength}
      style={[
        styles.input,
        { fontFamily: font, borderColor: bad ? ST.danger : T.line },
        // Single-line: fixed compact height (Android otherwise renders inconsistent,
        // taller boxes); content scrolls horizontally. Multiline: grow to `rows`.
        // ⚠️ PLATFORM: includeFontPadding:false — Android adds extra per-line font padding
        // to multiline inputs (blank space around each line); no-op on iOS.
        area
          ? { height: (rows ?? 3) * 20 + 16, textAlignVertical: 'top', includeFontPadding: false }
          : styles.inputSingle,
        prefix ? styles.inputNoBorder : null,
        !editable ? styles.inputDisabled : null,
      ]}
    />
  );
  return (
    <View ref={anchorRef}>
      {prefix ? (
        <View style={[styles.prefixWrap, { borderColor: bad ? ST.danger : T.line }]}>
          <Text style={styles.prefix}>{prefix}</Text>
          {body}
        </View>
      ) : (
        body
      )}
      {bad ? (
        <Text style={styles.errText}>{error}</Text>
      ) : counter && limit != null ? (
        <Text style={[styles.counterText, atCap ? { color: ST.warning } : null]}>
          {value.length}/{limit}
        </Text>
      ) : atCap ? (
        <Text style={styles.capText}>Maximum {limit} characters</Text>
      ) : null}
    </View>
  );
};

export const PRow = ({
  label,
  value,
  mono,
  pending,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  pending?: boolean;
}): JSX.Element => (
  <View style={styles.pRow}>
    <Text style={styles.pRowLabel}>{label}</Text>
    <Text style={[styles.pRowValue, mono ? { fontFamily: FONTS.mono } : null]}>{value}</Text>
    {pending ? (
      <View style={styles.pendingPill}>
        <Text style={styles.pendingText}>Pending</Text>
      </View>
    ) : null}
  </View>
);

export const PCard = ({
  title,
  icon: Ic,
  locked,
  children,
}: {
  title?: string;
  icon?: ComponentType<IconProps>;
  locked?: boolean;
  children: ReactNode;
}): JSX.Element => (
  <View style={styles.card}>
    {title || Ic || locked ? (
      <View style={styles.cardHead}>
        {Ic ? (
          <View style={styles.cardIcon}>
            <Ic size={14} color={ORANGE.solid} />
          </View>
        ) : null}
        {title ? <Text style={styles.cardTitle}>{title}</Text> : <View style={{ flex: 1 }} />}
        {locked ? (
          <View style={styles.lockPill}>
            <Icon.shield size={9} color={T.mutedSoft} />
            <Text style={styles.lockText}>Institution</Text>
          </View>
        ) : null}
      </View>
    ) : null}
    {children}
  </View>
);

export const MSelect = ({
  value,
  onChange,
  options,
  error,
  valueColor,
  searchable,
  placeholder,
  anchor,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  error?: string | null;
  valueColor?: string;
  searchable?: boolean;
  placeholder?: string;
  anchor?: string;
}): JSX.Element => {
  const anchorRef = useAnchor(anchor);
  return (
    <View ref={anchorRef}>
      <Dropdown
        value={value}
        options={options}
        onChange={onChange}
        error={!!error}
        valueColor={valueColor}
        searchable={searchable}
        placeholder={placeholder}
      />
    </View>
  );
};

const YEARS_MY = (() => {
  const ys: string[] = [''];
  // Cap at the current year — no future years (an ongoing entry uses "Present", not a future year).
  const cy = new Date().getFullYear();
  for (let y = cy; y >= 1985; y--) ys.push(String(y));
  return ys;
})();

// Month + Year dropdowns → "Mon YYYY" / "YYYY" / "Present" (parity with prototype).
export const MMonthYear = ({
  value,
  onChange,
  allowPresent,
  noFuture,
  error,
  anchor,
}: {
  value: string;
  onChange: (v: string) => void;
  allowPresent?: boolean;
  /** Block future dates — e.g. a certification completion date can't be in the future.
   *  Years are already capped at the current year; this also hides future months once the
   *  current year is picked. */
  noFuture?: boolean;
  error?: string | null;
  anchor?: string;
}): JSX.Element => {
  const anchorRef = useAnchor(anchor);
  const isPresent = value === 'Present';
  const parts = !value || isPresent ? [] : String(value).trim().split(/\s+/);
  // A lone token is a month if it's a known month name, otherwise a year — so a month
  // can be picked BEFORE a year without the year being auto-filled to "now". (BG_061)
  const isMonth = (s?: string): boolean => !!s && MONTHS_M.includes(s);
  let mo = '';
  let yr = '';
  if (parts.length === 2) {
    mo = parts[0] ?? '';
    yr = parts[1] ?? '';
  } else if (parts.length === 1) {
    if (isMonth(parts[0])) mo = parts[0] ?? '';
    else yr = parts[0] ?? '';
  }
  const compose = (m: string, y: string): string => (m && y ? `${m} ${y}` : y ? y : m ? m : '');
  // When the chosen year is the current year, hide months after the current one.
  const now = new Date();
  const monthOpts =
    noFuture && yr === String(now.getFullYear())
      ? ['', ...MONTHS_M.slice(0, now.getMonth() + 1)]
      : ['', ...MONTHS_M];
  return (
    <View ref={anchorRef} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={{ flex: 1 }}>
          <Dropdown
            value={isPresent ? '' : (mo ?? '')}
            placeholder="Month"
            disabled={isPresent}
            options={monthOpts}
            onChange={(m) => onChange(compose(m, yr))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Dropdown
            value={isPresent ? '' : (yr ?? '')}
            placeholder="Year"
            disabled={isPresent}
            options={YEARS_MY}
            onChange={(y) => onChange(compose(mo ?? '', y))}
          />
        </View>
      </View>
      {allowPresent ? (
        <Touchable
          accessibilityLabel="Currently ongoing"
          onPress={() => onChange(isPresent ? '' : 'Present')}
          style={styles.checkRow}
        >
          <View style={[styles.checkBox, isPresent ? styles.checkBoxOn : null]}>
            {isPresent ? <Icon.check size={11} color="#fff" /> : null}
          </View>
          <Text style={styles.checkLabel}>Currently ongoing (Present)</Text>
        </Touchable>
      ) : null}
      {error ? <Text style={styles.errText}>{error}</Text> : null}
    </View>
  );
};

export const AddBtn = ({
  label,
  onPress,
  tone = ORANGE,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[styles.addBtn, { borderColor: `${tone.solid}66`, backgroundColor: tone.soft }]}
  >
    <Icon.plus size={13} color={tone.solid} />
    <Text style={[styles.addText, { color: tone.ink }]}>{label}</Text>
  </Touchable>
);

export const RmBtn = ({ onPress }: { onPress: () => void }): JSX.Element => (
  <Touchable accessibilityLabel="Remove" onPress={onPress} style={styles.rmBtn}>
    <Icon.x size={13} color={ST.danger} />
  </Touchable>
);

export const EditItem = ({
  children,
  onRemove,
}: {
  children: ReactNode;
  onRemove?: () => void;
}): JSX.Element => (
  <View style={styles.editItem}>
    {/* Remove control on its own top-right row so it never overlaps the first field. */}
    {onRemove ? (
      <View style={styles.editItemHeader}>
        <RmBtn onPress={onRemove} />
      </View>
    ) : null}
    {children}
  </View>
);

// Real native file attach (expo-document-picker) — replaces the prototype's mock.
export const MFile = ({
  file,
  onChange,
  label,
  onPick,
  error,
}: {
  file: string | null;
  onChange: (v: string | null) => void;
  label?: string;
  /** Surfaces the picked file for upload (uri/name/type) — onChange keeps the display name. */
  onPick?: (f: { uri: string; name: string; type: string } | null) => void;
  /** Inline error under the file chip (e.g. duplicate document). */
  error?: string | null;
}): JSX.Element => {
  const [removing, setRemoving] = useState(false);
  const pick = async (): Promise<void> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      const a = res.canceled ? undefined : res.assets[0];
      if (a) {
        // `type: application/pdf` is only a HINT on Android — enforce PDF-only ourselves so a
        // non-PDF can't slip through and get saved as a .pdf.
        const isPdf =
          /\.pdf$/i.test(a.name ?? '') && (a.mimeType == null || a.mimeType === 'application/pdf');
        if (!isPdf) {
          showAlert('Only PDF files can be uploaded. Please choose a PDF file.');
          return;
        }
        onChange(a.name);
        onPick?.({ uri: a.uri, name: a.name, type: 'application/pdf' });
      }
    } catch {
      showToast('Could not open the file picker');
    }
  };
  // The attachment is cleared from the form here; it's persisted on the profile Save. Show a
  // brief spinner on the row first so the tap has visible feedback before the chip disappears.
  const remove = (): void => {
    if (removing) return;
    setRemoving(true);
    setTimeout(() => {
      onChange(null);
      onPick?.(null);
      setRemoving(false);
    }, 1000);
  };
  return (
    <View>
      <ELabel>{label ?? 'Supporting document'}</ELabel>
      {file ? (
        <View style={[styles.fileChip, error ? { borderColor: ST.danger } : null]}>
          <View style={styles.pdfBadge}>
            <Text style={styles.pdfBadgeText}>PDF</Text>
          </View>
          <Text style={[styles.fileName, removing ? { opacity: 0.5 } : null]} numberOfLines={1}>
            {docName(file)}
          </Text>
          {removing ? (
            <ActivityIndicator size="small" color={ST.danger} style={styles.fileRemoveBtn} />
          ) : (
            <Touchable
              accessibilityLabel="Remove file"
              onPress={remove}
              // Enlarged tap target — the bare 15px icon was hard to hit, so the remove felt
              // unresponsive / needed several taps. Padding + hitSlop make a single tap register.
              style={styles.fileRemoveBtn}
              hitSlop={10}
            >
              <Icon.x size={15} color={ST.danger} />
            </Touchable>
          )}
        </View>
      ) : (
        <Touchable
          accessibilityLabel="Attach document"
          onPress={() => void pick()}
          style={styles.attachBtn}
        >
          <Icon.plus size={12} color={T.muted} />
          <Text style={styles.attachText}>Attach document (PDF only)</Text>
        </Touchable>
      )}
      {error ? <Text style={styles.errText}>{error}</Text> : null}
    </View>
  );
};

// Compact tappable attachment shown in view mode.
export const DocChip = ({
  file,
  onOpen,
}: {
  file: string | null;
  onOpen: (f: string) => void;
}): JSX.Element | null => {
  if (!file) return null;
  return (
    <Touchable
      accessibilityLabel={`Open ${docName(file)}`}
      onPress={() => onOpen(file)}
      style={styles.docChip}
    >
      <Icon.docs size={12} color={TEAL_SOLID} />
      <Text style={styles.docChipText} numberOfLines={1}>
        {docName(file)}
      </Text>
      <Icon.chevronRight size={11} color={TEAL_SOLID} />
    </Touchable>
  );
};
const TEAL_SOLID = '#9A6AA8';
const TEAL_INK = '#6B3E78';
const TEAL_SOFT = '#F1E8F4';

export const MVerifyPill = ({
  verified,
  onVerify,
}: {
  verified: boolean;
  onVerify: () => void;
}): JSX.Element =>
  verified ? (
    <View style={styles.verifiedPill}>
      <Icon.check size={10} color={ST.success} />
      <Text style={styles.verifiedText}>Verified</Text>
    </View>
  ) : (
    <Touchable accessibilityLabel="Verify now" onPress={onVerify} style={styles.verifyBtn}>
      <Icon.shield size={10} color={ORANGE.solid} />
      <Text style={styles.verifyText}>Verify now</Text>
    </Touchable>
  );

/** Solid CTA matching the prototype `primaryBtn`. */
export const SolidButton = ({
  label,
  onPress,
  tone = ORANGE,
  disabled,
  loading,
  leadingIcon: Lead,
  trailingIcon: Trail,
  height = 44,
  fontSize = 14,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: ComponentType<IconProps>;
  trailingIcon?: ComponentType<IconProps>;
  height?: number;
  fontSize?: number;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.solidBtn,
        { backgroundColor: tone.solid, height, opacity: disabled || loading ? 0.5 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.solidRow}>
          {Lead ? <Lead size={15} color={fg} /> : null}
          <Text style={[styles.solidLabel, { color: fg, fontSize }]}>{label}</Text>
          {Trail ? <Trail size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

const styles = StyleSheet.create({
  eLabel: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: T.mutedSoft,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: T.ink,
    backgroundColor: T.surface,
  },
  inputSingle: { height: 38, paddingVertical: 0, textAlignVertical: 'center' },
  inputNoBorder: { borderWidth: 0, flex: 1, backgroundColor: 'transparent', borderRadius: 0 },
  inputDisabled: { backgroundColor: T.surfaceAlt, color: T.muted },
  capText: { fontSize: 10.5, color: ST.warning, marginTop: 3 },
  counterText: { fontSize: 10.5, color: T.mutedSoft, marginTop: 3, textAlign: 'right' },
  prefixWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    backgroundColor: T.surface,
    overflow: 'hidden',
  },
  prefix: {
    paddingHorizontal: 9,
    height: 38,
    lineHeight: 38,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    borderRightWidth: 1,
    borderRightColor: T.line,
  },
  errText: { fontSize: 10.5, color: ST.danger, marginTop: 3 },
  pRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  pRowLabel: {
    fontSize: 11.5,
    color: T.mutedSoft,
    width: 104,
    fontFamily: FONTS.mono,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  pRowValue: {
    flex: 1,
    fontSize: 13.5,
    color: T.ink,
    fontFamily: FONTS.sansMedium,
    textAlign: 'right',
  },
  pendingPill: {
    backgroundColor: ST.warningSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  pendingText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    color: ST.warning,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 11 },
  cardIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  lockText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    color: T.mutedSoft,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: { backgroundColor: ORANGE.solid, borderColor: ORANGE.solid },
  checkLabel: { flex: 1, fontSize: 11.5, color: T.muted, fontFamily: FONTS.sans, lineHeight: 15 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 11,
    paddingVertical: 10,
  },
  addText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  rmBtn: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editItem: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    padding: 12,
    backgroundColor: T.surfaceAlt,
    gap: 8,
  },
  editItemHeader: { alignSelf: 'flex-end' },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 7,
    backgroundColor: T.surface,
  },
  pdfBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfBadgeText: { fontSize: 7, fontFamily: FONTS.monoBold, color: ST.danger },
  fileName: { flex: 1, fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  fileRemoveBtn: { padding: 6, marginRight: -4 },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 9,
    backgroundColor: T.surface,
  },
  attachText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  docChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: TEAL_SOFT,
    borderWidth: 1,
    borderColor: `${TEAL_SOLID}33`,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  docChipText: { fontSize: 11, fontFamily: FONTS.monoBold, color: TEAL_INK, maxWidth: 200 },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ST.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: ST.success },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ORANGE.soft,
    borderWidth: 1,
    borderColor: `${ORANGE.solid}40`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifyText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: ORANGE.ink },
  solidBtn: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  solidRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  solidLabel: { fontFamily: FONTS.sansSemibold },
});
