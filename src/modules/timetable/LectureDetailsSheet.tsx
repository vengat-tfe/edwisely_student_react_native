// Lecture details popup — opens when a class card is tapped. Shows the period's
// timings, faculty, section, subject code and department, plus any materials. Tapping a
// material row PREVIEWS the file (WebView route); tapping the download icon DOWNLOADS it
// (shared downloadToDevice). Absolute-fill JS overlay (NOT a native <Modal> — project
// rule), slide-up like the other sheets in the app.
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { downloadToDevice, ensureOnline, showAlert, showToast } from '@core/utils';

import { Icon } from './Icons';
import { FONTS, PRIMARY, T, toneOf } from './theme';
import type { Lecture, Material } from './types';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "2026-09-04 13:29:33" → "4 SEP" (empty string when unparseable). */
const addedOn = (ts: string): string => {
  const [d] = (ts || '').split(' ');
  const [, m, day] = (d ?? '').split('-').map(Number);
  return m && day ? `${day} ${MONTHS[m - 1] ?? ''}` : '';
};

/** File extension, uppercased ("…-1.pdf" → "PDF"); "FILE" when none. */
const fileType = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot >= 0 && dot < name.length - 1 ? name.slice(dot + 1).toUpperCase() : 'FILE';
};

/** Display title = the name without its extension. */
const fileTitle = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

/** One labelled detail row (icon · LABEL / value). Hidden when the value is empty. */
const DetailRow = ({
  icon,
  label,
  value,
}: {
  icon: JSX.Element;
  label: string;
  value: string | null;
}): JSX.Element | null => {
  if (!value) return null;
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
};

export const LectureDetailsSheet = ({
  lecture,
  onClose,
  onPreview,
}: {
  lecture: Lecture | null;
  onClose: () => void;
  /** Open a material for preview (the screen owns navigation to the WebView route). */
  onPreview: (material: Material) => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(lecture != null);
  // Keep the last non-null lecture so the content doesn't blank out during the close anim.
  const [shown, setShown] = useState<Lecture | null>(lecture);
  const [downloading, setDownloading] = useState<string | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const visible = lecture != null;

  useEffect(() => {
    if (lecture) {
      setShown(lecture);
      setMounted(true);
    }
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished && !visible) {
          setMounted(false);
          setDownloading(null);
        }
      },
    );
  }, [lecture, visible, anim]);

  // ⚠️ PLATFORM: Android-only — while the popup is open, the hardware back button closes
  // the popup instead of popping the screen (BackHandler never fires on iOS, which has no
  // hardware back; there the backdrop tap / close button dismiss it).
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true; // consume the event so navigation doesn't go back
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted || !shown) return null;

  const tone = toneOf(shown.tone);
  const timings = `${shown.s} – ${shown.e} · ${shown.durationMin} min`;
  const faculty = shown.facultyNames.join(', ');
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [420, 0] });

  const download = async (m: Material): Promise<void> => {
    if (downloading) return;
    if (!ensureOnline()) return; // shared offline alert
    setDownloading(m.url);
    try {
      await downloadToDevice({ url: m.url, filename: m.name });
      showToast('Download started');
    } catch {
      showAlert('Could not download the file. Please try again.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <View />
        </Touchable>
      </Animated.View>
      <Animated.View
        style={[styles.sheet, { paddingBottom: insets.bottom + 12, transform: [{ translateY }] }]}
      >
        <View style={styles.handle} />

        {/* header: subject tile + title + close */}
        <View style={styles.head}>
          <View style={[styles.headTile, { backgroundColor: tone.soft }]}>
            <Icon.book size={20} color={tone.solid} />
          </View>
          <Text style={styles.headTitle} numberOfLines={2}>
            {shown.subj}
          </Text>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
            <Icon.x size={16} color={T.muted} />
          </Touchable>
        </View>

        <ScrollView
          style={styles.body}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 8 }}
        >
          {shown.attendance ? (
            <DetailRow
              icon={
                shown.attendance === 'present' ? (
                  <Icon.check size={15} color={T.muted} strokeWidth={2.2} />
                ) : (
                  <Icon.x size={15} color={T.muted} strokeWidth={2.2} />
                )
              }
              label="ATTENDANCE"
              value={shown.attendance === 'present' ? 'Present' : 'Absent'}
            />
          ) : null}
          <DetailRow
            icon={<Icon.clock size={15} color={T.muted} />}
            label="TIMINGS"
            value={timings}
          />
          <DetailRow
            icon={<Icon.user size={15} color={T.muted} />}
            label="FACULTY NAME"
            value={faculty || null}
          />
          <DetailRow
            icon={<Icon.users size={15} color={T.muted} />}
            label="SECTION"
            value={shown.section}
          />
          {shown.room ? (
            <DetailRow
              icon={<Icon.home size={15} color={T.muted} />}
              label="ROOM"
              value={shown.room}
            />
          ) : null}
          <DetailRow
            icon={<Icon.tag size={15} color={T.muted} />}
            label="SUBJECT CODE"
            value={shown.subjectCode}
          />
          <DetailRow
            icon={<Icon.building size={15} color={T.muted} />}
            label="DEPARTMENT"
            value={shown.departmentFull || shown.department}
          />

          {/* materials — the whole section is hidden when the lecture has none */}
          {shown.materials.length > 0 ? (
            <Text style={styles.materialsHead}>
              MATERIALS <Text style={{ color: PRIMARY }}>{shown.materials.length}</Text>
            </Text>
          ) : null}
          {shown.materials.map((m) => {
            const busy = downloading === m.url;
            const meta = [
              fileType(m.name),
              addedOn(m.modifiedAt) ? `ADDED ${addedOn(m.modifiedAt)}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <View key={m.url} style={styles.materialRow}>
                {/* tap the row (icon + text) → preview */}
                <Touchable
                  accessibilityLabel={`Preview ${m.name}`}
                  onPress={() => onPreview(m)}
                  style={styles.materialMain}
                >
                  <View style={styles.fileTile}>
                    <Icon.doc size={16} color={PRIMARY} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.materialName} numberOfLines={1}>
                      {fileTitle(m.name)}
                    </Text>
                    <Text style={styles.materialMeta}>{meta}</Text>
                  </View>
                </Touchable>
                {/* tap the icon → download (plain icon, no border/stroke) */}
                <Touchable
                  accessibilityLabel={`Download ${m.name}`}
                  onPress={() => void download(m)}
                  disabled={busy}
                  hitSlop={10}
                  style={styles.downloadBtn}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={PRIMARY} />
                  ) : (
                    <Icon.download size={19} color={PRIMARY} />
                  )}
                </Touchable>
              </View>
            );
          })}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 96, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.45)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 16,
    maxHeight: '85%',
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.line,
    marginBottom: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
  headTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { flex: 1, fontFamily: FONTS.serif, fontSize: 20, color: T.ink },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingTop: 4 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  detailIcon: { width: 20, alignItems: 'center' },
  detailLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.mutedSoft,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  detailValue: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  materialsHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.6,
    marginTop: 18,
    marginBottom: 8,
  },
  materialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  materialMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  fileTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: `${PRIMARY}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  materialName: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  materialMeta: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 2,
  },
  // Plain icon button — no border/stroke (per the request).
  downloadBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
