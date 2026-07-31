// Native bottom-sheet for the editor's tool pickers (colour / highlight / font size /
// line height / font / paragraph style / table / link). These used to render *inside*
// the WebView, where the short editor viewport clipped them and the keyboard covered
// the link inputs. Rendering them as a real RN modal makes them full-width, fully
// visible and keyboard-aware. The WebView asks for one (EVENT: sheet) and applies the
// result via window.__rte.toolSheet — this component only collects the choice.
import { useEffect, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { RichTextEditorTokens } from './types';

export interface EditorToolSheetProps {
  /** Active picker id (e.g. 'textColor', 'fontSize', 'link', 'table'); null ⇒ hidden. */
  kind: string | null;
  tokens?: RichTextEditorTokens;
  /** User made a choice — apply it back into the editor. */
  onPick: (kind: string, value: string | number, extra?: string | number) => void;
  /** Dismissed without choosing. */
  onClose: () => void;
}

// Same palettes/lists the in-page sheets used, so behaviour is unchanged.
const TEXT_COLORS = [
  '#161614',
  '#33332E',
  '#6A6A65',
  '#B83A2A',
  '#9A5B11',
  '#3D6B4A',
  '#1F4F74',
  '#2D3B5F',
  '#6741d9',
  '#c2255c',
  '#0ca678',
  '#ffffff',
];
const HIGHLIGHTS = [
  '#FBF1DE',
  '#F8E5E0',
  '#E5EFE7',
  '#E0E8EF',
  '#e5dbff',
  '#ffdeeb',
  '#f1f3f5',
  'transparent',
];
const SIZES = ['12', '14', '16', '18', '20', '24', '30'];
const LINES = ['1', '1.15', '1.5', '2'];
const FONTS = ['Inter', 'Georgia', 'Times New Roman', 'Courier New', 'Arial'];
const FORMATS: [string, string][] = [
  ['Paragraph', 'N'],
  ['Heading 1', 'H1'],
  ['Heading 2', 'H2'],
  ['Heading 3', 'H3'],
  ['Code block', 'PRE'],
];
const TITLES: Record<string, string> = {
  textColor: 'Text colour',
  backColor: 'Highlight',
  fontSize: 'Font size',
  lineHeight: 'Line height',
  fontFamily: 'Font',
  paragraphFormat: 'Paragraph style',
  table: 'Insert table',
  link: 'Insert link',
};
const TABLE_N = 6;

export const EditorToolSheet = ({
  kind,
  tokens,
  onPick,
  onClose,
}: EditorToolSheetProps): JSX.Element => {
  const c = tokens?.colors;
  const surface = c?.surface ?? '#FFFFFF';
  const line = c?.line ?? '#E5E2DB';
  const ink = c?.ink ?? '#161614';
  const muted = c?.muted ?? '#6A6A65';
  const mutedSoft = c?.mutedSoft ?? '#6E6E68';
  const primary = c?.primary ?? '#2D3B5F';
  const primarySoft = c?.primarySoft ?? '#EEEFF2';
  const chip = c?.chip ?? '#F5F3EE';

  // Link inputs — reset whenever the sheet (re)opens on the link tool.
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  // Table selection preview (rows × cols under the finger).
  const [hover, setHover] = useState<{ r: number; col: number } | null>(null);
  // A transparent RN Modal gets no automatic keyboard avoidance on Android, so the
  // keyboard would cover the link inputs / Insert button. Pad the bottom-anchored
  // container by the keyboard height (0 at rest) — same pattern as OASheet.
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    if (kind === 'link') {
      setLinkText('');
      setLinkUrl('');
    }
    if (kind !== 'table') setHover(null);
  }, [kind]);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvt, (e) =>
      setKbHeight(e.endCoordinates?.height ?? 0),
    );
    const subHide = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const listRow = (label: string, onPress: () => void, key: string): JSX.Element => (
    <Pressable
      key={key}
      onPress={onPress}
      style={({ pressed }) => [
        s.rowItem,
        { borderColor: line },
        pressed && { backgroundColor: chip },
      ]}
    >
      <Text style={[s.rowLabel, { color: ink }]}>{label}</Text>
    </Pressable>
  );

  const renderBody = (): JSX.Element | null => {
    if (kind === 'textColor' || kind === 'backColor') {
      const arr = kind === 'textColor' ? TEXT_COLORS : HIGHLIGHTS;
      return (
        <View style={s.grid}>
          {arr.map((col) => {
            const transparent = col === 'transparent';
            const value = transparent ? '#ffffff' : col;
            return (
              <Pressable
                key={col}
                onPress={() => onPick(kind, value)}
                style={({ pressed }) => [
                  s.swatch,
                  { backgroundColor: transparent ? surface : col, borderColor: line },
                  pressed && { borderColor: primary },
                ]}
              >
                {transparent ? <Text style={[s.swatchNone, { color: mutedSoft }]}>∅</Text> : null}
              </Pressable>
            );
          })}
        </View>
      );
    }
    if (kind === 'fontSize') {
      return (
        <View>{SIZES.map((v) => listRow(`${v} px`, () => onPick('fontSize', `${v}px`), v))}</View>
      );
    }
    if (kind === 'lineHeight') {
      return <View>{LINES.map((v) => listRow(v, () => onPick('lineHeight', v), v))}</View>;
    }
    if (kind === 'fontFamily') {
      return <View>{FONTS.map((v) => listRow(v, () => onPick('fontFamily', v), v))}</View>;
    }
    if (kind === 'paragraphFormat') {
      return (
        <View>
          {FORMATS.map(([label, code]) =>
            listRow(label, () => onPick('paragraphFormat', code), code),
          )}
        </View>
      );
    }
    if (kind === 'table') {
      return (
        <View>
          <Text style={[s.hint, { color: muted }]}>
            {hover ? `${hover.r} × ${hover.col} table` : 'Tap to choose rows × columns'}
          </Text>
          <View style={s.tgrid}>
            {Array.from({ length: TABLE_N * TABLE_N }).map((_, idx) => {
              const r = Math.floor(idx / TABLE_N) + 1;
              const col = (idx % TABLE_N) + 1;
              const on = hover ? r <= hover.r && col <= hover.col : false;
              return (
                <Pressable
                  key={idx}
                  onPressIn={() => setHover({ r, col })}
                  onPress={() => onPick('table', r, col)}
                  style={[
                    s.tcell,
                    {
                      borderColor: on ? primary : line,
                      backgroundColor: on ? primarySoft : surface,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      );
    }
    if (kind === 'link') {
      const canInsert = linkUrl.trim().length > 0;
      return (
        <View>
          <View style={s.field}>
            <Text style={[s.fieldLabel, { color: muted }]}>Text</Text>
            <TextInput
              style={[s.input, { borderColor: line, color: ink }]}
              value={linkText}
              onChangeText={setLinkText}
              placeholder="Link text"
              placeholderTextColor={mutedSoft}
            />
          </View>
          <View style={s.field}>
            <Text style={[s.fieldLabel, { color: muted }]}>URL</Text>
            <TextInput
              style={[s.input, { borderColor: line, color: ink }]}
              value={linkUrl}
              onChangeText={setLinkUrl}
              placeholder="https://"
              placeholderTextColor={mutedSoft}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={() => {
                if (canInsert) onPick('link', linkUrl.trim(), linkText.trim());
              }}
            />
          </View>
          <Pressable
            disabled={!canInsert}
            onPress={() => onPick('link', linkUrl.trim(), linkText.trim())}
            style={[s.applyBtn, { backgroundColor: primary }, !canInsert && s.applyDisabled]}
          >
            <Text style={s.applyTxt}>Insert link</Text>
          </Pressable>
        </View>
      );
    }
    return null;
  };

  return (
    <Modal visible={kind != null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[s.fill, { paddingBottom: kbHeight }]}>
        <Pressable
          style={s.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={[s.sheet, { backgroundColor: surface }]}>
          <View style={[s.grip, { backgroundColor: line }]} />
          <Text style={[s.title, { color: muted }]}>{kind ? TITLES[kind] : ''}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll}>
            {renderBody()}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,20,18,0.36)' },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 20,
    maxHeight: '80%',
  },
  scroll: { flexGrow: 0 },
  grip: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 2,
  },
  title: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    fontSize: 13,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 6,
    paddingBottom: 12,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchNone: { fontSize: 16 },
  rowItem: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  rowLabel: { fontSize: 15 },
  hint: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8, fontSize: 13 },
  tgrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  // 6 cells + 5 gaps across; keep it comfortably tappable.
  tcell: { width: 44, height: 44, borderWidth: 1, borderRadius: 5 },
  field: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  fieldLabel: { fontSize: 12, marginBottom: 5 },
  input: { height: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  applyBtn: {
    marginHorizontal: 16,
    marginTop: 12,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyDisabled: { opacity: 0.45 },
  applyTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
